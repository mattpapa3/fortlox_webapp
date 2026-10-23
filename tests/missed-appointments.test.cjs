const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function loader(mocks = {}, env = {}) {
    const cache = new Map();
    function load(file) {
        file = path.resolve(file);
        if (cache.has(file)) return cache.get(file).exports;
        const module = { exports: {} }; cache.set(file, module);
        const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
        new Function('require', 'module', 'exports', 'process', 'console', code)(name => {
            if (Object.hasOwn(mocks, name)) return mocks[name];
            if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'));
            if (name.startsWith('@/')) return load(path.join(root, name.slice(2) + '.ts'));
            return require(name);
        }, module, module.exports, { env }, { error() {} });
        return module.exports;
    }
    return load;
}
const missedFile = path.join(root, 'utils/missedAppointments.ts');
const helpers = loader()(missedFile);
const now = new Date('2026-10-23T13:30:00Z'); // 9:30 Eastern
const order = (id, extra = {}) => ({ order_id: id, user_id: 'customer', type: 'New Box', status: 'Scheduled', transport_method: 'Customer', scheduled_date: '2026-10-23', scheduled_time: '09:00:00', ...extra });

test('half-hour expiry is exact and Completed/Cancelled are excluded', () => {
    assert.equal(helpers.isMissedAppointment(order('a'), new Date('2026-10-23T13:29:59Z')), false);
    assert.equal(helpers.isMissedAppointment(order('a'), now), true);
    for (const status of ['Cancelled', 'Completed']) assert.equal(helpers.isMissedAppointment(order('a', { status }), now), false);
    for (const status of ['Waiting for Approval', 'Ready', 'In Transit']) assert.equal(helpers.isMissedAppointment(order('a', { status }), now), true);
    assert.equal(helpers.isMissedAppointment(order('a', { scheduled_date: '2026-10-24' }), now), false);
    assert.equal(helpers.isMissedAppointment(order('a', { scheduled_date: '2026-10-22' }), now), true);
    assert.equal(helpers.isMissedAppointment(order('a', { scheduled_time: null }), now), false);
    assert.equal(helpers.isMissedAppointment(order('a', { scheduled_date: '2026-02-30' }), now), false);
});

test('facility hours and last appointment remain correct in standard and daylight time', () => {
    for (const [date, utcHour] of [['2026-10-23', 13], ['2026-12-23', 14], ['2026-03-08', 13], ['2026-11-01', 14]]) {
        assert.equal(helpers.withinMissedAppointmentHours(new Date(`${date}T${utcHour}:29:00Z`)), false);
        assert.equal(helpers.withinMissedAppointmentHours(new Date(`${date}T${utcHour}:30:00Z`)), true);
        const end = new Date(`${date}T${utcHour + 8}:00:00Z`);
        assert.equal(helpers.withinMissedAppointmentHours(end), true);
        assert.equal(helpers.isMissedAppointment(order('last', { scheduled_date: date, scheduled_time: '16:30' }), end), true);
        assert.equal(helpers.withinMissedAppointmentHours(new Date(`${date}T${utcHour + 8}:30:00Z`)), false);
    }
});

function fixture(rows, race) {
    const tables = { orders: structuredClone(rows), subscriptions: [{ user_id: 'customer', stripe_subscription_id: 'sub', status: 'Cancelled', total_security_deposit_cents: 6000 }], boxes: [{ user_id: 'customer', size: 'Medium' }, { user_id: 'customer', size: 'Extra Large' }] };
    const notified = [], updates = [];
    let rejectBilling = false;
    const db = { from(table) {
        const filters = []; let patch, sortKey, count;
        const query = {
            select() { return this; }, eq(k, v) { filters.push(row => row[k] === v); return this; },
            not() { filters.push(row => !['Completed', 'Cancelled'].includes(row.status)); return this; },
            lte(k, v) { filters.push(row => row[k] <= v); return this; },
            gt(k, v) { filters.push(row => row[k] > v); return this; },
            order(k) { sortKey = k; return this; }, limit(n) { count = n; return this; },
            update(value) { if (table === 'orders' && value.status === 'Cancelled' && race) race(tables.orders); patch = value; return this; },
            execute() {
                let data = tables[table].filter(row => filters.every(f => f(row)));
                if (sortKey) data.sort((a,b) => a[sortKey].localeCompare(b[sortKey]));
                if (count) data = data.slice(0, count);
                if (patch) data.forEach(row => Object.assign(row, patch));
                return { data: structuredClone(data), error: null };
            },
            async single() { const result = this.execute(); return { ...result, data: result.data[0] ?? null }; },
            maybeSingle() { return this.single(); },
            then(resolve, reject) { return Promise.resolve(this.execute()).then(resolve, reject); },
        }; return query;
    } };
    const stripe = { subscriptions: {
        retrieve: async () => ({ items: { data: [{ id: 'delivery_item', price: { id: 'delivery' }, quantity: 1 }] } }),
        update: async (id, value) => { if (rejectBilling) throw Error('Stripe unavailable'); updates.push({ id, ...value }); },
    } };
    const helper = loader({ './appointmentEmails': { notifyMissedAppointment: async (_db, row) => { notified.push(row.order_id); return true; } } }, {
        NEXT_PUBLIC_STRIPE_PRICE_SMALL_BOX: 'small', NEXT_PUBLIC_STRIPE_PRICE_MEDIUM_BOX: 'medium',
        NEXT_PUBLIC_STRIPE_PRICE_LARGE_BOX: 'large', NEXT_PUBLIC_STRIPE_PRICE_XLARGE_BOX: 'xlarge',
    })(missedFile);
    return { tables, db, stripe, helper, notified, updates, failBilling() { rejectBilling = true; } };
}

test('cancels only expired appointments; a second run sends no duplicate notifications', async () => {
    const f = fixture([order('1'), order('2', { status: 'Completed' }), order('3', { scheduled_time: '09:30' }), order('4', { status: 'Cancelled' })]);
    const result = await f.helper.cancelMissedAppointments(f.db, f.stripe, now);
    assert.equal(result.cancelled, 1); assert.equal(result.notified, 1);
    assert.deepEqual(f.notified, ['1']);
    assert.equal((await f.helper.cancelMissedAppointments(f.db, f.stripe, now)).cancelled, 0);
    assert.deepEqual(f.notified, ['1']);
});

test('saved completions and reschedules win over a stale cron read', async () => {
    for (const change of [{ status: 'Completed' }, { scheduled_time: '10:00' }, { scheduled_date: '2026-10-24' }]) {
        const f = fixture([order('1')], rows => Object.assign(rows[0], change));
        assert.equal((await f.helper.cancelMissedAppointments(f.db, f.stripe, now)).cancelled, 0);
        assert.equal(f.notified.length, 0);
    }
});

test('missed returns restore all size counts and billing without proration or deposit changes', async () => {
    const f = fixture([order('1', { type: 'Box Return' })]);
    assert.equal((await f.helper.cancelMissedAppointments(f.db, f.stripe, now)).cancelled, 1);
    assert.equal(f.updates[0].cancel_at_period_end, false);
    assert.equal(f.updates[0].proration_behavior, 'none');
    assert.deepEqual(f.updates[0].items.filter(item => item.price).map(item => item.price), ['medium', 'xlarge']);
    assert.equal(f.tables.subscriptions[0].number_of_medium_boxes, 1);
    assert.equal(f.tables.subscriptions[0].number_of_extra_large_boxes, 1);
    assert.equal(f.tables.subscriptions[0].total_security_deposit_cents, 6000);
    assert.equal(f.tables.subscriptions[0].status, 'Active');
});

test('failed billing restoration leaves the return eligible for a later run without emailing', async () => {
    const f = fixture([order('1', { type: 'Box Return' })]); f.failBilling();
    const result = await f.helper.cancelMissedAppointments(f.db, f.stripe, now);
    assert.equal(result.failed, 1); assert.equal(result.cancelled, 0);
    assert.equal(f.tables.orders[0].status, 'Scheduled'); assert.equal(f.notified.length, 0);
});

test('pagination handles more than 100 appointments without skipping cancelled rows', async () => {
    const f = fixture(Array.from({ length: 101 }, (_, i) => order(String(i).padStart(3, '0'))));
    assert.equal((await f.helper.cancelMissedAppointments(f.db, f.stripe, now)).cancelled, 101);
    assert.equal(f.notified.length, 101);
});

test('cron endpoint rejects missing/incorrect secrets before touching data', async () => {
    let calls = 0;
    const route = loader({
        '@supabase/supabase-js': { createClient() { return {}; } },
        stripe: { default: class {} },
        '@/utils/missedAppointments': { cancelMissedAppointments: async () => { calls++; return { cancelled: 1 }; } },
    }, { CRON_SECRET: 'secret' })(path.join(root, 'app/api/cron/cancel-missed-appointments/route.ts'));
    for (const token of ['', 'Bearer wrong']) assert.equal((await route.GET(new Request('http://localhost', { headers: { authorization: token } }))).status, 401);
    assert.equal(calls, 0);
    assert.equal((await route.GET(new Request('http://localhost', { headers: { authorization: 'Bearer secret' } }))).status, 200);
    assert.equal(calls, 1);
});
