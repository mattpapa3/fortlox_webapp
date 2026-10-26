const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function loadModules(mocks = {}, context = {}) {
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
            if (name.startsWith('@/')) return load(path.join(root, name.slice(2) + '.ts'));
            if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'));
            return require(name);
        };
        new Function('require', 'module', 'exports', 'process', 'console', code)(localRequire, module, module.exports, {
            env: { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public', SUPABASE_SERVICE_ROLE_KEY: 'server', STRIPE_SECRET_KEY: 'test' },
        }, { ...console, error() {}, warn() {}, ...context.console });
        return module.exports;
    }
    return load;
}

function fixture(seed = {}) {
    const tables = { boxes: [], orders: [], subscriptions: [], profiles: [{ user_id: 'self', role: 'Customer' }], files: [], ...structuredClone(seed) };
    const calls = [];
    const options = {};
    class Query {
        constructor(table) { this.table = table; this.filters = []; this.start = 0; this.end = 999; }
        select() { return this; }
        eq(key, value) { this.filters.push(row => row[key] === value); return this; }
        order() { return this; }
        range(start, end) { this.start = start; this.end = end; return this; }
        or(expression) {
            const match = expression.match(/^(\w+)\.is\.null,\1\.not\.in\.\((.*)\)$/);
            assert(match, expression);
            const values = match[2].split(',');
            this.filters.push(row => row[match[1]] == null || !values.includes(row[match[1]]));
            return this;
        }
        execute() {
            const rows = (tables[this.table] ?? []).filter(row => this.filters.every(fn => fn(row)));
            return { data: rows.slice(this.start, this.end + 1), count: rows.length, error: options.failTable === this.table ? { message: 'lookup failed' } : null };
        }
        maybeSingle() { const result = this.execute(); return Promise.resolve({ ...result, data: result.data[0] ?? null }); }
        single() { return this.maybeSingle(); }
        then(resolve, reject) { return Promise.resolve(this.execute()).then(resolve, reject); }
    }
    const db = {
        from: table => new Query(table),
        auth: { getUser: async token => ({ data: { user: token === 'valid' ? { id: 'self', email: 'self@example.test' } : null }, error: null }) },
        rpc(name, args) {
            calls.push({ kind: name, args });
            if (name === 'get_account_deletion_storage_objects') {
                if (options.missingMigration) return { range: async () => ({ data: null, error: { message: 'missing function' } }) };
                return new Query('files');
            }
            assert.equal(name, 'delete_eligible_customer_account');
            return Promise.resolve({ data: options.rpcResult ?? true, error: options.rpcError ?? null });
        },
        storage: { from: bucket => ({ remove: async paths => {
            calls.push({ kind: 'storage-delete', bucket, paths });
            return { error: options.storageError ? { message: 'storage unavailable' } : null };
        } }) },
    };
    const subscriptions = new Map();
    const customers = new Map();
    const stripe = {
        subscriptions: {
            retrieve: async id => { if (!subscriptions.has(id)) throw new Error('No such subscription'); return subscriptions.get(id); },
            list: async args => {
                const all = [...subscriptions.values()].filter(sub => sub.customer === args.customer);
                const start = args.starting_after ? all.findIndex(sub => sub.id === args.starting_after) + 1 : 0;
                return { data: all.slice(start, start + args.limit), has_more: all.length > start + args.limit };
            },
        },
        customers: {
            retrieve: async id => { if (!customers.has(id)) throw new Error('No such customer'); return customers.get(id); },
            del: async id => { calls.push({ kind: 'stripe-delete', id }); customers.set(id, { id, deleted: true }); return { id, deleted: true }; },
        },
    };
    const verifier = { auth: {
        signInWithPassword: async ({ email, password }) => {
            calls.push({ kind: 'password-check', email });
            return { data: { user: password === 'correct' ? { id: 'self' } : null, session: password === 'correct' ? { access_token: 'verification-only' } : null }, error: password === 'correct' ? null : { message: 'invalid password' } };
        },
        signOut: async () => { calls.push({ kind: 'verification-signout' }); return { error: null }; },
    } };
    const load = loadModules({
        '@supabase/supabase-js': { createClient: (_url, key) => key === 'public' ? verifier : db },
        '@supabase/ssr': { createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null }, error: null }) } }) },
        'next/headers': { cookies: async () => ({ getAll: () => [], set() {} }) },
        'next/server': { NextResponse: { json: (body, init) => new Response(JSON.stringify(body), init) } },
        stripe: function Stripe() { return stripe; },
    });
    const domain = load(path.join(root, 'utils/accountDeletion.ts'));
    const route = load(path.join(root, 'app/api/account/delete/route.ts'));
    const addSubscription = (status, cancelAtEnd = false, id = 'sub_self') => {
        subscriptions.set(id, { id, status, cancel_at_period_end: cancelAtEnd, customer: 'cus_self' });
        customers.set('cus_self', { id: 'cus_self' });
        tables.subscriptions.push({ subscription_id: id, user_id: 'self', status: 'Cancelled', stripe_subscription_id: id, stripe_customer_id: 'cus_self' });
    };
    return { tables, calls, options, db, stripe, subscriptions, customers, domain, route, addSubscription };
}
const request = (method = 'GET', body, token = 'valid') => new Request('http://localhost/api/account/delete', {
    method, headers: token ? { Authorization: `Bearer ${token}` } : {}, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const deleteRequest = body => request('DELETE', { confirmation: 'DELETE', password: 'correct', ...body });
const writes = f => f.calls.filter(call => ['stripe-delete', 'storage-delete', 'delete_eligible_customer_account'].includes(call.kind));

test('new and former customers can delete when all three conditions are satisfied', async () => {
    for (const status of [undefined, 'Completed', 'Cancelled']) {
        const f = fixture({ orders: status ? [{ order_id: 'past', user_id: 'self', status }] : [] });
        const response = await f.route.GET(request());
        assert.equal(response.status, 200);
        assert.equal((await response.json()).eligible, true);
        assert.deepEqual(writes(f), []);
    }
});

for (const status of ['Waiting for Approval', 'Scheduled', 'Preparing', 'Ready', 'In Transit', 'unknown', null]) {
    test(`an unfinished ${status} request blocks deletion`, async () => {
        const f = fixture({ orders: [{ order_id: 'outstanding', user_id: 'self', status }] });
        const response = await f.route.GET(request());
        assert.equal((await response.json()).message, f.domain.ACCOUNT_DELETION_BLOCKED_MESSAGE);
        assert.equal((await f.route.DELETE(deleteRequest())).status, 409);
        assert.deepEqual(writes(f), []);
    });
}

test('any assigned box blocks deletion, including Empty_Inventory boxes', async () => {
    for (const status of ['With Customer', 'In Storage', 'Empty_Inventory']) {
        const f = fixture({ boxes: [{ user_id: 'self', status }] });
        assert.equal((await f.route.DELETE(deleteRequest())).status, 409);
        assert.deepEqual(writes(f), []);
    }
});

test('non-Active Supabase status permits deletion even when Stripe still reports active', async () => {
    const f = fixture(); f.addSubscription('active');
    assert.equal((await f.route.DELETE(deleteRequest())).status, 200);
    assert.deepEqual(writes(f).map(call => call.kind), ['stripe-delete', 'delete_eligible_customer_account']);
    assert.deepEqual(f.calls.at(-1).args, { p_user_id: 'self' });
});

test('Active Supabase status blocks deletion regardless of Stripe cancellation state', async () => {
    for (const [status, cancelAtEnd] of [['active', true], ['canceled', false]]) {
        const f = fixture(); f.addSubscription(status, cancelAtEnd);
        f.tables.subscriptions[0].status = 'Active';
        assert.equal((await f.route.DELETE(deleteRequest())).status, 409);
        assert.deepEqual(writes(f), []);
    }
});

test('all Supabase statuses other than exactly Active permit deletion', async () => {
    for (const status of ['Cancelled', 'Past Due', 'Paused', 'Unknown', 'active', null]) {
        const f = fixture({ subscriptions: [{ subscription_id: 'local', user_id: 'self', status, stripe_subscription_id: null, stripe_customer_id: null }] });
        assert.equal((await f.route.DELETE(deleteRequest())).status, 200, String(status));
    }
});

test('subscription eligibility uses only Supabase and never requests Stripe state', async () => {
    const f = fixture(); f.addSubscription('active');
    f.subscriptions.clear(); f.customers.clear();
    const response = await f.route.GET(request());
    assert.equal(response.status, 200);
    assert.equal((await response.json()).eligible, true);
    assert.deepEqual(writes(f), []);
});

test('an Active row blocks only its own customer, including customers with multiple rows', async () => {
    const f = fixture({ subscriptions: [{ subscription_id: 'old', user_id: 'self', status: 'Cancelled' }, { subscription_id: 'new', user_id: 'self', status: 'Active' }] });
    assert.equal((await f.route.DELETE(deleteRequest())).status, 409);
    f.tables.subscriptions[1].user_id = 'someone_else';
    assert.equal((await f.route.DELETE(deleteRequest())).status, 200);
});

test('an open request beyond 1000 historical records is still counted', async () => {
    const f = fixture({ orders: [...Array.from({ length: 1500 }, (_, index) => ({ order_id: index, user_id: 'self', status: 'Completed' })), { order_id: 'new', user_id: 'self', status: 'Scheduled' }] });
    assert.equal((await f.route.DELETE(deleteRequest())).status, 409);
    assert.deepEqual(writes(f), []);
});

test('missing/invalid sessions, admin accounts, missing confirmation, and wrong passwords cannot delete', async () => {
    const f = fixture();
    for (const token of [undefined, 'invalid']) {
        assert.equal((await f.route.DELETE(request('DELETE', { password: 'correct', confirmation: 'DELETE' }, token ?? null))).status, 401);
    }
    assert.equal((await f.route.DELETE(deleteRequest({ confirmation: 'NO' }))).status, 400);
    assert.equal((await f.route.DELETE(deleteRequest({ password: 'wrong' }))).status, 401);
    f.tables.profiles[0].role = 'Admin';
    assert.equal((await f.route.DELETE(deleteRequest())).status, 403);
    assert.deepEqual(writes(f), []);
});

test('submitted customer IDs are ignored; only the verified caller is deleted', async () => {
    const f = fixture({ boxes: [{ box_id: 'other', user_id: 'someone_else' }], orders: [{ user_id: 'someone_else', status: 'Scheduled' }] });
    assert.equal((await f.route.DELETE(deleteRequest({ userId: 'someone_else', customerId: 'someone_else' }))).status, 200);
    assert.equal(f.calls.at(-1).args.p_user_id, 'self');
    assert(f.calls.some(call => call.kind === 'verification-signout'));
});

test('database lookup, billing cleanup, and missing-migration failures never report deletion', async () => {
    for (const failTable of ['boxes', 'orders', 'subscriptions']) {
        const f = fixture(); f.options.failTable = failTable;
        assert.equal((await f.route.DELETE(deleteRequest())).status, 503);
        assert.deepEqual(writes(f), []);
    }
    const f = fixture(); f.addSubscription('canceled'); f.customers.clear();
    assert.equal((await f.route.DELETE(deleteRequest())).status, 503);
    assert.deepEqual(writes(f), []);
    const g = fixture(); g.addSubscription('canceled'); g.options.missingMigration = true;
    assert.equal((await g.route.DELETE(deleteRequest())).status, 503);
    assert.deepEqual(writes(g), []);
});

test('Storage cleanup is paginated and uses the trusted manifest before the atomic deletion RPC', async () => {
    const files = Array.from({ length: 1101 }, (_, index) => ({ bucket_id: 'item-images', name: `owned_${index}.jpg` }));
    const f = fixture({ files });
    assert.equal((await f.route.DELETE(deleteRequest())).status, 200);
    const removals = f.calls.filter(call => call.kind === 'storage-delete');
    assert.equal(removals.flatMap(call => call.paths).length, 1101);
    assert(removals.every(call => call.paths.length <= 100));
    assert.equal(f.calls.at(-1).kind, 'delete_eligible_customer_account');
});

test('Storage failure and a final database race never report successful deletion', async () => {
    const f = fixture({ files: [{ bucket_id: 'item-images', name: 'owned.jpg' }] });
    f.options.storageError = true;
    assert.equal((await f.route.DELETE(deleteRequest())).status, 503);
    assert(!f.calls.some(call => call.kind === 'delete_eligible_customer_account'));
    const g = fixture(); g.options.rpcError = { message: 'ACCOUNT_DELETION_BLOCKED' };
    const response = await g.route.DELETE(deleteRequest());
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error, g.domain.ACCOUNT_DELETION_BLOCKED_MESSAGE);
    const h = fixture(); h.options.rpcResult = false;
    assert.equal((await h.route.DELETE(deleteRequest())).status, 503);
});

test('retrying after external cleanup tolerates an already-deleted Stripe customer', async () => {
    const f = fixture(); f.addSubscription('canceled'); f.customers.set('cus_self', { id: 'cus_self', deleted: true });
    assert.equal((await f.route.DELETE(deleteRequest())).status, 200);
    assert(!f.calls.some(call => call.kind === 'stripe-delete'));
});

function mobileScreen(handler) {
    const values = [], refs = [], alerts = [], calls = [], navigation = [];
    let stateIndex = 0, refIndex = 0;
    const component = loadModules({
        react: { ...require('react'),
            useState(initial) {
                const index = stateIndex++;
                if (!(index in values)) values[index] = initial;
                return [values[index], next => { values[index] = typeof next === 'function' ? next(values[index]) : next; }];
            },
            useRef(initial) { const index = refIndex++; return refs[index] ??= { current: initial }; },
        },
        'expo-router': { useRouter: () => ({ replace: value => navigation.push(value) }) },
        'react-native': { ActivityIndicator: 'spinner', Modal: 'modal', Text: 'text', TextInput: 'input', TouchableOpacity: 'button', View: 'view', KeyboardAvoidingView: 'keyboard', ScrollView: 'scroll', Platform: { OS: 'ios' }, StyleSheet: { create: value => value }, Alert: { alert: (...args) => alerts.push(args) } },
        '../lib/api': { authenticatedFetch: async (url, options) => { calls.push({ url, options }); return handler(options); } },
        '../lib/pushNotifications': { clearDeletedAccountSession: async () => calls.push({ clearSession: true }) },
    })(path.resolve(root, '../fortlox_mobile/components/DeleteAccountSection.tsx')).default;
    const flatten = node => {
        if (Array.isArray(node)) return node.flatMap(flatten);
        if (!node || typeof node !== 'object') return [];
        return [node, ...flatten(node.props?.children)];
    };
    const render = () => { stateIndex = 0; refIndex = 0; return flatten(component()); };
    const text = node => Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.props?.children) : typeof node === 'string' ? node : '';
    const button = label => render().find(node => node.type === 'button' && text(node) === label);
    return { render, button, alerts, calls, navigation };
}

const blockedMessage = 'Please cancel your subscription and return your boxes then you can delete your account.';

test('mobile displays the exact blocked popup without offering deletion', async () => {
    const ui = mobileScreen(async () => new Response(JSON.stringify({ eligible: false, message: blockedMessage })));
    await ui.button('Delete Account').props.onPress();
    assert.equal(ui.alerts.at(-1)[1], blockedMessage);
    assert.equal(ui.render().find(node => node.type === 'modal').props.visible, false);
    assert.equal(ui.calls.length, 1);
    assert.equal(ui.calls[0].options, undefined);
});

test('mobile requires a password and final confirmation, then clears the session after success', async () => {
    const ui = mobileScreen(async options => new Response(JSON.stringify(options?.method === 'DELETE' ? { success: true } : { eligible: true })));
    await ui.button('Delete Account').props.onPress();
    assert.equal(ui.render().find(node => node.type === 'modal').props.visible, true);
    ui.button('Permanently Delete Account').props.onPress();
    assert(ui.render().some(node => node.props?.accessibilityRole === 'alert'));
    assert.equal(ui.calls.length, 1);
    ui.render().find(node => node.type === 'input').props.onChangeText('correct');
    ui.button('Permanently Delete Account').props.onPress();
    assert.equal(ui.calls.length, 1); // The final destructive action has not been accepted.
    ui.alerts.at(-1)[2].find(action => action.style === 'destructive').onPress();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(JSON.parse(ui.calls[1].options.body), { confirmation: 'DELETE', password: 'correct' });
    assert.equal(ui.calls.at(-1).clearSession, true);
    assert.deepEqual(ui.navigation, ['/login']);
    assert.equal(ui.render().find(node => node.type === 'input').props.value, '');
});

test('mobile respects eligibility changing after the confirmation dialog opens', async () => {
    const ui = mobileScreen(async options => options?.method === 'DELETE'
        ? new Response(JSON.stringify({ error: blockedMessage }), { status: 409 })
        : new Response(JSON.stringify({ eligible: true })));
    await ui.button('Delete Account').props.onPress();
    ui.render().find(node => node.type === 'input').props.onChangeText('correct');
    ui.button('Permanently Delete Account').props.onPress();
    ui.alerts.at(-1)[2].find(action => action.style === 'destructive').onPress();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(ui.alerts.at(-1)[1], blockedMessage);
    assert.deepEqual(ui.navigation, []);
    assert(!ui.calls.some(call => call.clearSession));
});
