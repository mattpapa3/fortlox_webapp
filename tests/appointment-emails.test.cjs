const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function load(file, mocks = {}, env = {}) {
    const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    new Function('require', 'module', 'exports', 'process', 'console', code)(name => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith('.')) return load(path.join(path.dirname(file), name + '.ts'), mocks, env);
        if (name.startsWith('@/')) return load(name.slice(2) + '.ts', mocks, env);
        return require(name);
    }, module, module.exports, { env }, { error() {} });
    return module.exports;
}
const templates = load('utils/appointmentEmailTemplates.ts');
const order = { order_id: 'order_1', user_id: 'user_1', type: 'Customer Retrieval', transport_method: 'Customer', scheduled_date: '2026-10-26', scheduled_time: '14:00:00' };
const profile = { name: '<Matt & Co>', email: 'customer@example.com', phone_number: '754-302-0185' };

test('templates use supplied wording, escape HTML, and format the facility date and window', () => {
    const emails = templates.buildAppointmentEmails(order, profile, 4);
    assert.match(emails.customer.html, /Hi &lt;Matt &amp; Co&gt;/);
    assert.match(emails.customer.text, /Your Pick Up appointment with Fort Lox has been confirmed!/);
    assert.match(emails.customer.text, /Monday, October 26, 2026/);
    assert.match(emails.customer.text, /2:00 PM – 2:30 PM \(Eastern Time\)/);
    assert.match(emails.customer.text, /If you miss this window, you will need to reschedule/);
    assert.match(emails.admin.text, /Number of Boxes: 4/);
    assert.match(emails.admin.text, /Email: customer@example.com/);
    assert.match(emails.admin.text, /Phone: 754-302-0185/);
    assert.doesNotMatch(emails.customer.text, /Number of Boxes/);
});

test('request types distinguish pickup, drop-off, and historic delivery', () => {
    for (const [type, method, expected] of [
        ['New Box', 'Customer', 'Pick Up'], ['Customer Retrieval', 'Customer', 'Pick Up'],
        ['Fort Lox Retrieval', 'Customer', 'Drop Off'], ['Box Return', 'Customer', 'Drop Off'],
        ['New Box', 'Fort Lox', 'Delivery'], ['Box Return', 'Fort Lox', 'Fort Lox Pick Up'],
    ]) {
        assert.match(templates.buildAppointmentEmails({ ...order, type, transport_method: method }, profile, 1).customer.subject, new RegExp(expected));
    }
});

test('appointment windows handle noon, last slot, and DST without shifting the facility date', () => {
    for (const [date, time, expected] of [
        ['2026-03-08', '11:30', '11:30 AM – 12:00 PM'],
        ['2026-11-01', '12:00', '12:00 PM – 12:30 PM'],
        ['2026-10-26', '16:30', '4:30 PM – 5:00 PM'],
    ]) {
        const email = templates.buildAppointmentEmails({ ...order, scheduled_date: date, scheduled_time: time }, profile, 0);
        assert(email.customer.text.includes(expected));
    }
    for (const invalid of [{ scheduled_date: '2026-02-30' }, { scheduled_time: '25:00' }, { scheduled_time: '' }]) {
        assert.throws(() => templates.buildAppointmentEmails({ ...order, ...invalid }, profile, 1), /Invalid appointment/);
    }
});

function harness() {
    const sends = [];
    let failure = null, thrownFailure = false, available = true;
    const db = { from(table) {
        assert(['orders', 'profiles', 'order_boxes'].includes(table));
        return {
            select() { return this; }, eq() { return this; },
            async single() { return { data: available ? (table === 'orders' ? order : profile) : null, error: null }; },
            then(resolve, reject) { return Promise.resolve({ count: 3, error: null }).then(resolve, reject); },
        };
    } };
    const mocks = { resend: { Resend: class {
        emails = { send: async (payload, options) => {
            sends.push({ payload, options });
            if (failure === payload.to[0]) {
                if (thrownFailure) throw new Error('Network failure');
                return { error: { message: 'Temporary failure' } };
            }
            return { data: { id: 'resend_' + sends.length }, error: null };
        } };
    } } };
    const env = { RESEND_API_KEY: 'test-key', RESEND_FROM_EMAIL: 'Fort Lox <appointments@example.com>' };
    const helper = load('utils/appointmentEmails.ts', mocks, env);
    return { db, sends, helper, env, fail: (email, thrown = false) => { failure = email; thrownFailure = thrown; }, unavailable: () => { available = false; } };
}

test('notification reads database data and attempts two distinct emails with stable keys', async () => {
    const h = harness();
    await h.helper.notifyAppointment(h.db, order.order_id);
    assert.equal(h.sends.length, 2);
    assert.deepEqual(h.sends.map(send => send.payload.to), [['customer@example.com'], ['fortloxstorage@gmail.com']]);
    assert.match(h.sends[1].payload.text, /Number of Boxes: 3/);
    assert(h.sends.every(send => send.payload.replyTo === 'fortloxstorage@gmail.com'));
    assert.deepEqual(h.sends.map(send => send.options.idempotencyKey), ['appointment/order_1/customer', 'appointment/order_1/admin']);
});

test('recipient errors do not block the other email or trigger retries', async () => {
    for (const email of ['customer@example.com', 'fortloxstorage@gmail.com']) {
        for (const thrown of [true, false]) {
            const h = harness();
            h.fail(email, thrown);
            await assert.doesNotReject(h.helper.notifyAppointment(h.db, order.order_id));
            assert.equal(h.sends.length, 2);
            assert.equal(h.sends.filter(send => send.payload.to[0] === email).length, 1);
        }
    }
});

test('database and configuration failures do not reject a successful booking', async () => {
    const h = harness();
    h.unavailable();
    await assert.doesNotReject(h.helper.notifyAppointment(h.db, order.order_id));
    delete h.env.RESEND_API_KEY;
    await assert.doesNotReject(h.helper.notifyAppointment(h.db, order.order_id));
    assert.equal(h.sends.length, 0);
});

test('missed appointment sends one customer email with the rescheduling notice', async () => {
    const h = harness();
    assert.equal(await h.helper.notifyMissedAppointment(h.db, order), true);
    assert.equal(h.sends.length, 1);
    assert.deepEqual(h.sends[0].payload.to, ['customer@example.com']);
    assert.match(h.sends[0].payload.subject, /Pick Up Appointment Cancelled/);
    assert.match(h.sends[0].payload.text, /reschedule your appointment for a new date and time/);
    assert.match(h.sends[0].payload.text, /2:00 PM – 2:30 PM/);
    assert.equal(h.sends[0].options.idempotencyKey, 'missed-appointment/order_1/customer');
});

test('cancellation email failure is returned without retrying or throwing', async () => {
    const h = harness(); h.fail('customer@example.com', true);
    assert.equal(await h.helper.notifyMissedAppointment(h.db, order), false);
    assert.equal(h.sends.length, 1);
});
