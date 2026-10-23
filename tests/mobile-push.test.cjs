const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function loader(mocks = {}, fetchMock = () => { throw Error('Unexpected network'); }) {
    const cache = new Map();
    function load(file) {
        file = path.resolve(root, file);
        if (cache.has(file)) return cache.get(file).exports;
        const module = { exports: {} }; cache.set(file, module);
        const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
        new Function('require', 'module', 'exports', 'process', 'fetch', 'console', code)(name => {
            if (Object.hasOwn(mocks, name)) return mocks[name];
            if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'));
            if (name.startsWith('@/')) return load(name.slice(2) + '.ts');
            return require(name);
        }, module, module.exports, { env: { CRON_SECRET: 'secret' } }, fetchMock, { error() {} });
        return module.exports;
    }
    return load;
}
function database() {
    const tables = {
        profiles: [{ user_id: 'admin', role: 'Admin' }, { user_id: 'customer', role: 'Customer' }],
        mobile_push_devices: [{ token: 'ExpoPushToken[admin]', user_id: 'admin' }, { token: 'ExpoPushToken[customer]', user_id: 'customer' }],
        orders: [{ order_id: '1', user_id: 'customer', type: 'New Box', transport_method: 'Customer', scheduled_date: '2026-10-23', scheduled_time: '09:00:00', status: 'Scheduled' }],
    };
    const db = { tables, auth: { getUser: async token => ({ data: { user: token === 'valid' ? { id: 'customer' } : null }, error: null }) }, from(table) {
        assert(Object.hasOwn(tables, table), 'Unexpected database table: ' + table);
        const filters = []; let action, value, max;
        const q = {
            select() { return this; }, order() { return this; }, eq(k,v) { filters.push(r => r[k] === v); return this; },
            is(k,v) { filters.push(r => (r[k] ?? null) === v); return this; },
            in(k,v) { filters.push(r => v.includes(r[k])); return this; },
            lt(k,v) { filters.push(r => r[k] < v); return this; }, gt(k,v) { filters.push(r => r[k] > v); return this; },
            limit(n) { max = n; return this; },
            insert(v) { action = 'insert'; value = v; return this; }, upsert(v) { action = 'upsert'; value = v; return this; },
            update(v) { action = 'update'; value = v; return this; }, delete() { action = 'delete'; return this; },
            run() {
                const rows = tables[table]; let data = rows.filter(r => filters.every(f => f(r)));
                if (action === 'insert') {
                    if (rows.some(r => r.event_key === value.event_key)) return { error: { code: '23505' } };
                    rows.push({ ...value });
                }
                if (action === 'upsert') { const existing = rows.find(r => r.token === value.token); if (existing) Object.assign(existing, value); else rows.push({ ...value }); }
                if (action === 'update') data.forEach(r => Object.assign(r, value));
                if (action === 'delete') tables[table] = rows.filter(r => !data.includes(r));
                if (max) data = data.slice(0,max);
                return { data: structuredClone(data), error: null };
            },
            async single() { const r = this.run(); return { ...r, data: r.data?.[0] ?? null }; },
            then(a,b) { return Promise.resolve(this.run()).then(a,b); },
        }; return q;
    } }; return db;
}
const now = new Date('2026-10-23T12:00:00Z');

test('reminder window uses Eastern Time, including the first 9 AM appointment and DST', () => {
    const { reminderDue } = loader()('utils/mobilePush.ts');
    const appointment = { scheduled_date: '2026-10-23', scheduled_time: '09:00:00' };
    assert(reminderDue(appointment, now));
    assert(!reminderDue(appointment, new Date('2026-10-23T11:59:59Z')));
    assert(reminderDue(appointment, new Date('2026-10-23T12:04:59Z')));
    assert(!reminderDue(appointment, new Date('2026-10-23T12:05:00Z')));
    assert(!reminderDue(appointment, new Date('2026-10-23T13:00:00Z')));
    assert(reminderDue({ ...appointment, scheduled_date: '2026-12-23' }, new Date('2026-12-23T13:00:00Z')));
});

test('admin pushes target current admins without storing notification history', async () => {
    const db = database(), sent = [];
    const push = loader({}, async (_url, options) => {
        const messages = JSON.parse(options.body); sent.push(...messages);
        return { ok: true, json: async () => ({ data: messages.map(() => ({ status: 'ok', id: 'ticket' })) }) };
    })('utils/mobilePush.ts');
    await push.notifyAdminsOfAppointment(db, '1');
    assert.equal(sent.length, 1); assert.equal(sent[0].to, 'ExpoPushToken[admin]');
    assert.equal(sent[0].data.kind, 'admin_request');
});

test('reminders target the customer during one cron window and respect cancellation/rescheduling', async () => {
    const db = database(), sent = [];
    const push = loader({}, async (_url, options) => {
        const messages = JSON.parse(options.body); sent.push(...messages);
        return { ok: true, json: async () => ({ data: messages.map(() => ({ status: 'ok', id: 'ticket' })) }) };
    })('utils/mobilePush.ts');
    await push.sendCustomerReminders(db, now);
    await push.sendCustomerReminders(db, new Date('2026-10-23T12:05:00Z'));
    assert.equal(sent.length, 1); assert.equal(sent[0].to, 'ExpoPushToken[customer]');
    db.tables.orders[0].status = 'Cancelled'; await push.sendCustomerReminders(db, now);
    assert.equal(sent.length, 1);
    db.tables.orders[0].status = 'Scheduled'; db.tables.orders[0].scheduled_time = '09:30:00';
    await push.sendCustomerReminders(db, new Date('2026-10-23T12:30:00Z'));
    assert.equal(sent.length, 2);
});

test('unregistered devices are removed and failed pushes are not retried', async () => {
    const db = database(); let calls = 0;
    const push = loader({}, async () => { calls++; return { ok: true, json: async () => ({ data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }] }) }; })('utils/mobilePush.ts');
    await push.notifyAdminsOfAppointment(db, '1'); await push.notifyAdminsOfAppointment(db, '1');
    assert.equal(calls, 1);
    assert(!db.tables.mobile_push_devices.some(d => d.user_id === 'admin'));
});

test('device endpoint authenticates registration, ignores supplied ownership, and restricts deletion', async () => {
    const db = database(); const route = loader({ '@supabase/supabase-js': { createClient: () => db } })('app/api/mobile/push-token/route.ts');
    const request = (auth, body) => new Request('http://localhost', { method: 'POST', headers: { authorization: auth }, body: JSON.stringify(body) });
    assert.equal((await route.POST(request('', { token: 'ExpoPushToken[abc]' }))).status, 401);
    assert.equal((await route.POST(request('Bearer valid', { token: 'bad' }))).status, 400);
    assert.equal((await route.POST(request('Bearer valid', { token: 'ExpoPushToken[abc]', user_id: 'admin', role: 'Admin' }))).status, 200);
    assert.equal(db.tables.mobile_push_devices.find(d => d.token === 'ExpoPushToken[abc]').user_id, 'customer');
    await route.DELETE(request('Bearer valid', { token: 'ExpoPushToken[admin]' }));
    assert(db.tables.mobile_push_devices.some(d => d.user_id === 'admin'));
    await route.DELETE(request('Bearer valid', { token: 'ExpoPushToken[abc]' }));
    assert(!db.tables.mobile_push_devices.some(d => d.token === 'ExpoPushToken[abc]'));
});

test('reminder cron rejects missing or invalid scheduler credentials', async () => {
    const route = loader()('app/api/cron/mobile-notifications/route.ts');
    assert.equal((await route.GET(new Request('http://localhost'))).status, 401);
    assert.equal((await route.GET(new Request('http://localhost', { headers: { authorization: 'Bearer wrong' } }))).status, 401);
});
