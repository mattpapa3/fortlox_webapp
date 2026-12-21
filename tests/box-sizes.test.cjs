const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const env = {
    NEXT_PUBLIC_STRIPE_PRICE_SMALL_BOX: 'price_small',
    NEXT_PUBLIC_STRIPE_PRICE_MEDIUM_BOX: 'price_medium',
    NEXT_PUBLIC_STRIPE_PRICE_LARGE_BOX: 'price_large',
    NEXT_PUBLIC_STRIPE_PRICE_XLARGE_BOX: 'price_xlarge',
    NEXT_PUBLIC_STRIPE_PRICE_DELIVERY_ADD_ON_RECURRING: 'price_delivery',
    STRIPE_PRICE_DELIVERY_FEE_ONE_OFF: 'price_delivery_once',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
};
for (const size of ['SMALL', 'MEDIUM', 'LARGE', 'XLARGE']) {
    env[`EXPO_PUBLIC_STRIPE_PRICE_${size}_BOX`] = env[`NEXT_PUBLIC_STRIPE_PRICE_${size}_BOX`];
    env[`NEXT_PUBLIC_STRIPE_PRICE_${size}_BOX_SECURITY_DEPOSIT`] = `deposit_${size.toLowerCase()}`;
}

function loader(mocks = {}, context = {}) {
    const cache = new Map();
    function load(file) {
        file = path.resolve(file);
        if (cache.has(file)) return cache.get(file).exports;
        const module = { exports: {} };
        cache.set(file, module);
        const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
        }).outputText;
        const localRequire = name => {
            if (Object.hasOwn(mocks, name)) return mocks[name];
            if (name.endsWith('.png')) return '/assets/New_Box.png';
            if (name.endsWith('.css')) return new Proxy({}, { get: (_, key) => (key === '__esModule' ? false : String(key)) });
            if (name.startsWith('@/')) return load(path.join(root, name.slice(2) + '.ts'));
            if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'));
            return require(name);
        };
        new Function('require', 'module', 'exports', 'process', 'fetch', 'console', 'alert', 'window', code)(
            localRequire, module, module.exports, { env },
            context.fetch ?? (() => { throw new Error('Unexpected network request'); }),
            { ...console, log() {}, error() {} }, context.alert ?? (() => {}), context.window ?? { location: {} },
        );
        return module.exports;
    }
    return load;
}

function database(seed = {}) {
    const tables = structuredClone({ subscriptions: [], boxes: [], orders: [], order_boxes: [], processed_webhooks: [], profiles: [], ...seed });
    const rpcCalls = [];
    let sequence = 0;
    class Query {
        constructor(table) { this.table = table; this.filters = []; this.kind = 'select'; }
        select(_columns, options) { this.options = options; return this; }
        eq(key, value) { this.filters.push(row => row[key] === value); return this; }
        is(key, value) { this.filters.push(row => row[key] === value); return this; }
        neq(key, value) { this.filters.push(row => row[key] !== value); return this; }
        in(key, values) { this.filters.push(row => values.includes(row[key])); return this; }
        not(key, _operator, values) { const excluded = values.replace(/[()\"]/g, '').split(','); this.filters.push(row => !excluded.includes(row[key])); return this; }
        match(fields) { for (const [key, value] of Object.entries(fields)) this.eq(key, value); return this; }
        update(patch) { this.kind = 'update'; this.patch = patch; return this; }
        insert(rows) { this.kind = 'insert'; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
        delete() { this.kind = 'delete'; return this; }
        execute() {
            const table = tables[this.table] ??= [];
            let rows = table.filter(row => this.filters.every(matches => matches(row)));
            if (this.kind === 'insert') {
                if (this.table === 'processed_webhooks' && this.rows.some(next => table.some(row => row.id === next.id))) return { data: null, error: { code: '23505' } };
                rows = this.rows.map(row => ({ ...structuredClone(row) }));
                for (const row of rows) {
                    if (this.table === 'orders') row.order_id ??= `order_${++sequence}`;
                    if (this.table === 'subscriptions') row.subscription_id ??= `subscription_${++sequence}`;
                }
                table.push(...rows);
            }
            if (this.kind === 'update') rows.forEach(row => Object.assign(row, structuredClone(this.patch)));
            if (this.kind === 'delete') tables[this.table] = table.filter(row => !rows.includes(row));
            return { data: structuredClone(rows), error: null, count: rows.length };
        }
        async single() { const result = this.execute(); return { ...result, data: result.data?.[0] ?? null }; }
        maybeSingle() { return this.single(); }
        then(resolve, reject) { return Promise.resolve(this.execute()).then(resolve, reject); }
    }
    return {
        tables, rpcCalls,
        from: table => new Query(table),
        async rpc(name, args) {
            rpcCalls.push({ name, args });
            const row = tables.subscriptions.find(row => row.subscription_id === args.sub_id);
            for (const [column, parameter] of Object.entries({ number_of_small_boxes: 'small_inc', number_of_medium_boxes: 'medium_inc', number_of_large_boxes: 'large_inc', number_of_extra_large_boxes: 'extra_large_inc' })) {
                assert.equal(typeof args[parameter], 'number', `RPC parameter ${parameter}`);
                row[column] = (row[column] ?? 0) + args[parameter];
            }
            return { error: null };
        },
    };
}

function stripeClient(items = [], event) {
    const subscription = { customer: 'customer_1', items: { data: structuredClone(items) } };
    const calls = { updates: [], checkouts: [], previews: [], prices: [] };
    return {
        calls, subscription,
        prices: { retrieve: async id => {
            calls.prices.push(id);
            return { id, active: true, type: 'one_time', currency: 'usd', billing_scheme: 'per_unit', unit_amount: { deposit_small: 1500, deposit_medium: 2500, deposit_large: 3500, deposit_xlarge: 5000 }[id], ...calls.depositPriceOverrides };
        } },
        checkout: { sessions: { create: async args => { calls.checkouts.push(args); return { id: 'session_1', url: 'https://checkout.example.test' }; }, retrieve: async () => ({ payment_status: 'paid' }) } },
        webhooks: { constructEvent: () => event },
        subscriptions: {
            retrieve: async () => structuredClone(subscription),
            update: async (_id, args) => {
                calls.updates.push(args);
                if (calls.rejectPayment && args.proration_behavior === 'always_invoice') throw new Error('Card declined');
                for (const update of args.items ?? []) {
                    const index = subscription.items.data.findIndex(item => item.id === update.id);
                    if (update.deleted) { if (index >= 0) subscription.items.data.splice(index, 1); continue; }
                    const next = { id: update.id ?? `item_${subscription.items.data.length}`, price: { id: update.price }, quantity: update.quantity };
                    if (index >= 0) subscription.items.data[index] = next;
                    else subscription.items.data.push(next);
                }
                return { ...structuredClone(subscription), latest_invoice: { id: 'invoice_1', status: calls.invoiceStatus ?? 'paid' } };
            },
        },
        invoiceItems: { create: async () => ({ id: 'invoice_item_1' }) },
        invoices: {
            retrieve: async id => ({ id, status: calls.invoiceStatus ?? 'paid' }),
            createPreview: async args => {
                calls.previews.push(args);
                return { starting_balance: calls.startingBalance ?? 0, lines: { data: [{ amount: 1500, parent: { subscription_item_details: { proration: true } } }, { amount: 10000, parent: {} }] } };
            },
            create: async () => ({ id: 'invoice_1' }), finalizeInvoice: async () => ({}), pay: async () => ({}), list: async () => ({ data: [] }),
        },
    };
}

function route(name, db, stripe, method = 'POST') {
    db.auth ??= { getUser: async token => ({ data: { user: token === 'user_1' ? { id: 'user_1' } : null }, error: null }) };
    db.notifications ??= [];
    // utils/fulfillBoxSubscription.ts imports it as './appointmentEmails', the routes as '@/utils/appointmentEmails'.
    const appointmentEmails = { notifyAppointment: async (client, id) => {
        assert.equal(client, db);
        db.notifications.push({ id, boxCount: db.tables.order_boxes.filter(link => link.order_id === id).length });
    } };
    return loader({
        '@/utils/appointmentEmails': appointmentEmails,
        './appointmentEmails': appointmentEmails,
        'stripe': function Stripe() { return stripe; },
        '@supabase/supabase-js': { createClient: () => db },
        'next/server': { NextResponse: { json: (data, options = {}) => new Response(JSON.stringify(data), { status: options.status ?? 200 }) } },
    })(path.join(root, 'app/api', name, 'route.ts'))[method];
}
const request = body => new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body), headers: { 'stripe-signature': 'test', Authorization: 'Bearer user_1' } });
const subscriptionRow = () => ({ user_id: 'user_1', subscription_id: 'subscription_1', stripe_subscription_id: 'stripe_subscription_1', stripe_customer_id: 'customer_1', number_of_small_boxes: 1, number_of_medium_boxes: 1, number_of_large_boxes: 1, number_of_extra_large_boxes: 1, total_security_deposit_cents: 10000, delivery_add_on: true, status: 'Active' });
const labels = ['Small', 'Medium', 'Large', 'Extra Large'];
const makeBoxes = (status = 'With Customer') => labels.map((size, index) => ({ box_id: `box_${index}`, user_id: 'user_1', subscription_id: 'subscription_1', size, status }));

const protectedRoutes = ['checkout', 'upgrade', 'request', 'get-billing-cycle', 'pay-balance', 'checkout-delivery-fee', 'cancel-order', 'cancel-delivery-request', 'preview-upgrade', 'edit-order', 'process-return', 'admin/security-deposit', 'admin/order-status'];
for (const name of protectedRoutes) {
    test(`${name} rejects an invalid session before database writes or billing`, async () => {
        const db = database(), stripe = stripeClient(), before = structuredClone(db.tables);
        const method = name.startsWith('admin/') ? 'PATCH' : 'POST';
        const response = await route(name, db, stripe, method)(new Request('http://localhost/api', {
            method, headers: { Authorization: 'Bearer invalid' }, body: '{}',
        }));
        assert.equal(response.status, 401);
        assert.deepEqual(db.tables, before);
        assert.deepEqual(stripe.calls.updates, []);
        assert.deepEqual(stripe.calls.checkouts, []);
        assert.deepEqual(stripe.calls.previews, []);
    });
}

for (const name of protectedRoutes.filter(name => !name.startsWith('admin/'))) {
    test(`${name} rejects access to another customer before side effects`, async () => {
        const db = database({
            profiles: [{ user_id: 'user_1', role: 'Customer' }],
            orders: [{ order_id: 'other_order', user_id: 'user_2', status: 'Scheduled' }],
            subscriptions: [{ ...subscriptionRow(), user_id: 'user_2' }],
        });
        const stripe = stripeClient(), before = structuredClone(db.tables);
        const response = await route(name, db, stripe)(request({ userId: 'user_2', orderId: 'other_order', stripeSubscriptionId: 'stripe_subscription_1' }));
        assert.equal(response.status, 403);
        assert.deepEqual(db.tables, before);
        assert.deepEqual(stripe.calls.updates, []);
        assert.deepEqual(stripe.calls.checkouts, []);
        assert.deepEqual(stripe.calls.previews, []);
    });
}

test('admin status updates trust the database role, ignore claimed roles, and reject stale approvals', async () => {
    const db = database({ profiles: [{ user_id: 'user_1', role: 'Customer' }], orders: [{ order_id: 'order_1', user_id: 'user_2', status: 'Waiting for Approval' }] });
    const patch = () => route('admin/order-status', db, stripeClient(), 'PATCH')(request({ orderId: 'order_1', status: 'Scheduled', role: 'Admin', isAdmin: true }));
    assert.equal((await patch()).status, 403);
    assert.equal(db.tables.orders[0].status, 'Waiting for Approval');
    db.tables.profiles[0].role = 'Admin';
    assert.equal((await patch()).status, 200);
    assert.equal(db.tables.orders[0].status, 'Scheduled');
    db.tables.orders[0].status = 'Cancelled';
    assert.equal((await patch()).status, 409);
    assert.equal(db.tables.orders[0].status, 'Cancelled');
});

test('a verified admin can complete an eligible customer request through the API', async () => {
    const db = database({ profiles: [{ user_id: 'user_1', role: 'Admin' }], orders: [{ order_id: 'order_1', user_id: 'user_2', type: 'New Box', transport_method: 'Customer', status: 'Scheduled' }] });
    const response = await route('admin/order-status', db, stripeClient(), 'PATCH')(request({ orderId: 'order_1', status: 'Completed' }));
    assert.equal(response.status, 200);
    assert.equal(db.tables.orders[0].status, 'Completed');
});

test('customers cannot link another customer’s boxes when creating or editing a request', async () => {
    for (const name of ['request', 'edit-order']) {
        const db = database({ subscriptions: [subscriptionRow()], orders: [{ order_id: 'order_1', user_id: 'user_1', status: 'Scheduled' }], boxes: [{ box_id: 'other_box', user_id: 'user_2' }] });
        const before = structuredClone(db.tables);
        const response = await route(name, db, stripeClient())(request({ userId: 'user_1', orderId: 'order_1', requestType: 'Customer Retrieval', selectedBoxes: ['other_box'], logistics: {} }));
        assert.equal(response.status, 403);
        assert.deepEqual(db.tables, before);
    }
});

test('a public caller cannot use isWebhook to bypass an edit delivery fee', async () => {
    const db = database({ subscriptions: [{ ...subscriptionRow(), delivery_add_on: false }], orders: [{ order_id: 'order_1', user_id: 'user_1', status: 'Scheduled', transport_method: 'Customer' }] });
    const stripe = stripeClient();
    const response = await route('edit-order', db, stripe)(request({ orderId: 'order_1', isWebhook: true, logistics: { transportMethod: 'Fort Lox' } }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).requiresCheckout, true);
    assert.equal(stripe.calls.checkouts.length, 1);
    assert.equal(db.tables.orders[0].transport_method, 'Customer');
});

test('verified Stripe edit callbacks still work without a customer HTTP session', async () => {
    const db = database({ orders: [{ order_id: 'order_1', user_id: 'user_1', status: 'Scheduled', transport_method: 'Customer' }] });
    const event = { id: 'event_edit', type: 'checkout.session.completed', data: { object: { id: 'session_1', payment_status: 'paid', metadata: { type: 'edit_fee', userId: 'user_1', orderId: 'order_1', logistics: JSON.stringify({ transportMethod: 'Fort Lox', scheduledTime: '10:30' }), selectedBoxes: '[]' } } } };
    const response = await route('webhook', db, stripeClient([], event))(new Request('http://localhost/api/webhook', { method: 'POST', headers: { 'stripe-signature': 'verified-by-mock' }, body: '{}' }));
    assert.equal(response.status, 200);
    assert.equal(db.tables.orders[0].transport_method, 'Fort Lox');
    assert.equal(db.tables.orders[0].scheduled_time, '10:30');
});

test('a paid checkout belonging to another customer cannot authorize a return', async () => {
    const boxes = makeBoxes();
    const db = database({ subscriptions: [subscriptionRow()], boxes });
    const before = structuredClone(db.tables), stripe = stripeClient();
    stripe.checkout.sessions.retrieve = async () => ({ payment_status: 'paid', metadata: { userId: 'user_2', type: 'cancellation_fee' } });
    const response = await route('process-return', db, stripe)(request({ userId: 'user_1', selectedBoxes: boxes, logistics: { intakeDate: '2099-01-02', intakeTime: '10:00', intakeTransportMethod: 'Customer' }, sessionId: 'another_customers_session' }));
    assert.equal(response.status, 403);
    assert.deepEqual(db.tables, before);
    assert.deepEqual(stripe.calls.updates, []);
});

test('cookie sessions are verified; missing sessions and cross-site cookie requests are rejected', async () => {
    let sessionUser = { id: 'user_1' }, cookieChecks = 0;
    const { authenticateRequest } = loader({
        'next/headers': { cookies: async () => ({ getAll: () => [], set() {} }) },
        '@supabase/ssr': { createServerClient: () => ({ auth: { getUser: async () => { cookieChecks++; return { data: { user: sessionUser }, error: null }; } } }) },
        'next/server': { NextResponse: { json: (body, options) => new Response(JSON.stringify(body), options) } },
    })(path.join(root, 'utils/requestAuthorization.ts'));
    const db = database();
    assert.equal((await authenticateRequest(new Request('http://localhost/api'), db)).user.id, 'user_1');
    sessionUser = null;
    assert.equal((await authenticateRequest(new Request('http://localhost/api'), db)).error.status, 401);
    assert.equal((await authenticateRequest(new Request('http://localhost/api', { headers: { Origin: 'https://other.example' } }), db)).error.status, 403);
    assert.equal((await authenticateRequest(new Request('http://localhost/api', { headers: { Authorization: 'Basic invalid' } }), db)).error.status, 401);
    assert.equal(cookieChecks, 2);
});

test('mobile API calls use the current session token and refuse calls after logout', async () => {
    let session = { access_token: 'first' };
    const calls = [];
    const { authenticatedFetch } = loader({ './supabase': { supabase: { auth: { getSession: async () => ({ data: { session }, error: null }) } } } }, {
        fetch: async (url, options) => { calls.push({ url, options }); return new Response('{}'); },
    })(path.resolve(root, '../fortlox_mobile/lib/api.ts'));
    await authenticatedFetch('https://api.example.test', { headers: { 'Content-Type': 'application/json' } });
    assert.equal(calls[0].options.headers.get('Authorization'), 'Bearer first');
    assert.equal(calls[0].options.headers.get('Content-Type'), 'application/json');
    session = { access_token: 'refreshed' };
    await authenticatedFetch('https://api.example.test');
    assert.equal(calls[1].options.headers.get('Authorization'), 'Bearer refreshed');
    session = null;
    await assert.rejects(authenticatedFetch('https://api.example.test'), /sign in/);
    assert.equal(calls.length, 2);
});
const deliveryItem = { id: 'delivery_item', price: { id: 'price_delivery' }, quantity: 1 };
const boxItems = ['small', 'medium', 'large', 'xlarge'].map(key => ({ id: `box_item_${key}`, price: { id: `price_${key}` }, quantity: 1 }));

for (const [platform, file] of [['web', path.join(root, 'utils/securityDeposit.ts')], ['mobile', path.resolve(root, '../fortlox_mobile/lib/securityDeposit.ts')]]) {
    if (!fs.existsSync(file)) continue;
    test(`${platform} converts USD deposits exactly and rejects invalid currency input`, () => {
        const { parseDepositUsd, formatDepositUsd } = loader()(file);
        for (const [input, cents] of [['0', 0], ['0.00', 0], ['10.29', 1029], ['.05', 5], [' 1234.50 ', 123450], ['1.1', 110]]) {
            assert.equal(parseDepositUsd(input), cents);
        }
        for (const input of ['', ' ', '-1', '1.005', '1e3', '$10', '1,000', 'NaN', 'Infinity', '9007199254740992', null, 10]) {
            assert.equal(parseDepositUsd(input), null, String(input));
        }
        assert.equal(formatDepositUsd(123450), '$1,234.50');
        assert.equal(formatDepositUsd(null), '$0.00');
    });
}

function depositDatabase(role = 'Admin', authorized = true) {
    const db = database({ profiles: [{ user_id: 'admin_1', role }], subscriptions: [subscriptionRow(), { ...subscriptionRow(), user_id: 'user_2', subscription_id: 'subscription_2' }] });
    db.auth = { getUser: async token => ({ data: { user: authorized && token === 'valid' ? { id: 'admin_1' } : null }, error: null }) };
    return db;
}
function depositRequest(body = {}, token = 'valid') {
    return new Request('http://localhost/api/admin/security-deposit', {
        method: 'PATCH', headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify({ customerId: 'user_1', amountUsd: '123.45', previousDepositCents: 10000, ...body }),
    });
}
const updateDeposit = (db, req) => route('admin/security-deposit', db, null, 'PATCH')(req);

test('only a verified admin can update a security deposit', async () => {
    for (const [role, token, status] of [['Admin', '', 401], ['Admin', 'invalid', 401], ['Customer', 'valid', 403], [null, 'valid', 403]]) {
        const db = depositDatabase(role);
        const before = structuredClone(db.tables);
        assert.equal((await updateDeposit(db, depositRequest({}, token))).status, status);
        assert.deepEqual(db.tables, before);
    }
});

test('admin deposit updates save cents to only the selected subscription and support zero', async () => {
    const db = depositDatabase();
    const before = structuredClone(db.tables);
    const response = await updateDeposit(db, depositRequest());
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).subscription.total_security_deposit_cents, 12345);
    before.subscriptions[0].total_security_deposit_cents = 12345;
    assert.deepEqual(db.tables, before);
    assert.equal((await updateDeposit(db, depositRequest({ amountUsd: '0', previousDepositCents: 12345 }))).status, 200);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 0);
});

test('deposit updates reject invalid amounts and missing customers without changing data', async () => {
    for (const body of [{ amountUsd: '-10' }, { amountUsd: '10.999' }, { amountUsd: 10 }, { amountUsd: '' }, { previousDepositCents: -1 }, { customerId: '' }]) {
        const db = depositDatabase(), before = structuredClone(db.tables);
        assert.equal((await updateDeposit(db, depositRequest(body))).status, 400);
        assert.deepEqual(db.tables, before);
    }
    const db = depositDatabase(), before = structuredClone(db.tables);
    assert.equal((await updateDeposit(db, depositRequest({ customerId: 'missing' }))).status, 404);
    assert.deepEqual(db.tables, before);
});

test('null deposit balances display as zero and can be updated', async () => {
    const db = depositDatabase();
    db.tables.subscriptions[0].total_security_deposit_cents = null;
    assert.equal((await updateDeposit(db, depositRequest({ previousDepositCents: 0 }))).status, 200);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 12345);
});

test('stale admin edits cannot overwrite a changed deposit', async () => {
    const db = depositDatabase();
    db.tables.subscriptions[0].total_security_deposit_cents = 15000;
    assert.equal((await updateDeposit(db, depositRequest())).status, 409);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 15000);
});

test('deposits added between lookup and save are preserved', async () => {
    for (const balance of [10000, null]) {
        const db = depositDatabase(), originalFrom = db.from;
        db.tables.subscriptions[0].total_security_deposit_cents = balance;
        db.from = table => {
            const query = originalFrom(table), originalUpdate = query.update;
            query.update = function (patch) {
                if (table === 'subscriptions') db.tables.subscriptions[0].total_security_deposit_cents = 15000;
                return originalUpdate.call(this, patch);
            };
            return query;
        };
        assert.equal((await updateDeposit(db, depositRequest({ previousDepositCents: balance ?? 0 }))).status, 409);
        assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 15000);
    }
});

test('stale edits cannot change completed requests or their linked boxes', async () => {
    for (const status of ['Completed', 'Cancelled', 'In Transit', 'Delivered', 'Stored']) {
        const db = database({ orders: [{ order_id: 'closed', user_id: 'user_1', status }], order_boxes: [{ order_id: 'closed', box_id: 'original' }] });
        const before = structuredClone(db.tables);
        const response = await route('edit-order', db, {})(request({ orderId: 'closed', selectedBoxes: ['replacement'], logistics: { transportMethod: 'Customer' }, isWebhook: true }));
        assert.equal(response.status, 409);
        assert.deepEqual(db.tables, before);
    }
});

for (const endpoint of ['edit-order', 'cancel-order', 'cancel-delivery-request']) {
    test(`${endpoint} cannot overwrite a completion occurring just before its update`, async () => {
        const db = database({ orders: [{ order_id: 'racing', user_id: 'user_1', type: 'New Box', transport_method: 'Customer', status: 'Scheduled' }], order_boxes: [{ order_id: 'racing', box_id: 'original' }] });
        const originalFrom = db.from;
        db.from = table => {
            const query = originalFrom(table);
            const originalUpdate = query.update;
            query.update = function (patch) {
                if (table === 'orders') db.tables.orders[0].status = 'Completed';
                return originalUpdate.call(this, patch);
            };
            return query;
        };
        const response = await route(endpoint, db, {})(request({ orderId: 'racing', logistics: { transportMethod: 'Customer', scheduledDate: '2099-01-01' } }));
        assert.equal(response.status, 409);
        assert.equal(db.tables.orders[0].status, 'Completed');
        assert.deepEqual(db.tables.order_boxes, [{ order_id: 'racing', box_id: 'original' }]);
    });
}

for (const type of ['New Box', 'Customer Retrieval', 'Fort Lox Retrieval']) {
    for (const ageHours of [1, 25, 72]) {
        test(`customer ${type} cancellation is free after ${ageHours} hours without contacting Stripe`, async () => {
            const order = { order_id: 'free_cancel', user_id: 'user_1', type, status: 'Scheduled', transport_method: 'Customer', created_at: new Date(Date.now() - ageHours * 3600000).toISOString() };
            const db = database({ orders: [order] }); // No Stripe subscription is needed to cancel.
            const stripe = new Proxy({}, { get() { throw new Error('Customer cancellation must not contact Stripe'); } });
            const response = await route('cancel-delivery-request', db, stripe)(request({ orderId: order.order_id }));
            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), { success: true });
            assert.equal(db.tables.orders[0].status, 'Cancelled');
        });
    }
}

test('customer cancellation still rejects completed, cancelled, and in-transit requests', async () => {
    for (const status of ['Completed', 'Cancelled', 'In Transit']) {
        const db = database({ orders: [{ order_id: 'protected_cancel', user_id: 'user_1', transport_method: 'Customer', status }] });
        const response = await route('cancel-delivery-request', db, {})(request({ orderId: 'protected_cancel' }));
        assert.equal(response.status, 500);
        assert.equal(db.tables.orders[0].status, status);
    }
});

test('legacy Fort Lox service cancellation retains its fee after 24 hours', async () => {
    const db = database({ subscriptions: [subscriptionRow()], orders: [{ order_id: 'legacy_cancel', user_id: 'user_1', transport_method: 'Fort Lox', status: 'Scheduled', created_at: new Date(Date.now() - 25 * 3600000).toISOString() }] });
    let checkoutCreated = false;
    const stripe = {
        customers: { retrieve: async () => ({ invoice_settings: {} }) },
        checkout: { sessions: { create: async () => { checkoutCreated = true; return { url: 'https://checkout.example.test/cancel' }; } } },
    };
    const response = await route('cancel-delivery-request', db, stripe)(request({ orderId: 'legacy_cancel' }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).requiresCheckout, true);
    assert.equal(checkoutCreated, true);
    assert.equal(db.tables.orders[0].status, 'Scheduled');
});

for (const type of ['New Box', 'Customer Retrieval', 'Fort Lox Retrieval', 'Box Return']) {
    test(`shared admin completion updates the order and boxes for ${type}`, async () => {
        const boxes = makeBoxes();
        const order = { order_id: 'completion_1', user_id: 'user_1', type, status: 'Scheduled', transport_method: 'Customer' };
        const db = database({
            orders: [order], boxes, subscriptions: [subscriptionRow()],
            items: boxes.map(box => ({ box_id: box.box_id })),
            order_boxes: boxes.map(box => ({ order_id: order.order_id, box_id: box.box_id, boxes: box })),
        });
        const { completeOrder } = loader()(path.join(root, 'utils/completeOrder.ts'));
        await completeOrder(db, order.order_id);
        assert.equal(db.tables.orders[0].status, 'Completed');
        const expected = type === 'Box Return' ? 'Empty_Inventory' : type === 'Fort Lox Retrieval' ? 'In Storage' : 'With Customer';
        assert(db.tables.boxes.every(box => box.status === expected));
        if (type === 'Box Return') {
            assert.equal(db.tables.items.length, 0);
            assert(db.tables.boxes.every(box => box.user_id === null && box.customer_name === null));
            assert.equal(db.tables.subscriptions[0].number_of_small_boxes, 0);
            assert.equal(db.tables.subscriptions[0].number_of_extra_large_boxes, 0);
            assert.equal(db.tables.subscriptions[0].delivery_add_on, false);
        } else if (type !== 'Fort Lox Retrieval') {
            assert(db.tables.boxes.every(box => box.warehouse_storage === ''));
        }
        const completed = structuredClone(db.tables);
        await completeOrder(db, order.order_id);
        assert.deepEqual(db.tables, completed);
    });
}

test('admin completion preserves counts for boxes kept after a partial return', async () => {
    const box = makeBoxes()[1];
    const db = database({
        orders: [{ order_id: 'partial_return', user_id: 'user_1', type: 'Box Return', status: 'Ready', transport_method: 'Customer' }],
        boxes: [box], subscriptions: [subscriptionRow()],
        order_boxes: [{ order_id: 'partial_return', boxes: box }],
    });
    await loader()(path.join(root, 'utils/completeOrder.ts')).completeOrder(db, 'partial_return');
    assert.equal(db.tables.subscriptions[0].number_of_medium_boxes, 0);
    assert.equal(db.tables.subscriptions[0].number_of_small_boxes, 1);
    assert.equal(db.tables.subscriptions[0].number_of_extra_large_boxes, 1);
    assert.equal(db.tables.subscriptions[0].delivery_add_on, true);
});

test('admin completion respects status eligibility and delivery evidence requirements', async () => {
    const { completeOrder, canCompleteOrder } = loader()(path.join(root, 'utils/completeOrder.ts'));
    const order = { order_id: 'guarded', user_id: 'user_1', type: 'New Box', transport_method: 'Customer', status: 'Cancelled' };
    assert.equal(canCompleteOrder(order), false);
    assert.equal(canCompleteOrder({ ...order, status: 'Waiting for Approval' }), false);
    assert.equal(canCompleteOrder({ ...order, status: 'Scheduled' }), true);
    const db = database({ orders: [order] });
    await assert.rejects(completeOrder(db, 'guarded'), /not ready/);
    db.tables.orders[0] = { ...order, status: 'In Transit', transport_method: 'Fort Lox', signature_required: true };
    await assert.rejects(completeOrder(db, 'guarded'), /delivery photo/);
    db.tables.orders[0].image_url = 'photo.png';
    await assert.rejects(completeOrder(db, 'guarded'), /signature/);
    await completeOrder(db, 'guarded', 'signature.png');
    assert.equal(db.tables.orders[0].signature_url, 'signature.png');
    assert.equal(db.tables.orders[0].status, 'Completed');
});

for (const requestType of ['Customer Retrieval', 'Fort Lox Retrieval']) {
    test(`${requestType} requests can share a half-hour appointment`, async () => {
        const db = database({ subscriptions: [subscriptionRow()], boxes: ['first_box', 'second_box'].map(box_id => ({ box_id, user_id: 'user_1' })) });
        const post = route('request', db, stripeClient());
        const logistics = { transportMethod: 'Customer', scheduledDate: '2099-01-01', scheduledTime: '09:30', pickupName: 'Test Customer' };
        for (const boxId of ['first_box', 'second_box']) {
            const response = await post(request({ userId: 'user_1', requestType, selectedBoxes: [boxId], logistics }));
            assert.equal(response.status, 200);
        }
        assert.equal(db.tables.orders.length, 2);
        assert.deepEqual(db.notifications.map(notification => notification.boxCount), [1, 1]);
        assert(db.tables.orders.every(order => order.scheduled_date === logistics.scheduledDate && order.scheduled_time === logistics.scheduledTime));
        const duplicateBox = await post(request({ userId: 'user_1', requestType, selectedBoxes: ['first_box'], logistics }));
        assert.equal(duplicateBox.status, 409);
        assert.equal(db.notifications.length, 2);
    });
}

test('four-size prices, count updates, and mobile configuration agree', () => {
    const { BOX_SIZES, monthlyBoxTotal, securityDepositTotalCents, countBoxesBySize, remainingSubscriptionCounts } = loader()(path.join(root, 'utils/boxSizes.ts'));
    assert.deepEqual(BOX_SIZES.map(size => size.monthlyPrice), [15, 20, 25, 30]);
    assert.equal(monthlyBoxTotal(countBoxesBySize(makeBoxes())), 90);
    assert.equal(securityDepositTotalCents(countBoxesBySize(makeBoxes())), 12500);
    assert.equal(securityDepositTotalCents({ small: 2, medium: 3, large: 4, xlarge: 5 }), 49500);
    assert.deepEqual(remainingSubscriptionCounts(subscriptionRow(), makeBoxes().slice(1, 2)), { number_of_small_boxes: 1, number_of_medium_boxes: 0, number_of_large_boxes: 1, number_of_extra_large_boxes: 1 });
    const mobileFile = path.resolve(root, '../fortlox_mobile/lib/boxSizes.ts');
    if (fs.existsSync(mobileFile)) assert.deepEqual(loader()(mobileFile).BOX_SIZES, BOX_SIZES);
});

test('item matching preserves delivery and does not depend on size order', () => {
    const { buildBoxItemUpdates } = loader()(path.join(root, 'utils/boxPricing.ts'));
    assert.deepEqual(buildBoxItemUpdates([deliveryItem, { id: 'xl', price: { id: 'price_xlarge' } }, { id: 'small', price: { id: 'price_small' } }], [{ priceId: 'price_medium', quantity: 2 }, { priceId: 'price_xlarge', quantity: 3 }]), [
        { id: 'xl', price: 'price_xlarge', quantity: 3 }, { id: 'small', deleted: true }, { price: 'price_medium', quantity: 2 },
    ]);
});

for (const [key, label] of [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['xlarge', 'Extra Large']]) {
    test(`${label}-only checkout passes the price and fulfillment metadata`, async () => {
        const db = database(), stripe = stripeClient();
        const result = await route('checkout', db, stripe)(request({ userId: 'user_1', [`${key}Boxes`]: 2, logistics: {} }));
        assert.equal(result.status, 200);
        const args = stripe.calls.checkouts[0];
        assert.deepEqual(args.line_items, [{ price: `price_${key}`, quantity: 2 }, { price: `deposit_${key}`, quantity: 2 }]);
        assert.equal(args.metadata[`${key}_boxes_ordered`], '2');
        assert.equal(Number(args.metadata.security_deposit_cents), { small: 3000, medium: 5000, large: 7000, xlarge: 10000 }[key]);
    });
}

test('legacy two-size checkout defaults new quantities to zero', async () => {
    const stripe = stripeClient();
    await route('checkout', database(), stripe)(request({ userId: 'user_1', smallBoxes: 1, largeBoxes: 1, logistics: {} }));
    assert.equal(stripe.calls.checkouts[0].metadata.medium_boxes_ordered, '0');
    assert.equal(stripe.calls.checkouts[0].metadata.xlarge_boxes_ordered, '0');
});

for (const existing of [false, true]) {
    test(`webhook creates and links all four sizes (${existing ? 'existing' : 'new'} subscription)`, async () => {
        const db = database({ subscriptions: existing ? [subscriptionRow()] : [] });
        const event = { id: 'event_1', type: 'checkout.session.completed', data: { object: { mode: 'subscription', payment_status: 'paid', customer: 'customer_1', subscription: 'stripe_subscription_1', metadata: { user_id: 'user_1', order_type: 'New Box', small_boxes_ordered: '1', medium_boxes_ordered: '2', large_boxes_ordered: '3', xlarge_boxes_ordered: '4', security_deposit_cents: '37000' } } } };
        const post = route('webhook', db, stripeClient([], event));
        assert.equal((await post(request({}))).status, 200);
        assert.equal(db.tables.boxes.length, 10);
        assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, existing ? 47000 : 37000);
        assert.equal(db.tables.order_boxes.length, 10);
        assert.deepEqual(db.notifications, [{ id: db.tables.orders[0].order_id, boxCount: 10 }]);
        assert.deepEqual(labels.map(size => db.tables.boxes.filter(box => box.size === size).length), [1, 2, 3, 4]);
        if (existing) assert.equal(db.rpcCalls[0].args.extra_large_inc, 4);
        assert.equal((await post(request({}))).status, 200);
        assert.equal(db.tables.boxes.length, 10);
        assert.equal(db.notifications.length, 1);
        assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, existing ? 47000 : 37000);
    });
}

test('"Deliver my boxes" checkout creates the boxes but no collection appointment', async () => {
    const db = database({ subscriptions: [] });
    const event = { id: 'event_lugg', type: 'checkout.session.completed', data: { object: { mode: 'subscription', payment_status: 'paid', customer: 'customer_1', subscription: 'stripe_subscription_1', metadata: { user_id: 'user_1', order_type: 'New Box', small_boxes_ordered: '2', medium_boxes_ordered: '0', large_boxes_ordered: '1', xlarge_boxes_ordered: '0', security_deposit_cents: '7500', transport_method: 'Lugg', new_box_fulfillment: 'lugg' } } } };
    const post = route('webhook', db, stripeClient([], event));
    assert.equal((await post(request({}))).status, 200);
    assert.equal(db.tables.boxes.length, 3);
    assert.ok(db.tables.boxes.every(box => box.status === 'Empty_Inventory'));
    assert.equal(db.tables.orders.length, 0);
    assert.equal(db.tables.order_boxes.length, 0);
    assert.deepEqual(db.notifications, []);
});

test('"Deliver my boxes" upgrade adds boxes without an appointment only when delivery is on', async () => {
    for (const on of [true, false]) {
        const previous = env.FORTLOX_DELIVERY_ENABLED;
        env.FORTLOX_DELIVERY_ENABLED = on ? 'true' : 'false';
        try {
            const db = database({ subscriptions: [subscriptionRow()] });
            const result = await route('upgrade', db, stripeClient([...boxItems]))(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', smallBoxesAdded: 2, logistics: { transportMethod: 'Lugg' }, prorationDate: 1000 }));
            assert.equal(result.status, 200);
            assert.equal(db.tables.boxes.length, 2);
            assert.equal(db.tables.orders.length, on ? 0 : 1);
        } finally {
            env.FORTLOX_DELIVERY_ENABLED = previous;
        }
    }
});

for (const key of ['small', 'medium', 'large', 'xlarge']) {
    test(`${key}-only upgrade increments counts, creates boxes, and preserves delivery`, async () => {
        const db = database({ subscriptions: [subscriptionRow()] });
        const stripe = stripeClient([...boxItems, deliveryItem]);
        const result = await route('upgrade', db, stripe)(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', [`${key}BoxesAdded`]: 2, logistics: {}, prorationDate: 1000 }));
        assert.equal(result.status, 200);
        const column = key === 'xlarge' ? 'number_of_extra_large_boxes' : `number_of_${key}_boxes`;
        assert.equal(db.tables.subscriptions[0][column], 3);
        assert.equal(db.tables.boxes.length, 2);
        assert.deepEqual(db.notifications, [{ id: db.tables.orders[0].order_id, boxCount: 2 }]);
        assert.equal(db.tables.boxes[0].size, { small: 'Small', medium: 'Medium', large: 'Large', xlarge: 'Extra Large' }[key]);
        assert(stripe.subscription.items.data.some(item => item.id === 'delivery_item'));
        assert.equal(stripe.calls.updates[0].proration_date, 1000);
        assert.deepEqual(stripe.calls.updates[0].add_invoice_items.map(({ price, quantity }) => ({ price, quantity })), [{ price: `deposit_${key}`, quantity: 2 }]);
        assert(!stripe.subscription.items.data.some(item => item.price.id.startsWith('deposit_')));
        assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000 + { small: 3000, medium: 5000, large: 7000, xlarge: 10000 }[key]);
    });
}

test('failed upgrade payment does not grant additional boxes', async () => {
    const db = database({ subscriptions: [subscriptionRow()] }), stripe = stripeClient([...boxItems, deliveryItem]);
    stripe.calls.rejectPayment = true;
    assert.equal((await route('upgrade', db, stripe)(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', mediumBoxesAdded: 1, logistics: {} }))).status, 500);
    assert.equal(db.tables.boxes.length, 0);
    assert.equal(db.notifications.length, 0);
    assert.equal(db.tables.subscriptions[0].number_of_medium_boxes, 1);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
});

test('mixed-size checkout adds all deposits once and preserves recurring delivery', async () => {
    const stripe = stripeClient();
    const result = await route('checkout', database(), stripe)(request({ userId: 'user_1', smallBoxes: 1, mediumBoxes: 2, largeBoxes: 3, xlargeBoxes: 4, deliveryAddOn: true, logistics: {}, securityDepositCents: 1 }));
    assert.equal(result.status, 200);
    const args = stripe.calls.checkouts[0];
    assert.equal(args.mode, 'subscription');
    assert.equal(args.metadata.security_deposit_cents, '37000');
    assert.deepEqual(args.line_items.filter(item => item.price.startsWith('deposit_')), [
        { price: 'deposit_small', quantity: 1 }, { price: 'deposit_medium', quantity: 2 }, { price: 'deposit_large', quantity: 3 }, { price: 'deposit_xlarge', quantity: 4 },
    ]);
    assert(args.line_items.some(item => item.price === 'price_delivery' && item.quantity === 1));
});

for (const [name, override] of [
    ['recurring', { type: 'recurring' }], ['wrong amount', { unit_amount: 1 }],
    ['wrong currency', { currency: 'cad' }], ['inactive', { active: false }],
]) {
    test(`checkout rejects a ${name} deposit price before creating a payment`, async () => {
        const stripe = stripeClient(); stripe.calls.depositPriceOverrides = override;
        assert.equal((await route('checkout', database(), stripe)(request({ userId: 'user_1', mediumBoxes: 1, logistics: {} }))).status, 500);
        assert.equal(stripe.calls.checkouts.length, 0);
    });
}

test('missing deposit configuration prevents checkout', async () => {
    const key = 'NEXT_PUBLIC_STRIPE_PRICE_MEDIUM_BOX_SECURITY_DEPOSIT', saved = env[key];
    delete env[key];
    try {
        const stripe = stripeClient();
        assert.equal((await route('checkout', database(), stripe)(request({ userId: 'user_1', mediumBoxes: 1, logistics: {} }))).status, 500);
        assert.equal(stripe.calls.checkouts.length, 0);
    } finally { env[key] = saved; }
});

test('upgrade with all sizes adds deposits only for the new boxes and includes the delivery fee', async () => {
    const db = database({ subscriptions: [{ ...subscriptionRow(), delivery_add_on: false, total_security_deposit_cents: null }] });
    const stripe = stripeClient(boxItems);
    const result = await route('upgrade', db, stripe)(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', smallBoxesAdded: 1, mediumBoxesAdded: 2, largeBoxesAdded: 3, xlargeBoxesAdded: 4, deliveryAddOn: true, logistics: {} }));
    assert.equal(result.status, 200);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 37000);
    const charge = stripe.calls.updates.find(update => update.proration_behavior === 'always_invoice');
    assert.equal(charge.add_invoice_items.length, 5);
    assert(charge.add_invoice_items.some(item => item.price === 'price_delivery_once'));
    assert(charge.add_invoice_items.filter(item => item.price.startsWith('deposit_')).every(item => item.discounts.length === 0));
});

test('an unpaid upgrade invoice never credits a deposit or grants boxes', async () => {
    const db = database({ subscriptions: [subscriptionRow()] }), stripe = stripeClient([...boxItems, deliveryItem]);
    stripe.calls.invoiceStatus = 'open';
    assert.equal((await route('upgrade', db, stripe)(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', smallBoxesAdded: 1, logistics: {} }))).status, 500);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
    assert.equal(db.tables.boxes.length, 0);
});

test('an old paid invoice cannot be used to credit an upgrade deposit', async () => {
    const db = database({ subscriptions: [subscriptionRow()] }), stripe = stripeClient([...boxItems, deliveryItem]);
    stripe.subscription.latest_invoice = 'invoice_1';
    assert.equal((await route('upgrade', db, stripe)(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', smallBoxesAdded: 1, logistics: {} }))).status, 500);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
    assert.equal(db.tables.boxes.length, 0);
});

test('an out-of-sync billing quantity is rejected before charging a deposit', async () => {
    const db = database({ subscriptions: [subscriptionRow()] }), stripe = stripeClient();
    assert.equal((await route('upgrade', db, stripe)(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', smallBoxesAdded: 1, logistics: {} }))).status, 500);
    assert.equal(stripe.calls.updates.length, 0);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
});

test('delivery-only upgrade adds no security deposit', async () => {
    const db = database({ subscriptions: [{ ...subscriptionRow(), delivery_add_on: false }] }), stripe = stripeClient();
    const result = await route('upgrade', db, stripe)(request({ userId: 'user_1', stripeSubscriptionId: 'stripe_subscription_1', deliveryAddOn: true, logistics: {} }));
    assert.equal(result.status, 200);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
    assert.equal(db.tables.boxes.length, 0);
    assert.equal(stripe.calls.prices.length, 0);
    assert(stripe.calls.updates.every(update => !update.add_invoice_items));
});

test('upgrade preview includes only new deposits in due today and leaves next month unchanged', async () => {
    const stripe = stripeClient([{ id: 'small_1', price: { id: 'price_small' }, quantity: 3 }, deliveryItem]);
    stripe.calls.startingBalance = -500;
    const result = await route('preview-upgrade', database({ subscriptions: [subscriptionRow()] }), stripe)(request({ stripeSubscriptionId: 'stripe_subscription_1', newItems: [{ priceId: 'price_small', quantity: 3 }, { priceId: 'price_medium', quantity: 2 }, { priceId: 'price_xlarge', quantity: 1 }] }));
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.equal(data.securityDeposit, '100.00');
    assert.equal(data.amountDueToday, '110.00');
    assert.equal(data.nextMonthTotal, '100.00');
    assert.equal(stripe.calls.updates.length, 0);
});

test('delivery-only preview has a zero deposit and includes the delivery fee', async () => {
    const stripe = stripeClient([{ id: 'small_1', price: { id: 'price_small' }, quantity: 1 }]);
    const result = await route('preview-upgrade', database({ subscriptions: [subscriptionRow()] }), stripe)(request({ stripeSubscriptionId: 'stripe_subscription_1', newItems: [{ priceId: 'price_small', quantity: 1 }], deliveryAddOn: true }));
    const data = await result.json();
    assert.equal(data.securityDeposit, '0.00');
    assert.equal(data.amountDueToday, '40.00');
    assert.equal(data.nextMonthTotal, '125.00');
});

test('legacy checkout sessions do not create an uncharged deposit', async () => {
    const db = database();
    const event = { id: 'legacy', type: 'checkout.session.completed', data: { object: { mode: 'subscription', payment_status: 'paid', metadata: { user_id: 'user_1', order_type: 'New Box', small_boxes_ordered: '1' } } } };
    assert.equal((await route('webhook', db, stripeClient([], event))(request({}))).status, 200);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 0);
});

test('unpaid checkout sessions cannot credit deposits or grant boxes', async () => {
    const db = database();
    const event = { id: 'unpaid', type: 'checkout.session.completed', data: { object: { mode: 'subscription', payment_status: 'unpaid', metadata: { user_id: 'user_1', order_type: 'New Box', small_boxes_ordered: '1', security_deposit_cents: '1500' } } } };
    assert.equal((await route('webhook', db, stripeClient([], event))(request({}))).status, 200);
    assert.equal(db.tables.subscriptions.length, 0);
    assert.equal(db.tables.boxes.length, 0);
});

test('checkout settled with customer credit records the deposit after verifying the paid invoice', async () => {
    const db = database();
    const event = { id: 'credit_checkout', type: 'checkout.session.completed', data: { object: { mode: 'subscription', payment_status: 'no_payment_required', invoice: 'invoice_credit', metadata: { user_id: 'user_1', order_type: 'New Box', small_boxes_ordered: '1', security_deposit_cents: '1500' } } } };
    assert.equal((await route('webhook', db, stripeClient([], event))(request({}))).status, 200);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 1500);
    assert.equal(db.tables.boxes.length, 1);
});

test('renewal invoices never add the original security deposit again', async () => {
    const db = database({ subscriptions: [subscriptionRow()] });
    const event = { id: 'renewal', type: 'invoice.paid', data: { object: { subscription: 'stripe_subscription_1' } } };
    assert.equal((await route('webhook', db, stripeClient([], event))(request({}))).status, 200);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
});

test('a partial return of an empty Medium box keeps the XL plan active', async () => {
    const boxes = makeBoxes().filter(box => ['Medium', 'Extra Large'].includes(box.size)); boxes[0].status = 'Empty_Inventory';
    const db = database({ subscriptions: [{ ...subscriptionRow(), number_of_small_boxes: 0, number_of_large_boxes: 0 }], boxes });
    const stripe = stripeClient([deliveryItem]);
    assert.equal((await route('process-return', db, stripe)(request({ userId: 'user_1', selectedBoxes: [boxes[0]], logistics: {} }))).status, 200);
    assert.equal(db.tables.subscriptions[0].status, 'Active');
    assert.equal(db.tables.subscriptions[0].number_of_medium_boxes, 0);
    assert.equal(db.tables.subscriptions[0].number_of_extra_large_boxes, 1);
    assert.equal(db.tables.boxes[0].subscription_id, null);
    assert(!stripe.calls.updates[0].cancel_at_period_end);
    assert(stripe.subscription.items.data.some(item => item.price.id === 'price_xlarge'));
    assert(stripe.subscription.items.data.some(item => item.id === 'delivery_item'));
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
});

test('full return schedules cancellation and links every size', async () => {
    const boxes = makeBoxes(), db = database({ subscriptions: [subscriptionRow()], boxes }), stripe = stripeClient();
    await route('process-return', db, stripe)(request({ userId: 'user_1', selectedBoxes: boxes, logistics: { intakeDate: '2099-01-02', intakeTime: '10:00', intakeTransportMethod: 'Customer' } }));
    assert.equal(stripe.calls.updates[0].cancel_at_period_end, true);
    assert.equal(db.tables.order_boxes.length, 4);
    assert.deepEqual(db.notifications, [{ id: db.tables.orders[0].order_id, boxCount: 4 }]);
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
});

test('cancelling a return restores every size without removing delivery', async () => {
    const db = database({ subscriptions: [subscriptionRow()], boxes: makeBoxes(), orders: [{ order_id: 'order_1', user_id: 'user_1', type: 'Box Return', status: 'Scheduled' }] });
    const stripe = stripeClient([deliveryItem]);
    await route('cancel-order', db, stripe)(request({ orderId: 'order_1' }));
    assert.deepEqual(stripe.subscription.items.data.filter(item => item.id !== 'delivery_item').map(item => item.price.id), ['price_small', 'price_medium', 'price_large', 'price_xlarge']);
    assert(stripe.subscription.items.data.some(item => item.id === 'delivery_item'));
    assert.equal(db.tables.subscriptions[0].total_security_deposit_cents, 10000);
});

for (const [platform, file] of [['web', path.join(root, 'app/(protected)/orders/page.tsx')], ['mobile', path.resolve(root, '../fortlox_mobile/app/(customer)/order.tsx')]]) {
    if (!fs.existsSync(file)) continue;
    for (const [key, sizeLabel] of [['medium', 'Medium'], ['xlarge', 'Extra Large']]) {
    test(`${platform} renders all size controls and accepts a ${sizeLabel}-only checkout`, async () => {
        const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
        const stateNames = [];
        function visit(node) {
            if (ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name) && node.initializer && ts.isCallExpression(node.initializer) && node.initializer.expression.getText(ast) === 'useState') stateNames.push(node.name.elements[0].getText(ast));
            ts.forEachChild(node, visit);
        }
        visit(ast);
        const values = { user: { id: 'user_1' }, loadingAuth: false, loading: false, scheduledDate: '2099-01-01', scheduledTime: '09:30', pickupName: 'Test Customer', street: 'Test', city: 'Test', state: 'FL', zip: '00000' };
        let cursor = 0;
        const React = require('react');
        const queries = [];
        const context = { fetch: async (url, args) => { queries.push({ url, body: JSON.parse(args.body) }); return { ok: true, json: async () => ({ url: 'https://checkout.example.test' }) }; }, alert: message => { throw new Error(message); } };
        const Component = loader({
            react: { ...React, useEffect() {}, useState(initial) { const name = stateNames[cursor++]; if (!Object.hasOwn(values, name)) values[name] = initial; return [values[name], next => { values[name] = typeof next === 'function' ? next(values[name]) : next; }]; } },
            'react-native': { ActivityIndicator: 'progress', Image: 'img', KeyboardAvoidingView: 'div', Modal: 'dialog', Platform: { OS: 'ios' }, ScrollView: 'div', StyleSheet: { create: styles => styles }, Text: 'span', TextInput: 'input', TouchableOpacity: 'button', View: 'div' },
            'next/navigation': { useRouter: () => ({ push() {}, replace() {} }) },
            'expo-router': { useRouter: () => ({ replace() {} }) },
            'expo-linking': { createURL: () => 'fortlox://order' },
            'expo-web-browser': { openAuthSessionAsync: async () => ({ type: 'success' }) },
            '@expo/vector-icons': { MaterialIcons: 'span' },
            'react-native-calendars': { Calendar: 'div' },
            '@supabase/ssr': { createBrowserClient: () => ({}) },
            '../../lib/api': { authenticatedFetch: context.fetch },
            '../../lib/supabase': { supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } },
            '../../lib/lugg': { DELIVERY_ENABLED: false, luggRequest: async () => ({ boxes: [] }) },
            '@/components/Navbar': 'nav',
        }, context)(file).default;
        function render() { cursor = 0; return Component(); }
        function flatten(node) { if (Array.isArray(node)) return node.flatMap(flatten); if (!node || typeof node !== 'object') return []; return [node, ...flatten(node.props?.children)]; }
        let nodes = flatten(render());
        const labelProp = platform === 'web' ? 'aria-label' : 'accessibilityLabel';
        for (const label of labels) assert(nodes.some(node => node.props?.[labelProp] === `Add one ${label.toLowerCase()} box`));
        const add = nodes.find(node => node.props?.[labelProp] === 'Add one ' + sizeLabel.toLowerCase() + ' box');
        add.props[platform === 'web' ? 'onClick' : 'onPress']();
        assert.equal(values[key + 'Boxes'], 1);
        nodes = flatten(render());
        function textContent(node) {
            if (Array.isArray(node)) return node.map(textContent).join('');
            if (node && typeof node === 'object') return textContent(node.props?.children);
            return typeof node === 'string' || typeof node === 'number' ? String(node) : '';
        }
        const { PICKUP_TIME_SLOTS, formatPickupTime } = loader()(path.join(root, 'utils/pickupTimes.ts'));
        const appointmentLabels = PICKUP_TIME_SLOTS.map(formatPickupTime);
        const appointments = nodes.filter(node => node.type === (platform === 'web' ? 'option' : 'button') && appointmentLabels.includes(textContent(node)));
        assert.equal(appointments.length, 16);
        assert(appointments.every(node => !node.props.disabled));
        const totalRow = nodes.find(node => Array.isArray(node.props?.children) && node.props.children.some(child => child?.props?.children === 'Total Due'));
        assert.equal(textContent(totalRow), `Total Due$${key === 'medium' ? '45.00' : '80.00'}`);
        const button = platform === 'web' ? nodes.find(node => node.props?.type === 'submit') : nodes.find(node => node.props?.onPress && node.props.children?.props?.children === 'Continue to Checkout');
        assert.equal(button.props.disabled, false);
        if (platform === 'web') await nodes.find(node => node.props?.id === 'checkout-form').props.onSubmit({ preventDefault() {} });
        else await button.props.onPress();
        assert.equal(queries[0].body[key + 'Boxes'], 1);
        assert.deepEqual(queries[0].body.items, [{ priceId: 'price_' + key, quantity: 1 }]);
    });
    }
}
