// Lugg integration tests. Same harness style as the other tests: transpile TS on the fly,
// inject mocks. No network, no Supabase, no Stripe: everything external is faked.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function loader(mocks = {}, env = {}) {
    const cache = new Map();
    const fakeProcess = { ...process, env };
    function load(file) {
        file = path.resolve(file);
        if (cache.has(file)) return cache.get(file).exports;
        const module = { exports: {} }; cache.set(file, module);
        const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
        new Function('require', 'module', 'exports', 'process', 'console', code)(name => {
            if (Object.hasOwn(mocks, name)) return mocks[name];
            if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'));
            if (name.startsWith('@/')) return load(path.join(root, name.slice(2) + '.ts'));
            return require(name);
        }, module, module.exports, fakeProcess, { error() {}, info() {}, log() {}, warn() {} });
        return module.exports;
    }
    return load;
}
const lugg = file => path.join(root, 'utils/lugg', file + '.ts');
const load = loader();

const HOURS = { timeZone: 'America/New_York', days: [1, 2, 3, 4, 5], startMinute: 540, endMinute: 1020 };

// ------------------------------------------------------------------ pricing
describe('pricing', () => {
    const { customerPriceCents, fareRange } = load(lugg('pricing'));
    test('uses the high end of the estimate plus markup, rounded up to a dollar', () => {
        assert.equal(customerPriceCents([{ total: 5486 }, { total: 7196 }], { markupPercent: 20, minimumCents: 2500 }), 8700);
        assert.equal(customerPriceCents([{ total: 10000 }], { markupPercent: 20, minimumCents: 2500 }), 12000);
        assert.equal(customerPriceCents([{ total: 10001 }], { markupPercent: 0, minimumCents: 0 }), 10100);
    });
    test('never charges below the minimum', () => {
        assert.equal(customerPriceCents([{ total: 900 }], { markupPercent: 20, minimumCents: 2500 }), 2500);
    });
    test('rejects missing or malformed estimates', () => {
        assert.throws(() => fareRange([]));
        assert.throws(() => fareRange(null));
        assert.throws(() => fareRange([{ total: -5 }]));
        assert.deepEqual(fareRange([{ total: 300 }, { total: 100 }]), { lowCents: 100, highCents: 300 });
    });
});

// ------------------------------------------------------------------ schedule / working hours
describe('working hours', () => {
    const { isWithinWorkingHours, offerableWindows, orderSlotFromWindow, upcomingWorkingDates } = load(lugg('schedule'));
    test('upcoming working dates: Fort Lox-local days, weekends skipped, today included', () => {
        const satNight = new Date('2026-12-13T02:30:00Z'); // Sat Dec 12, 9:30 PM Eastern
        const dates = upcomingWorkingDates(HOURS, satNight, 14);
        assert.equal(dates[0], '2026-12-14');
        assert.equal(dates.length, 10);
        assert.ok(!dates.includes('2026-12-19') && !dates.includes('2026-12-20'));
        assert.equal(upcomingWorkingDates(HOURS, new Date('2026-12-08T13:00:00Z'), 1)[0], '2026-12-08');
        assert.deepEqual(upcomingWorkingDates({ ...HOURS, days: [6, 7] }, satNight, 8), ['2026-12-12', '2026-12-13', '2026-12-19']);
    });
    const w = (start, end, extra = {}) => ({ id: start, available: true, ondemand: false, start_at: start, end_at: end, ...extra });
    test('accepts weekday windows fully inside 9-5 Eastern, in standard and daylight time', () => {
        assert.equal(isWithinWorkingHours(w('2026-12-08T09:00:00-05:00', '2026-12-08T10:00:00-05:00'), HOURS), true);
        assert.equal(isWithinWorkingHours(w('2026-12-08T16:00:00-05:00', '2026-12-08T17:00:00-05:00'), HOURS), true);
        assert.equal(isWithinWorkingHours(w('2026-07-07T13:00:00Z', '2026-07-07T14:00:00Z'), HOURS), true); // 9-10 EDT
        assert.equal(isWithinWorkingHours(w('2026-07-07T12:00:00Z', '2026-07-07T13:00:00Z'), HOURS), false); // 8-9 EDT
    });
    test('rejects early, late, overlapping-close and weekend windows', () => {
        assert.equal(isWithinWorkingHours(w('2026-12-08T08:00:00-05:00', '2026-12-08T09:00:00-05:00'), HOURS), false);
        assert.equal(isWithinWorkingHours(w('2026-12-08T16:30:00-05:00', '2026-12-08T17:30:00-05:00'), HOURS), false);
        assert.equal(isWithinWorkingHours(w('2026-12-12T10:00:00-05:00', '2026-12-12T11:00:00-05:00'), HOURS), false); // Saturday
        assert.equal(isWithinWorkingHours(w('2026-12-13T10:00:00-05:00', '2026-12-13T11:00:00-05:00'), HOURS), false); // Sunday
        assert.equal(isWithinWorkingHours({ start_at: null, end_at: null }, HOURS), false);
        assert.equal(isWithinWorkingHours(w('2026-12-08T10:00:00-05:00', '2026-12-08T09:00:00-05:00'), HOURS), false);
    });
    test('offerable windows drop unavailable, on-demand, too-soon and out-of-hours slots, sorted', () => {
        const now = new Date('2026-12-08T13:00:00Z'); // 8am ET Tuesday
        const offered = offerableWindows([
            w('2026-12-08T11:00:00-05:00', '2026-12-08T12:00:00-05:00'),
            w('2026-12-08T09:00:00-05:00', '2026-12-08T10:00:00-05:00'), // inside 2h lead
            w('2026-12-08T12:00:00-05:00', '2026-12-08T13:00:00-05:00', { available: false }),
            w('2026-12-08T13:00:00-05:00', '2026-12-08T14:00:00-05:00', { ondemand: true }),
            w('2026-12-08T10:00:00-05:00', '2026-12-08T11:00:00-05:00'),
            w('2026-12-12T10:00:00-05:00', '2026-12-12T11:00:00-05:00'),
        ], HOURS, now, 120);
        assert.deepEqual(offered.map(o => o.startAt), ['2026-12-08T10:00:00-05:00', '2026-12-08T11:00:00-05:00']);
        assert.match(offered[0].label, /Tue, Dec 8, 10 AM/);
    });
    test('order slot is the Eastern date and HH:MM start', () => {
        assert.deepEqual(orderSlotFromWindow('2026-12-08T14:00:00Z', 'America/New_York'), { scheduled_date: '2026-12-08', scheduled_time: '09:00' });
    });
});

// ------------------------------------------------------------------ trip helpers
describe('trip helpers', () => {
    const t = load(lugg('trip'));
    test('direction and arrival anchor follow the customer stop', () => {
        assert.equal(t.directionForOrderType('Fort Lox Retrieval'), 'to_storage');
        assert.equal(t.directionForOrderType('Customer Retrieval'), 'to_customer');
        assert.equal(t.directionForOrderType('Box Return'), 'to_storage');
        assert.throws(() => t.directionForOrderType('New Box'));
        assert.equal(t.arrivalRefFor('to_storage'), 'origin');
        assert.equal(t.arrivalRefFor('to_customer'), 'destination');
    });
    test('stops put the customer first for pickups and last for deliveries', () => {
        const address = t.normalizeAddress({ street: ' 2000  NE 15th St ', city: 'Fort Lauderdale', state: 'fl', zip: '33304', unit: 'Apt 4' });
        const wh = { address: 'WAREHOUSE', instructions: 'Unit 5-A' };
        const pickup = t.buildStops('to_storage', address, wh);
        assert.equal(pickup[0].location, '2000 NE 15th St, Fort Lauderdale, FL 33304');
        assert.equal(pickup[0].address2, 'Apt 4');
        assert.equal(pickup[1].location, 'WAREHOUSE');
        assert.equal(t.buildStops('to_customer', address, wh)[0].location, 'WAREHOUSE');
    });
    test('address validation and box sizing', () => {
        assert.throws(() => t.normalizeAddress({ street: 'x', city: 'y', state: 'FL', zip: 'abc' }), /ZIP/);
        assert.throws(() => t.normalizeAddress({ street: '', city: 'y', state: 'FL', zip: '33304' }), /full address/);
        assert.deepEqual(t.boxesToLuggItems([{ size: 'Small' }, { size: 'Extra Large' }]), [{ dimensions: [16, 12, 9], weight: 15 }, { dimensions: [38, 22, 16], weight: 50 }]);
        assert.throws(() => t.boxesToLuggItems([]));
        assert.throws(() => t.boxesToLuggItems([{ size: 'Huge' }]));
    });
});

// ------------------------------------------------------------------ signed quotes
describe('signed quotes', () => {
    const { signQuote, verifyQuote } = load(lugg('quoteToken'));
    const claims = { userId: 'u1', orderType: 'Fort Lox Retrieval', boxIds: ['b2', 'b1'], address: {}, quoteId: 'q', product: 'van', fareLowCents: 1, fareHighCents: 2, priceCents: 2500, coveredByAddOn: false, arrivalRef: 'origin', windows: [] };
    test('round-trips and sorts box ids', () => {
        const token = signQuote(claims, 'secret', 1000);
        const back = verifyQuote(token, 'secret', 2000);
        assert.deepEqual(back.boxIds, ['b1', 'b2']);
        assert.equal(back.priceCents, 2500);
    });
    test('rejects tampering, wrong secret, expiry and junk', () => {
        const token = signQuote(claims, 'secret', 1000);
        const [body, sig] = token.split('.');
        const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), priceCents: 1 })).toString('base64url');
        assert.throws(() => verifyQuote(`${forged}.${sig}`, 'secret', 2000), /verified/);
        assert.throws(() => verifyQuote(token, 'other', 2000), /verified/);
        assert.throws(() => verifyQuote(token, 'secret', 1000 + 31 * 60000), /expired/);
        assert.throws(() => verifyQuote('nope', 'secret'), /expired/);
        assert.throws(() => verifyQuote(undefined, 'secret'));
        assert.throws(() => signQuote(claims, ''));
    });
});

// ------------------------------------------------------------------ webhook signatures
describe('Svix webhook signatures', () => {
    const { verifySvixSignature, signSvixPayload } = load(lugg('webhookSignature'));
    const secret = 'whsec_' + Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
    const headers = h => ({ get: name => h[name] ?? null });
    const body = '{"id":"evt","type":"booking.completed"}';
    const now = 1_800_000_000;
    test('accepts a valid signature, including one among several', () => {
        const sig = signSvixPayload(secret, 'msg_1', now, body);
        assert.equal(verifySvixSignature(secret, headers({ 'svix-id': 'msg_1', 'svix-timestamp': String(now), 'svix-signature': `v1,${sig}` }), body, now).id, 'msg_1');
        assert.ok(verifySvixSignature(secret, headers({ 'svix-id': 'msg_1', 'svix-timestamp': String(now), 'svix-signature': `v1,AAAA v1,${sig}` }), body, now));
    });
    test('rejects altered body, wrong id, stale timestamp, missing headers and empty secret', () => {
        const sig = signSvixPayload(secret, 'msg_1', now, body);
        const ok = { 'svix-id': 'msg_1', 'svix-timestamp': String(now), 'svix-signature': `v1,${sig}` };
        assert.throws(() => verifySvixSignature(secret, headers(ok), body + ' ', now), /does not match/);
        assert.throws(() => verifySvixSignature(secret, headers({ ...ok, 'svix-id': 'msg_2' }), body, now), /does not match/);
        assert.throws(() => verifySvixSignature(secret, headers(ok), body, now + 301), /too old/);
        assert.throws(() => verifySvixSignature(secret, headers({ ...ok, 'svix-signature': undefined }), body, now), /Missing/);
        assert.throws(() => verifySvixSignature('', headers(ok), body, now), /not configured/);
        assert.throws(() => verifySvixSignature(secret, headers({ ...ok, 'svix-signature': `v2,${sig}` }), body, now), /does not match/);
    });
});

// ------------------------------------------------------------------ booking snapshots
describe('booking state', () => {
    const { summarizeBooking, noticeForPhase } = load(lugg('bookingState'));
    const b = (state, dispatch_state, extra = {}) => ({ id: 'bk', state, dispatch_state, ...extra });
    test('phases follow the customer stop for each direction', () => {
        assert.equal(summarizeBooking(b('created', 'origin_pending'), 'to_storage').phase, 'scheduled');
        assert.equal(summarizeBooking(b('dispatched', 'origin_pending'), 'to_storage').phase, 'crew_assigned');
        assert.equal(summarizeBooking(b('dispatched', 'origin_driving'), 'to_storage').phase, 'on_the_way');
        assert.equal(summarizeBooking(b('dispatched', 'origin_at'), 'to_storage').phase, 'arrived');
        assert.equal(summarizeBooking(b('dispatched', 'destination_driving'), 'to_storage').phase, 'in_progress');
        assert.equal(summarizeBooking(b('dispatched', 'origin_driving'), 'to_customer').phase, 'in_progress');
        assert.equal(summarizeBooking(b('dispatched', 'destination_driving'), 'to_customer').phase, 'on_the_way');
        assert.equal(summarizeBooking(b('completed', 'destination_done'), 'to_customer').phase, 'completed');
        assert.equal(summarizeBooking(b('cancelled', 'origin_pending'), 'to_customer').phase, 'cancelled');
    });
    test('progress is monotonic and terminal states rank highest', () => {
        const p = (s, d) => summarizeBooking(b(s, d), 'to_storage').progress;
        assert.ok(p('created', 'origin_pending') < p('dispatched', 'origin_pending'));
        assert.ok(p('dispatched', 'origin_driving') < p('dispatched', 'destination_at'));
        assert.ok(p('dispatched', 'destination_done') < p('completed', 'destination_done'));
        assert.equal(p('cancelled', 'origin_pending'), p('completed', 'destination_done'));
    });
    test('collects proof photos, crew, final fare and in-transit flag', () => {
        const s = summarizeBooking(b('completed', 'destination_done', {
            crew: { members: [{ first_name: 'Ana' }, { first_name: 'Bo' }], phone_number: '+1555', eta: null, vehicle_type: 'van' },
            fare: { total: 5500 },
            dispatch: { events: [{ state: 'origin_done', route_position: 0, triggered_at: 'x', photo_urls: ['p1'] }, { state: 'destination_done', route_position: 1, triggered_at: 'y', photo_urls: ['p2', 'p1'] }] },
        }), 'to_storage');
        assert.deepEqual(s.proofPhotoUrls, ['p1', 'p2']);
        assert.equal(s.crewName, 'Ana & Bo');
        assert.equal(s.finalFareCents, 5500);
        assert.equal(summarizeBooking(b('dispatched', 'origin_pending'), 'to_storage').orderInTransit, false);
        assert.equal(summarizeBooking(b('dispatched', 'origin_driving'), 'to_storage').orderInTransit, true);
        assert.equal(noticeForPhase('arrived'), null);
        assert.equal(noticeForPhase('cancelled'), 'cancelled_by_partner');
    });
});

// ------------------------------------------------------------------ config guards
describe('config', () => {
    const { isDemoMode, getLuggConfig, isDeliveryEnabled } = load(lugg('config'));
    const demo = { LUGG_DEMO_MODE: 'true', LUGG_API_URL: 'https://api-sandbox.lugg.com', STRIPE_SECRET_KEY: 'sk_test_x', NODE_ENV: 'development' };
    test('demo mode can never turn on in production, on Vercel, with production Lugg or live Stripe', () => {
        assert.equal(isDemoMode(demo), true);
        assert.equal(isDemoMode({ ...demo, NODE_ENV: 'production' }), false);
        assert.equal(isDemoMode({ ...demo, VERCEL: '1' }), false);
        assert.equal(isDemoMode({ ...demo, VERCEL_ENV: 'preview' }), false);
        assert.equal(isDemoMode({ ...demo, LUGG_API_URL: 'https://api.lugg.com' }), false);
        assert.equal(isDemoMode({ ...demo, STRIPE_SECRET_KEY: 'sk_live_x' }), false);
        assert.equal(isDemoMode({ ...demo, LUGG_DEMO_MODE: 'false' }), false);
    });
    test('defaults match the decisions and bad settings fail loudly', () => {
        const c = getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's' });
        assert.equal(c.markupPercent, 20);
        assert.equal(c.minimumCents, 2500);
        assert.deepEqual(c.hours, HOURS);
        assert.equal(c.isSandbox, true);
        assert.equal(c.simulateCrew, true);
        assert.match(c.warehouseAddress, /1331 S\. Dixie Hwy/);
        assert.throws(() => getLuggConfig({}), /not configured/);
        assert.throws(() => getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's', LUGG_API_URL: 'https://evil.example.com' }), /lugg\.com/);
        assert.throws(() => getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's', LUGG_MARKUP_PERCENT: 'lots' }), /Invalid/);
        assert.throws(() => getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's', LUGG_API_URL: 'https://api.lugg.com' }), /SIGNING_SECRET/);
        const prod = getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's', LUGG_API_URL: 'https://api.lugg.com', LUGG_QUOTE_SIGNING_SECRET: 'k' });
        assert.equal(prod.simulateCrew, false); // never send test_specifications to production
        assert.equal(isDeliveryEnabled({}), false);
        assert.equal(isDeliveryEnabled({ FORTLOX_DELIVERY_ENABLED: 'true' }), true);
    });
});

// ------------------------------------------------------------------ API client
describe('Lugg client', () => {
    const { createLuggClient, clearLuggTokenCache, LuggApiError, customerMessageForLuggError } = load(lugg('client'));
    const config = { apiUrl: 'https://api-sandbox.lugg.com', clientId: 'id', clientSecret: 'secret' };
    const res = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });
    test('caches the token, sends version header, retries once on 401', async () => {
        clearLuggTokenCache();
        const calls = [];
        let bookingCalls = 0;
        const fetch = async (url, init) => {
            calls.push({ url, init });
            if (url.endsWith('/oauth/token')) return res(200, { access_token: `tok${calls.length}` });
            bookingCalls++;
            return bookingCalls === 1 ? res(401, { type: 'authentication_error' }) : res(200, { id: 'bk', state: 'created' });
        };
        const client = createLuggClient(config, fetch);
        assert.equal((await client.getBooking('bk')).id, 'bk');
        assert.equal(calls.filter(c => c.url.endsWith('/oauth/token')).length, 2);
        assert.equal(calls[1].init.headers.Accept, 'application/vnd.lugg+json; version=2');
        await client.getBooking('bk');
        assert.equal(calls.filter(c => c.url.endsWith('/oauth/token')).length, 2, 'token reused');
    });
    test('turns API errors into typed errors with customer-safe messages', async () => {
        clearLuggTokenCache();
        const fetch = async url => url.endsWith('/oauth/token') ? res(200, { access_token: 't' })
            : res(422, { type: 'invalid_request_error', code: 'outside_service_area', param: 'stops[0].location', message: 'raw', request_id: 'r' }, { 'retry-after': '3' });
        const error = await createLuggClient(config, fetch).batchQuote([], []).catch(e => e);
        assert.ok(error instanceof LuggApiError);
        assert.equal(error.code, 'outside_service_area');
        assert.equal(error.retryAfterSeconds, 3);
        assert.match(customerMessageForLuggError(error), /outside our delivery area/);
        assert.match(customerMessageForLuggError(new LuggApiError('x', 422, null, null, 'arrival_window_id')), /just taken/);
        assert.match(customerMessageForLuggError(new Error('socket')), /could not reach/);
    });
    test('authentication failure is reported without leaking the secret', async () => {
        clearLuggTokenCache();
        const error = await createLuggClient(config, async () => res(401, { type: 'authentication_error' })).getBooking('x').catch(e => e);
        assert.equal(error.status, 401);
        assert.ok(!String(error.message).includes('secret'));
    });
});

// ------------------------------------------------------------------ service (end to end with fakes)
function harness({ addOn = false, now = new Date('2026-12-07T15:00:00Z') } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lugg-test-'));
    const { createDemoStore, DEMO_CUSTOMER_ID } = load(lugg('demoStore'));
    const { createLuggService, TripError } = load(lugg('service'));
    const { LuggApiError } = load(lugg('client'));
    const storeFile = path.join(dir, 'store.json');
    let clock = now;
    const store = createDemoStore(storeFile, () => clock);
    const calls = { bookings: [], cancels: [], captures: [], releases: [], refunds: [], notices: [], staff: [], checkouts: [] };
    let bookingSeq = 0;
    const fakeLugg = {
        batchQuote: async () => ({ data: [{ id: 'q-lite', product: 'lite', fare_estimate: [{ total: 5486 }, { total: 7196 }] }], recommended: 'q-lite' }),
        schedule: async () => ({ arrival_windows: [
            { id: 'w1', available: true, ondemand: false, start_at: '2026-12-08T10:00:00-05:00', end_at: '2026-12-08T11:00:00-05:00' },
            { id: 'w-sat', available: true, ondemand: false, start_at: '2026-12-12T10:00:00-05:00', end_at: '2026-12-12T11:00:00-05:00' },
        ] }),
        createBooking: async body => {
            calls.bookings.push(body);
            if (fakeLugg.failNext) { const f = fakeLugg.failNext; fakeLugg.failNext = null; throw f; }
            return { id: `bk${++bookingSeq}`, hid: `HID${bookingSeq}`, state: 'created', dispatch_state: 'origin_pending', share_url: 'https://lugg.com/track/secret' };
        },
        getBooking: async id => fakeLugg.remote[id] ?? ({ id, state: 'created' }),
        remote: {},
        cancelBooking: async id => {
            calls.cancels.push(id);
            if (fakeLugg.cancelFails) throw new LuggApiError('no', 409);
            if (fakeLugg.onCancel) await fakeLugg.onCancel(id); // e.g. Lugg's webhook beating our response
            return { id, state: 'cancelled' };
        },
        onCancel: null,
        failNext: null, cancelFails: false,
    };
    const hold = { intentStatus: 'requires_capture', amountOverride: null };
    const payments = {
        createHoldCheckout: async input => { calls.checkouts.push(input); return { sessionId: `cs_${input.tripId}`, url: 'https://checkout.stripe.test/x' }; },
        getSessionHold: async sessionId => ({ tripId: sessionId.slice(3), paymentIntentId: 'pi_1', intentStatus: hold.intentStatus, amountCents: hold.amountOverride ?? 8700, currency: 'usd' }),
        capture: async (id, key) => { calls.captures.push(key); if (payments.captureFails) throw new Error('card declined'); },
        release: async (id, key) => { calls.releases.push(key); },
        refund: async (id, key) => { calls.refunds.push(key); },
        expireSession: async () => {},
        captureFails: false,
    };
    const notifier = {
        customer: async (kind, trip) => { calls.notices.push(kind); },
        staff: async subject => { calls.staff.push(subject); },
    };
    const config = load(lugg('config')).getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 'secret' });
    let ids = 0;
    const service = createLuggService({ store, lugg: fakeLugg, payments, notifier, config, now: () => clock, newId: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}` });
    const setup = async () => { if (addOn) await store.setAddOn(true); };
    const address = { street: '2000 NE 15th St', city: 'Fort Lauderdale', state: 'FL', zip: '33304' };
    const urls = { successUrl: id => `https://site/ok?trip=${id}`, cancelUrl: id => `https://site/no?trip=${id}` };
    const book = async (boxIds = ['demo-box-1'], orderType = 'Fort Lox Retrieval') => {
        const q = await service.quote({ userId: DEMO_CUSTOMER_ID, orderType, boxIds, address });
        return { q, started: await service.start({ userId: DEMO_CUSTOMER_ID, quoteToken: q.quoteToken, windowId: q.windows[0].id, ...urls }) };
    };
    return { store, storeFile, service, calls, fakeLugg, payments, hold, setup, book, address, urls, TripError, LuggApiError, DEMO_CUSTOMER_ID, setClock: d => { clock = d; } };
}

describe('Lugg service', () => {
    test('quote: live price with markup, only working-hour windows, signed token', async () => {
        const h = harness(); await h.setup();
        const q = await h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', boxIds: ['demo-box-1'], address: h.address });
        assert.equal(q.priceCents, 8700);
        assert.equal(q.coveredByAddOn, false);
        assert.deepEqual(q.windows.map(w => w.id), ['w1']); // Saturday dropped
        assert.ok(q.quoteToken.includes('.'));
    });
    test('quote: asks Lugg one working day at a time and merges the days, like a day picker', async () => {
        const h = harness(); await h.setup();
        const asked = [];
        const day = (date, id) => ({ id, available: true, ondemand: false, start_at: `${date}T10:00:00-05:00`, end_at: `${date}T11:00:00-05:00` });
        h.fakeLugg.schedule = async (quoteId, ref, from, through) => {
            asked.push([from, through]);
            if (from === '2026-12-09') throw new h.LuggApiError('busy', 503); // one bad day is skipped
            return { arrival_windows: from === '2026-12-08' ? [day(from, 'tue'), day(from, 'tue')] : from === '2026-12-10' ? [day(from, 'thu')] : [] };
        };
        const q = await h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', boxIds: ['demo-box-1'], address: h.address });
        assert.ok(asked.every(([from, through]) => from === through));
        assert.ok(asked.length >= 9 && asked.length <= 10, `asked ${asked.length} days`); // two weeks of weekdays
        assert.ok(!asked.some(([from]) => ['2026-12-12', '2026-12-13'].includes(from))); // no weekend requests
        assert.deepEqual(q.windows.map(w => w.id), ['tue', 'thu']); // merged, de-duplicated, in order
        assert.deepEqual([...new Set(q.windows.map(w => w.date))], ['2026-12-08', '2026-12-10']);
        h.fakeLugg.schedule = async () => { throw new h.LuggApiError('down', 503); };
        await assert.rejects(h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', boxIds: ['demo-box-1'], address: h.address }), h.TripError);
        h.fakeLugg.schedule = async () => ({ arrival_windows: [] });
        await assert.rejects(h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', boxIds: ['demo-box-1'], address: h.address }), /next two weeks/);
    });
    test('quote: refuses boxes that are not eligible, not owned, or bad addresses', async () => {
        const h = harness(); await h.setup();
        const q = input => h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', address: h.address, ...input });
        await assert.rejects(q({ boxIds: ['demo-box-3'] }), /at home/); // in storage, cannot be picked up
        await assert.rejects(q({ boxIds: ['someone-elses'] }), /do not belong/);
        await assert.rejects(q({ boxIds: [] }), /at least one/);
        await assert.rejects(q({ boxIds: ['demo-box-1'], address: { ...h.address, zip: 'x' } }), /ZIP/);
        await assert.rejects(q({ boxIds: ['demo-box-1'], orderType: 'New Box' }), /pickup, delivery or return/);
        await assert.rejects(q({ boxIds: ['demo-box-1'], orderType: 'Box Return' }), /not part of a return/); // no return started
    });
    test('paid trip: card hold -> Lugg booking -> order -> capture -> notice', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        assert.equal(started.trip.status, 'pending_payment');
        assert.equal(started.checkoutUrl, 'https://checkout.stripe.test/x');
        assert.equal(h.calls.checkouts[0].amountCents, 8700);

        h.hold.intentStatus = 'requires_payment_method';
        assert.equal((await h.service.finalize(started.trip.id)).status, 'pending_payment', 'not paid yet: nothing happens');
        assert.equal(h.calls.bookings.length, 0);

        h.hold.intentStatus = 'requires_capture';
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'booked');
        assert.equal(trip.paymentStatus, 'captured');
        assert.equal(trip.luggHid, 'HID1');
        const body = h.calls.bookings[0];
        assert.equal(body.customer_notifications_enabled, false);
        assert.deepEqual(body.test_specifications, { mode: 'auto' });
        assert.equal(body.quote_id, 'q-lite');
        assert.equal(body.arrival_window_id, 'w1');
        assert.equal(body.arrival_window_ref, 'origin');
        assert.equal(body.metadata.fortlox_trip_id, trip.id);
        assert.deepEqual(h.calls.captures, [`lugg-capture/${trip.id}`]);
        assert.deepEqual(h.calls.notices, ['booked']);
        const state = await h.store.state();
        assert.equal(state.orders[0].status, 'Scheduled');
        assert.equal(state.orders[0].scheduled_time, '10:00');
        assert.ok(!JSON.stringify(load(lugg('store')).publicTrip(trip)).includes('lugg.com/track'), 'share_url never exposed');
        assert.ok(!('paymentIntentId' in load(lugg('store')).publicTrip(trip)));
    });
    test('finalize is idempotent under concurrent calls (webhook + return page)', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const [a, b, c] = await Promise.all([h.service.finalize(started.trip.id), h.service.finalize(started.trip.id), h.service.finalize(started.trip.id)]);
        assert.equal(h.calls.bookings.length, 1);
        assert.equal(h.calls.captures.length, 1);
        assert.ok([a, b, c].some(t => t.status === 'booked'));
        assert.equal((await h.store.state()).orders.length, 1);
        await h.service.finalize(started.trip.id);
        assert.equal(h.calls.bookings.length, 1);
    });
    test('Lugg refuses: hold released, trip failed, customer told, no order', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.fakeLugg.failNext = new h.LuggApiError('gone', 422, 'invalid_request_error', null, 'arrival_window_id');
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'failed');
        assert.equal(trip.paymentStatus, 'released');
        assert.match(trip.failureReason, /just taken/);
        assert.equal(h.calls.releases.length, 1);
        assert.equal(h.calls.captures.length, 0);
        assert.deepEqual(h.calls.notices, ['booking_failed']);
        assert.equal((await h.store.state()).orders.length, 0);
    });
    test('stale quote falls back to booking the same route, vehicle and time', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.fakeLugg.failNext = new h.LuggApiError('Quote not found', 404);
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'booked');
        assert.equal(h.calls.bookings.length, 2);
        assert.equal(h.calls.bookings[1].product, 'lite');
        assert.equal(h.calls.bookings[1].arrival_window_from, '2026-12-08T10:00:00-05:00');
        assert.equal(h.calls.bookings[1].stops.length, 2);
        assert.equal(h.calls.bookings[1].customer_notifications_enabled, false);
    });
    test('a phone number Lugg refuses is replaced by the Fort Lox number', async () => {
        const h = harness(); await h.setup();
        const realGetCustomer = h.store.getCustomer.bind(h.store);
        h.store.getCustomer = async id => ({ ...(await realGetCustomer(id)), phone: '(305) 555-1234' });
        const { started } = await h.book();
        h.fakeLugg.failNext = new h.LuggApiError('Validation failed: Phone number is invalid', 422, 'validation_error');
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'booked');
        assert.equal(h.calls.bookings.length, 2);
        assert.equal(h.calls.bookings[0].customer.phone_number, '+13055551234');
        assert.equal(h.calls.bookings[1].customer.phone_number, '+17543020185');
        assert.equal(h.calls.bookings[1].customer.email, h.calls.bookings[0].customer.email);
    });
    test('a customer with no usable phone is booked with the Fort Lox number', async () => {
        const h = harness(); await h.setup();
        const realGetCustomer = h.store.getCustomer.bind(h.store);
        h.store.getCustomer = async id => ({ ...(await realGetCustomer(id)), phone: '123456789' });
        const { started } = await h.book();
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'booked');
        assert.equal(h.calls.bookings[0].customer.phone_number, '+17543020185');
    });
    test('profile phones are turned into the format Lugg wants', () => {
        const { plausiblePhone, normalizePhone } = load(lugg('service'));
        assert.equal(plausiblePhone('+13055551234'), true);
        assert.equal(plausiblePhone('+447911123456'), true);
        assert.equal(plausiblePhone('+11234566789'), false); // area code starts with 1
        assert.equal(plausiblePhone('+15555550123'), false); // 555-01xx is reserved for fiction
        assert.equal(normalizePhone('(954) 555-1234'), '+19545551234');
        assert.equal(normalizePhone('954-555-1234'), '+19545551234');
        assert.equal(normalizePhone('19545551234'), '+19545551234');
        assert.equal(normalizePhone('+1 954 555 1234'), '+19545551234');
        assert.equal(normalizePhone('123456789'), null);
        assert.equal(normalizePhone(''), null);
        assert.equal(normalizePhone(null), null);
    });
    test('capture failure cancels the Lugg job and the order', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.payments.captureFails = true;
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'failed');
        assert.deepEqual(h.calls.cancels, ['bk1']);
        assert.equal((await h.store.state()).orders[0].status, 'Cancelled');
    });
    test('network error while booking keeps the hold and flags staff (no double booking)', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.fakeLugg.failNext = new TypeError('fetch failed');
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'booking');
        assert.equal(trip.needsReview, true);
        assert.equal(h.calls.releases.length, 0);
        assert.deepEqual(h.calls.staff, ['Lugg booking needs attention']);
        await h.service.finalize(started.trip.id);
        assert.equal(h.calls.bookings.length, 1, 'no automatic retry');
    });
    test('payment that does not match the trip is refused and flagged', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.hold.amountOverride = 100;
        await assert.rejects(h.service.finalize(started.trip.id), /could not be verified/);
        assert.equal(h.calls.bookings.length, 0);
        assert.equal((await h.store.getTrip(started.trip.id)).needsReview, true);
    });
    test('start: tampered, foreign or out-of-list quotes and double-booking are refused', async () => {
        const h = harness(); await h.setup();
        const q = await h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', boxIds: ['demo-box-1'], address: h.address });
        await assert.rejects(h.service.start({ userId: 'someone-else', quoteToken: q.quoteToken, windowId: 'w1', ...h.urls }), /different customer/);
        await assert.rejects(h.service.start({ userId: h.DEMO_CUSTOMER_ID, quoteToken: q.quoteToken, windowId: 'w-sat', ...h.urls }), /offered times/);
        await assert.rejects(h.service.start({ userId: h.DEMO_CUSTOMER_ID, quoteToken: q.quoteToken.slice(0, -2) + 'xx', windowId: 'w1', ...h.urls }), /verified/);
        await h.service.start({ userId: h.DEMO_CUSTOMER_ID, quoteToken: q.quoteToken, windowId: 'w1', ...h.urls });
        await assert.rejects(h.service.start({ userId: h.DEMO_CUSTOMER_ID, quoteToken: q.quoteToken, windowId: 'w1', ...h.urls }), /already being booked/);
    });
    test('add-on customers are booked immediately without payment; losing the add-on blocks free booking', async () => {
        const h = harness({ addOn: true }); await h.setup();
        const q = await h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', boxIds: ['demo-box-1'], address: h.address });
        assert.equal(q.priceCents, 0);
        await h.store.setAddOn(false);
        await assert.rejects(h.service.start({ userId: h.DEMO_CUSTOMER_ID, quoteToken: q.quoteToken, windowId: 'w1', ...h.urls }), /no longer active/);
        await h.store.setAddOn(true);
        const { trip, checkoutUrl } = await h.service.start({ userId: h.DEMO_CUSTOMER_ID, quoteToken: q.quoteToken, windowId: 'w1', ...h.urls });
        assert.equal(checkoutUrl, null);
        assert.equal(trip.status, 'booked');
        assert.equal(h.calls.checkouts.length, 0);
        assert.equal(h.calls.captures.length, 0);
    });
    test('webhook/poll updates: in transit, completion with Lugg proof, review flag, notices once', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        const snap = (state, dispatch_state, extra = {}) => ({ id: 'bk1', state, dispatch_state, ...extra });
        await h.service.applyBooking(snap('dispatched', 'origin_pending', { crew: { members: [{ first_name: 'Ana' }] } }));
        await h.service.applyBooking(snap('dispatched', 'origin_driving'));
        let state = await h.store.state();
        assert.equal(state.orders[0].status, 'In Transit');
        // An older event arriving late is ignored.
        const stale = await h.service.applyBooking(snap('dispatched', 'origin_pending'));
        assert.equal(stale.reason, 'stale');
        await h.service.applyBooking(snap('completed', 'destination_done', { fare: { total: 9000 }, dispatch: { events: [{ state: 'destination_done', route_position: 1, triggered_at: 'x', photo_urls: ['https://proof/1.jpg'] }] } }));
        await h.service.applyBooking(snap('completed', 'destination_done'));
        state = await h.store.state();
        assert.equal(state.orders[0].status, 'Completed');
        assert.equal(state.orders[0].needs_review, true);
        assert.equal(state.orders[0].image_url, 'https://proof/1.jpg');
        assert.equal(state.boxes.find(b => b.box_id === 'demo-box-1').status, 'In Storage');
        const trip = await h.store.getTrip(booked.id);
        assert.equal(trip.status, 'completed');
        assert.match(trip.reviewReason, /above the customer's price/); // Lugg 90.00 > charged 87.00
        assert.deepEqual(h.calls.notices, ['booked', 'crew_assigned', 'on_the_way', 'completed']);
        assert.equal(h.calls.staff.length, 2);
        assert.match(h.calls.staff[0], /^New pickup: Tue, Dec 8, 10:00 to 11:00 AM$/);
        assert.equal(h.calls.staff[1], 'Pickup or delivery needs a look');
    });
    test('routine completion goes straight to Done; staff get one new-booking alert and a storage alert', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book(['demo-box-3'], 'Customer Retrieval'); // a delivery
        const booked = await h.service.finalize(started.trip.id);
        const snap = (state, dispatch_state, extra = {}) => ({ id: 'bk1', state, dispatch_state, ...extra });
        await h.service.applyBooking(snap('dispatched', 'origin_driving', { crew: { eta: '2026-12-08T14:20:00Z' } }));
        await h.service.applyBooking(snap('dispatched', 'origin_driving')); // repeat: no second alert
        await h.service.applyBooking(snap('completed', 'destination_done', { fare: { total: 5000 }, dispatch: { events: [{ state: 'destination_done', route_position: 1, triggered_at: 'x', photo_urls: ['https://proof/1.jpg'] }] } }));
        const trip = await h.store.getTrip(booked.id);
        assert.equal(trip.status, 'completed');
        assert.equal(trip.needsReview, false);
        assert.equal((await h.store.state()).orders[0].needs_review, false);
        assert.deepEqual(h.calls.staff.map(subject => subject.replace(/:.*/, '')), ['New delivery', 'Crew heading to storage']);
        assert.ok(trip.noticesSent.includes('staff_booked') && trip.noticesSent.includes('staff_inbound'));
    });
    test('completion with no proof photo asks staff to confirm the boxes arrived', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        await h.service.applyBooking({ id: 'bk1', state: 'completed', dispatch_state: 'destination_done', fare: { total: 5000 } });
        const trip = await h.store.getTrip(booked.id);
        assert.equal(trip.needsReview, true);
        assert.match(trip.reviewReason, /no proof photo/);
    });
    test('staff alert text: who, the customer window, boxes and when storage is needed', () => {
        const { staffAlertCopy } = load(lugg('service'));
        const base = { direction: 'to_storage', windowStart: '2026-12-14T14:00:00Z', windowEnd: '2026-12-14T15:00:00Z', driveMinutes: 13, boxIds: ['a', 'b'], crewEta: null };
        const pickup = staffAlertCopy('staff_booked', base, { name: 'Dana Lee', boxNames: ['Winter clothes', 'Camping gear'] }, 'America/New_York');
        assert.equal(pickup.subject, 'New pickup: Mon, Dec 14, 9:00 to 10:00 AM');
        assert.equal(pickup.body, 'Dana Lee booked a pickup of 2 boxes (Winter clothes, Camping gear). Crew at the customer Mon, Dec 14, 9:00 to 10:00 AM. Crew expected at storage about 9:28 to 10:28 AM.');
        const delivery = staffAlertCopy('staff_booked', { ...base, direction: 'to_customer', boxIds: ['a'] }, { name: null, boxNames: ['Documents'] }, 'America/New_York');
        assert.match(delivery.body, /^A customer booked a delivery of 1 box \(Documents\)\..*Have the boxes ready at storage by 8:17 AM\.$/);
        const inbound = staffAlertCopy('staff_inbound', { ...base, direction: 'to_customer', crewEta: '2026-12-14T13:40:00Z' }, { name: 'Dana Lee', boxNames: [] }, 'America/New_York');
        assert.equal(inbound.subject, 'Crew heading to storage');
        assert.match(inbound.body, /Arriving about 8:40 AM\. Have them at the door\./);
    });
    test('unknown bookings are ignored; an early webhook is matched by our trip reference', async () => {
        const h = harness(); await h.setup();
        assert.equal((await h.service.applyBooking({ id: 'nope', state: 'created' })).reason, 'unknown booking');
        const { started } = await h.book();
        const early = await h.service.applyBooking({ id: 'bk-early', state: 'created', metadata: { fortlox_trip_id: started.trip.id } });
        assert.equal(early.tripId, started.trip.id);
        assert.equal(early.reason, 'not booked yet'); // order/payment untouched until finalize runs
    });
    test('Lugg cancelling a booked trip flags staff and tells the customer', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        await h.service.finalize(started.trip.id);
        await h.service.applyBooking({ id: 'bk1', state: 'cancelled', cancellation_type: 'unfulfilled' });
        const trip = await h.store.getTrip(started.trip.id);
        assert.equal(trip.status, 'cancelled');
        assert.match(trip.reviewReason, /unfulfilled/);
        assert.ok(h.calls.notices.includes('cancelled_by_partner'));
        assert.equal((await h.store.state()).orders[0].needs_review, true);
    });
    test('customer cancel: refunded >24h ahead, kept inside 24h, blocked once the crew is on the way', async () => {
        const h = harness(); await h.setup();
        const first = await h.book(['demo-box-1']);
        const booked = await h.service.finalize(first.started.trip.id);
        // Clock 15:00Z Dec 7, window 15:00Z Dec 8: exactly 24h away, inside a 25h cutoff.
        const result = await h.service.cancelForOrder(booked.orderId, { by: 'customer', freeCancelHours: 25 });
        assert.equal(result.refunded, false, 'inside the cutoff: no refund');
        assert.equal(result.trip.status, 'cancelled');
        assert.equal((await h.store.state()).orders.find(o => o.order_id === booked.orderId).status, 'Cancelled');
        // Lugg echoes our own cancellation: no "partner cancelled" notice.
        await h.service.applyBooking({ id: 'bk1', state: 'cancelled' });
        assert.ok(!h.calls.notices.includes('cancelled_by_partner'));

        const second = await h.book(['demo-box-2']);
        const booked2 = await h.service.finalize(second.started.trip.id);
        const early = await h.service.cancelForOrder(booked2.orderId, { by: 'customer', freeCancelHours: 12 });
        assert.equal(early.refunded, true);
        assert.equal(h.calls.refunds.length, 1);

        assert.equal(await h.service.cancelForOrder('not-a-lugg-order', { by: 'customer' }), null);
    });
    test('cancel is refused when the crew is on the way or Lugg refuses', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        await h.service.applyBooking({ id: 'bk1', state: 'dispatched', dispatch_state: 'origin_driving' });
        await assert.rejects(h.service.cancelForOrder(booked.orderId, { by: 'customer' }), /already on the way/);
        const h2 = harness(); await h2.setup();
        const b2 = await h2.book();
        const booked2 = await h2.service.finalize(b2.started.trip.id);
        h2.fakeLugg.cancelFails = true;
        await assert.rejects(h2.service.cancelForOrder(booked2.orderId, { by: 'customer' }), /call Fort Lox/);
        assert.equal(h2.calls.refunds.length, 0);
    });
    test('payment that takes too long (window now too close) is released, not booked', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.setClock(new Date('2026-12-08T14:45:00Z')); // 9:45 ET, window starts 10:00
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'failed');
        assert.equal(h.calls.bookings.length, 0);
        assert.equal(h.calls.releases.length, 1);
    });
});

// ------------------------------------------------------------------ changes to existing code
describe('existing flows stay safe', () => {
    test('missed-appointment cron never cancels Lugg trips', () => {
        const helpers = loader()(path.join(root, 'utils/missedAppointments.ts'));
        const now = new Date('2026-10-23T13:30:00Z');
        const order = { order_id: 'a', user_id: 'c', type: 'Fort Lox Retrieval', status: 'Scheduled', transport_method: 'Fort Lox', scheduled_date: '2026-10-23', scheduled_time: '09:00:00' };
        assert.equal(helpers.isMissedAppointment(order, now), true);
        assert.equal(helpers.isMissedAppointment({ ...order, fulfillment_provider: 'lugg' }, now), false);
    });
    test('completeOrder: Lugg proof replaces the photo check only for Lugg orders with partner proof', async () => {
        const updates = [];
        const make = order => ({ from(table) {
            const q = { _table: table, select() { return q; }, eq() { return q; }, in() { return q; }, delete() { return q; },
                update(patch) { updates.push({ table, patch }); return q; },
                single: async () => ({ data: order, error: null }),
                then(resolve) { resolve(table === 'order_boxes' ? { data: [{ boxes: { box_id: 'b1' } }], error: null } : { error: null }); },
            };
            return q;
        } });
        const { completeOrder, canCompleteOrder } = loader()(path.join(root, 'utils/completeOrder.ts'));
        const lugg = { order_id: 'o', user_id: 'u', type: 'Fort Lox Retrieval', status: 'Scheduled', transport_method: 'Fort Lox', fulfillment_provider: 'lugg', image_url: null };
        await completeOrder(make(lugg), 'o', undefined, { partnerProofPhotoUrls: ['https://proof'] });
        assert.deepEqual(updates.find(u => u.table === 'boxes').patch, { status: 'In Storage' });
        assert.equal(updates.find(u => u.table === 'orders').patch.image_url, 'https://proof');
        // Without partner proof, or for a non-Lugg order, the old rules still apply.
        await assert.rejects(completeOrder(make({ ...lugg, status: 'In Transit' }), 'o'), /delivery photo/);
        await assert.rejects(completeOrder(make({ ...lugg, fulfillment_provider: null }), 'o', undefined, { partnerProofPhotoUrls: [] }), /not ready/);
        assert.equal(canCompleteOrder({ status: 'Scheduled', transport_method: 'Fort Lox' }), false);
        assert.equal(canCompleteOrder({ status: 'Scheduled', transport_method: 'Fort Lox' }, true), true);
    });
});

describe('review fixes', () => {
    test('Lugg 5xx or 429 while booking = outcome unknown: hold kept, staff flagged, not released', async () => {
        for (const status of [502, 504, 429]) {
            const h = harness(); await h.setup();
            const { started } = await h.book();
            h.fakeLugg.failNext = new h.LuggApiError('upstream', status);
            const trip = await h.service.finalize(started.trip.id);
            assert.equal(trip.status, 'booking', `status ${status}`);
            assert.equal(trip.needsReview, true);
            assert.equal(h.calls.releases.length, 0, 'hold not released');
            assert.deepEqual(h.calls.staff, ['Lugg booking needs attention']);
        }
    });
    test('order id is saved as soon as the order exists (capture failure keeps the link)', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.payments.captureFails = true;
        const trip = await h.service.finalize(started.trip.id);
        assert.ok(trip.orderId, 'trip still points at its (cancelled) order');
        assert.equal(trip.paymentStatus, 'released', 'failed capture -> hold released');
    });
    test('failed cleanup cancel flags staff instead of claiming all is well', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.payments.captureFails = true;
        h.fakeLugg.cancelFails = true;
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'failed');
        assert.equal(trip.needsReview, true);
        assert.match(trip.reviewReason, /could not be cancelled automatically/);
        assert.ok(h.calls.staff.includes('Cancel a Lugg booking by hand'));
    });
    test('completion that landed mid-booking is caught up right after booking', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        // Lugg (sandbox auto mode) finishes before finalize records the order.
        h.fakeLugg.remote.bk1 = { id: 'bk1', state: 'completed', dispatch_state: 'destination_done', dispatch: { events: [{ state: 'destination_done', route_position: 1, triggered_at: 'x', photo_urls: ['https://proof/1.jpg'] }] } };
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'completed');
        assert.equal((await h.store.state()).orders[0].status, 'Completed');
    });
    test('an older snapshot never overwrites a newer one (conditional write)', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        await h.service.applyBooking({ id: 'bk1', state: 'dispatched', dispatch_state: 'origin_driving' });
        const before = (await h.store.getTrip(booked.id)).progress;
        assert.equal(await h.store.updateTripIfNewer(booked.id, { phase: 'scheduled', progress: 0 }, 0), null);
        assert.equal((await h.store.getTrip(booked.id)).progress, before);
    });
    test('non-UUID order_number on a foreign booking is ignored, not a crash', async () => {
        const h = harness(); await h.setup();
        const result = await h.service.applyBooking({ id: 'foreign', state: 'created', order_number: 'PO-1234' });
        assert.equal(result.reason, 'unknown booking');
    });
    test('notices are claimed atomically: concurrent updates send each one once', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        await h.service.finalize(started.trip.id);
        const snap = { id: 'bk1', state: 'dispatched', dispatch_state: 'origin_driving' };
        await Promise.all([h.service.applyBooking(snap), h.service.applyBooking(snap), h.service.applyBooking(snap)]);
        assert.equal(h.calls.notices.filter(n => n === 'on_the_way').length, 1);
    });
    test('abandoned checkout frees the boxes at once; a paid-after-all checkout is booked instead', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        h.hold.intentStatus = 'requires_payment_method';
        const gone = await h.service.abandonCheckout(started.trip.id);
        assert.equal(gone.status, 'failed');
        const again = await h.book(); // same box, no "already being booked"
        h.hold.intentStatus = 'requires_capture';
        assert.equal((await h.service.abandonCheckout(again.started.trip.id)).status, 'booked');
    });
    test('reconcile: finishes paid checkouts, expires old ones, flags stuck bookings once, syncs booked', async () => {
        const h = harness(); await h.setup();
        const paid = await h.book(['demo-box-1']);
        h.hold.intentStatus = 'requires_capture';
        let r = await h.service.reconcile();
        assert.equal(r.finalized, 1, JSON.stringify(r));
        assert.equal((await h.store.getTrip(paid.started.trip.id)).status, 'booked');

        const stuck = await h.book(['demo-box-2']);
        h.fakeLugg.failNext = new TypeError('fetch failed');
        await h.service.finalize(stuck.started.trip.id); // left in 'booking', already flagged
        await h.store.updateTrip(stuck.started.trip.id, { needsReview: false });
        h.setClock(new Date('2026-12-07T15:30:00Z'));
        h.calls.staff.length = 0;
        r = await h.service.reconcile();
        assert.equal(r.flagged, 1);
        assert.ok(r.synced >= 1);
        assert.deepEqual(h.calls.staff, ['Lugg trip stuck mid-booking']);
        r = await h.service.reconcile();
        assert.equal(r.flagged, 0, 'flags once');
    });
    // A Box Return the customer chose Fort Lox for: made by /api/process-return with no date until a pickup is booked.
    const seedReturn = (h, boxIds = ['demo-box-1', 'demo-box-2']) => {
        const raw = JSON.parse(fs.readFileSync(h.storeFile, 'utf8'));
        raw.orders.unshift({ order_id: 'ret-1', user_id: h.DEMO_CUSTOMER_ID, type: 'Box Return', status: 'Waiting for Approval', transport_method: 'Fort Lox',
            fulfillment_provider: 'lugg', scheduled_date: null, scheduled_time: null, street: '', city: '', state: '', zip_code: '', box_ids: boxIds,
            image_url: null, needs_review: false, review_reason: null, created_at: 'x', updated_at: 'x' });
        fs.writeFileSync(h.storeFile, JSON.stringify(raw));
    };
    test('return: boxes in a pending return are offered for return, not pickup', async () => {
        const h = harness(); await h.setup(); await h.store.setAddOn(false);
        seedReturn(h);
        const boxes = await h.service.boxesFor(h.DEMO_CUSTOMER_ID);
        const one = boxes.find(b => (b.id ?? b.box_id) === 'demo-box-1');
        assert.equal(one.returning, true); assert.equal(one.canReturn, true); assert.equal(one.canPickUp, false); assert.equal(one.busy, false);
        const other = boxes.find(b => (b.id ?? b.box_id) === 'demo-box-5');
        assert.equal(other.canReturn, false); assert.equal(other.canPickUp, true);
        await assert.rejects(h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', boxIds: ['demo-box-1'], address: h.address }), /Choose Return Boxes/);
        await assert.rejects(h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Box Return', boxIds: ['demo-box-5'], address: h.address }), /not part of a return/);
    });
    test('return: booking schedules the existing return order, completion recycles the boxes', async () => {
        const h = harness(); await h.setup(); await h.store.setAddOn(false);
        seedReturn(h);
        const { started } = await h.book(['demo-box-1', 'demo-box-2'], 'Box Return');
        const trip = await h.service.finalize(started.trip.id);
        assert.equal(trip.status, 'booked');
        assert.equal(trip.orderId, 'ret-1', 'no second order');
        assert.equal(trip.direction, 'to_storage');
        let state = await h.store.state();
        assert.equal(state.orders.length, 1);
        assert.equal(state.orders[0].status, 'Scheduled');
        assert.equal(state.orders[0].scheduled_time, '10:00');
        await h.service.applyBooking({ id: 'bk1', state: 'completed', dispatch_state: 'destination_done' });
        state = await h.store.state();
        assert.equal(state.orders[0].status, 'Completed');
        for (const id of ['demo-box-1', 'demo-box-2']) {
            const box = state.boxes.find(b => b.box_id === id);
            assert.equal(box.status, 'Empty_Inventory'); assert.equal(box.user_id, null);
        }
    });
    test('return: cancelling the pickup puts the return back to waiting, not cancelled', async () => {
        const h = harness(); await h.setup(); await h.store.setAddOn(false);
        seedReturn(h);
        h.setClock(new Date('2026-12-05T15:00:00Z')); // well before the window: free cancel
        const { started } = await h.book(['demo-box-1', 'demo-box-2'], 'Box Return');
        await h.service.finalize(started.trip.id);
        await h.service.cancelForOrder('ret-1', { by: 'customer' });
        const order = (await h.store.state()).orders[0];
        assert.equal(order.status, 'Waiting for Approval');
        assert.equal(order.scheduled_date, null);
        const again = await h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Box Return', boxIds: ['demo-box-1', 'demo-box-2'], address: h.address });
        assert.equal(again.boxCount, 2, 'can book a new pickup time');
        const first = (await h.store.state()).trips.find(t => t.id === started.trip.id);
        assert.equal(first.orderId, null, 'the cancelled trip lets go of the order');
        const rebook = await h.service.start({ userId: h.DEMO_CUSTOMER_ID, quoteToken: again.quoteToken, windowId: again.windows[0].id, ...h.urls });
        const second = await h.service.finalize(rebook.trip.id);
        assert.equal(second.status, 'booked'); assert.equal(second.orderId, 'ret-1');
    });
    test('return: staff are told once when a return pickup is not booked within 48 hours', async () => {
        const h = harness(); await h.setup(); await h.store.setAddOn(false);
        seedReturn(h);
        const raw = JSON.parse(fs.readFileSync(h.storeFile, 'utf8'));
        raw.orders[0].created_at = '2026-12-07T15:00:00Z';
        fs.writeFileSync(h.storeFile, JSON.stringify(raw));
        h.setClock(new Date('2026-12-08T15:00:00Z'));
        await h.service.reconcile();
        assert.equal(h.calls.staff.length, 0, 'not yet: 24 hours');
        h.setClock(new Date('2026-12-09T16:00:00Z'));
        await h.service.reconcile();
        await h.service.reconcile();
        assert.deepEqual(h.calls.staff, ['Box return pickup not booked']);
        assert.equal((await h.store.state()).orders[0].needs_review, true);
    });
    test('empty inventory boxes can be delivered (matches the dashboard)', async () => {
        const h = harness(); await h.setup();
        await h.store.setAddOn(false); // writes the seeded file
        const raw = JSON.parse(fs.readFileSync(h.storeFile, 'utf8'));
        raw.boxes.find(b => b.box_id === 'demo-box-3').status = 'Empty_Inventory';
        fs.writeFileSync(h.storeFile, JSON.stringify(raw));
        const q = await h.service.quote({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Customer Retrieval', boxIds: ['demo-box-3'], address: h.address });
        assert.equal(q.boxCount, 1);
    });
    test('free-cancel hours come from config; a bad value fails loudly instead of silently disabling refunds', () => {
        const { getLuggConfig } = load(lugg('config'));
        assert.equal(getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's' }).freeCancelHours, 24);
        assert.equal(getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's', LUGG_FREE_CANCEL_HOURS: '48' }).freeCancelHours, 48);
        assert.throws(() => getLuggConfig({ LUGG_CLIENT_ID: 'id', LUGG_CLIENT_SECRET: 's', LUGG_FREE_CANCEL_HOURS: 'abc' }), /Invalid Lugg setting/);
    });
    test('missed-appointment protection survives switching delivery off once the migration is applied', () => {
        const { isLuggSchemaReady } = load(lugg('config'));
        assert.equal(isLuggSchemaReady({}), false);
        assert.equal(isLuggSchemaReady({ LUGG_MIGRATION_APPLIED: 'true' }), true);
        assert.equal(isLuggSchemaReady({ FORTLOX_DELIVERY_ENABLED: 'true' }), true);
    });
});

describe('H1: one cancel rule for the pop-ups and the refund', () => {
    const { cancelPolicy } = load(lugg('cancelPolicy'));
    const trip = { status: 'booked', phase: 'scheduled', windowStart: '2026-12-08T15:00:00Z', priceCents: 8700, coveredByAddOn: false, paymentStatus: 'captured' };

    test('before the cutoff: full refund, with the amount and the exact cutoff time', () => {
        const p = cancelPolicy(trip, { now: new Date('2026-12-07T14:00:00Z') });
        assert.equal(p.refundable, true);
        assert.equal(p.refundCutoffAt, '2026-12-07T15:00:00.000Z');
        assert.equal(p.amountCents, 8700);
        assert.match(p.text, /full refund of \$87\.00/);
        assert.match(p.text, /Mon, Dec 7, 10:00 AM EST/);
        assert.doesNotMatch(p.text, /\$25/);
    });
    test('inside the cutoff (the booked-at-9-for-1pm case): the price is kept and the pop-up says so', () => {
        const sameDay = { ...trip, windowStart: '2026-12-07T18:00:00Z' }; // 1pm ET today
        const p = cancelPolicy(sameDay, { now: new Date('2026-12-07T14:30:00Z') }); // 9:30am ET
        assert.equal(p.refundable, false);
        assert.match(p.text, /\$87\.00 you paid will not be refunded/);
        assert.doesNotMatch(p.text, /no cancellation fee|\$25/);
    });
    test('add-on, unpaid, staff and crew-on-the-way cases', () => {
        assert.equal(cancelPolicy({ ...trip, coveredByAddOn: true }, { now: new Date('2026-12-08T14:00:00Z') }).amountCents, 0);
        assert.match(cancelPolicy({ ...trip, coveredByAddOn: true }, { now: new Date('2026-12-08T14:00:00Z') }).text, /no charge/);
        assert.equal(cancelPolicy(trip, { now: new Date('2026-12-08T14:00:00Z'), by: 'staff' }).refundable, true);
        const moving = cancelPolicy({ ...trip, phase: 'on_the_way' }, { now: new Date('2026-12-07T14:00:00Z') });
        assert.equal(moving.canCancelOnline, false);
        assert.match(moving.text, /already on the way/);
        const done = cancelPolicy({ ...trip, status: 'completed', phase: 'completed' }, { now: new Date('2026-12-07T14:00:00Z') });
        assert.equal(done.canCancelOnline, false);
        assert.match(done.text, /no longer scheduled/);
        assert.equal(cancelPolicy(trip, { freeCancelHours: 48, now: new Date('2026-12-07T14:00:00Z') }).refundable, false);
    });
    test('the service refunds exactly when the shown rule says it will', async () => {
        // Window w1 starts 2026-12-08T15:00Z; the cutoff is 2026-12-07T15:00Z.
        for (const at of ['2026-12-07T14:59:00Z', '2026-12-07T15:00:00Z', '2026-12-07T15:01:00Z', '2026-12-08T10:00:00Z']) {
            const h = harness(); await h.setup();
            const { started } = await h.book();
            const booked = await h.service.finalize(started.trip.id);
            h.setClock(new Date(at));
            const shown = cancelPolicy(await h.store.getTrip(booked.id), { now: new Date(at) });
            const result = await h.service.cancelForOrder(booked.orderId, { by: 'customer' });
            assert.equal(result.refunded, shown.refundable, `at ${at}`);
        }
    });
    test('trip API serves the rule; both pop-ups show it for Lugg orders instead of the legacy $25 text', () => {
        const runtime = fs.readFileSync(path.join(root, 'utils/lugg/runtime.ts'), 'utf8');
        assert.match(runtime, /cancelPolicy: policy/);
        for (const route of ['app/api/lugg/trips/route.ts', 'app/api/lugg/trips/[id]/route.ts']) {
            assert.match(fs.readFileSync(path.join(root, route), 'utf8'), /tripForCaller\(/, route);
        }
        const web = fs.readFileSync(path.join(root, 'app/(protected)/dashboard/CustomerDashboard.tsx'), 'utf8');
        assert.match(web, /luggCancelPolicy\?\.text/);
        assert.match(web, /transport_method === 'Fort Lox' && orderToCancel\?\.fulfillment_provider !== 'lugg'/, 'legacy fee text hidden for Lugg orders');
        const mobileFile = path.join(root, '..', 'fortlox_mobile', 'app/(customer)/requests.tsx');
        if (!fs.existsSync(mobileFile)) return; // mobile repo not checked out next to this one
        const mobile = fs.readFileSync(mobileFile, 'utf8');
        assert.match(mobile, /luggCancelPolicy\?\.text/);
        assert.match(mobile, /transport_method === 'Fort Lox' && orderToCancel\?\.fulfillment_provider !== 'lugg'/);
    });
});

describe('M1: Fort Lox cancel vs Lugg booking.cancelled webhook', () => {
    test('webhook arriving mid-cancel is treated as our own cancel: no partner notice, no staff flag', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        let midCancel = null;
        h.fakeLugg.onCancel = async id => {
            midCancel = await h.service.applyBooking({ id, state: 'cancelled', cancellation_type: 'customer' });
        };
        const result = await h.service.cancelForOrder(booked.orderId, { by: 'customer' });
        assert.equal(midCancel.reason, 'our cancel');
        assert.equal(result.trip.status, 'cancelled');
        assert.equal(result.refunded, true);
        assert.equal(result.trip.needsReview, false);
        assert.ok(!h.calls.notices.includes('cancelled_by_partner'));
        assert.deepEqual(h.calls.staff.filter(subject => !subject.startsWith('New ')), []);
        const order = (await h.store.state()).orders[0];
        assert.equal(order.status, 'Cancelled');
        assert.equal(order.needs_review, false);
        // The same webhook again later (Svix retry) changes nothing.
        await h.service.applyBooking({ id: 'bk1', state: 'cancelled' });
        assert.ok(!h.calls.notices.includes('cancelled_by_partner'));
        assert.deepEqual(h.calls.staff.filter(subject => !subject.startsWith('New ')), []);
    });
    test('concurrent cancels: one Lugg cancel, one refund; repeat after done is idempotent', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        const results = await Promise.allSettled([
            h.service.cancelForOrder(booked.orderId, { by: 'customer' }),
            h.service.cancelForOrder(booked.orderId, { by: 'customer' }),
        ]);
        assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
        assert.match(results.find(r => r.status === 'rejected').reason.message, /already being cancelled/);
        assert.equal(h.calls.cancels.length, 1);
        assert.equal(h.calls.refunds.length, 1);
        const again = await h.service.cancelForOrder(booked.orderId, { by: 'customer' });
        assert.equal(again.trip.status, 'cancelled');
        assert.equal(again.refunded, true);
        assert.equal(h.calls.cancels.length, 1, 'no second Lugg call');
        assert.equal(h.calls.refunds.length, 1, 'no second refund');
    });
    test('a cancel (staff or customer) tells the customer once, with the refund', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        await h.service.cancelForOrder(booked.orderId, { by: 'staff' });
        await h.service.cancelForOrder(booked.orderId, { by: 'staff' }); // repeat: no second message
        assert.equal(h.calls.notices.filter(n => n === 'cancelled').length, 1);
        const { noticeCopy } = load(lugg('notices'));
        const trip = await h.store.getTrip(booked.id);
        assert.match(noticeCopy('cancelled', trip).text, /is cancelled\. Your \$87\.00 is refunded to your card/);
        assert.match(noticeCopy('cancelled', { ...trip, paymentStatus: 'captured' }).text, /not refunded/);
        assert.match(noticeCopy('cancelled', { ...trip, coveredByAddOn: true }).text, /no charge/);
    });
    test('the on-the-way alert says "Lox Box" for deliveries and "collect" for pickups', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        const { noticeCopy } = load(lugg('notices'));
        const trip = await h.store.getTrip(booked.id);
        const one = { ...trip, direction: 'to_customer', boxIds: ['a'] };
        assert.equal(noticeCopy('on_the_way', one).pushTitle, 'Your Lox Box is on the way');
        assert.equal(noticeCopy('on_the_way', { ...one, boxIds: ['a', 'b'] }).subject, 'Your Lox Boxes are on the way');
        const pickup = noticeCopy('on_the_way', { ...trip, direction: 'to_storage', boxIds: ['a', 'b'] });
        assert.equal(pickup.pushTitle, 'Your Fort Lox crew is on the way');
        assert.match(pickup.pushBody, /collect your Lox Boxes/);
    });
    test('Lugg refusing the cancel puts the trip back to booked', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        h.fakeLugg.cancelFails = true;
        await assert.rejects(h.service.cancelForOrder(booked.orderId, { by: 'customer' }), /can no longer be cancelled online/);
        const trip = await h.store.getTrip(booked.id);
        assert.equal(trip.status, 'booked');
        assert.equal(trip.failureReason, null);
    });
    test('a real Lugg cancellation of a booked trip still alerts staff and the customer', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        await h.service.finalize(started.trip.id);
        await h.service.applyBooking({ id: 'bk1', state: 'cancelled', cancellation_type: 'driver' });
        assert.ok(h.calls.notices.includes('cancelled_by_partner'));
        assert.deepEqual(h.calls.staff.filter(subject => !subject.startsWith('New ')), ['Lugg cancelled a booking']);
    });
    test('a cancel stuck in "cancelling" is flagged by the reconcile job', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        const booked = await h.service.finalize(started.trip.id);
        await h.store.updateTrip(booked.id, { status: 'cancelling', failureReason: 'Cancelled by Fort Lox' });
        h.setClock(new Date('2026-12-07T15:30:00Z'));
        const r = await h.service.reconcile();
        assert.equal(r.flagged, 1);
        assert.ok(h.calls.staff.includes('Lugg cancel did not finish'));
    });
});

// ------------------------------------------------------------------ design A: map, live crew, rating
describe('design A: map points, live crew location, rating', () => {
    const HOME = [-80.0993, 26.2504], WAREHOUSE = [-80.1327, 26.2131];
    const quoteWithPoints = (h) => {
        h.fakeLugg.batchQuote = async (stops) => {
            h.lastStops = stops;
            const customerFirst = !stops[0].location.startsWith('1331');
            return { data: [{ id: 'q-lite', product: 'lite', travel_duration: 780, origin: { coordinates: customerFirst ? HOME : WAREHOUSE }, destination: { coordinates: customerFirst ? WAREHOUSE : HOME }, fare_estimate: [{ total: 5486 }, { total: 7196 }] }], recommended: 'q-lite' };
        };
    };

    test('crew location: every shape Lugg may use, and junk is ignored', () => {
        const { crewLocationFrom, pointFromLngLat } = load(lugg('bookingState'));
        assert.deepEqual(pointFromLngLat([-80.1, 26.2]), { lat: 26.2, lng: -80.1 });
        assert.equal(pointFromLngLat([0, 0]), null);
        assert.equal(pointFromLngLat([200, 26]), null);
        assert.equal(pointFromLngLat('x'), null);
        assert.deepEqual(crewLocationFrom({ location: [-80.1, 26.2], heading: 90, location_recorded_at: 't' }), { lat: 26.2, lng: -80.1, heading: 90, recordedAt: 't' });
        assert.deepEqual(crewLocationFrom({ location: { latitude: 26.2, longitude: -80.1 } }), { lat: 26.2, lng: -80.1, heading: null, recordedAt: null });
        assert.deepEqual(crewLocationFrom({ location: { coordinates: [-80.1, 26.2] } }).lat, 26.2);
        assert.equal(crewLocationFrom({ location: null }), null);
        assert.equal(crewLocationFrom(null), null);
    });

    test('newer crew location wins; an older or missing fix does not wipe a fresher one', () => {
        const { newerCrewLocation } = load(lugg('service'));
        const a = { lat: 1, lng: 1, heading: null, recordedAt: '2026-12-08T15:00:10Z' };
        const older = { lat: 2, lng: 2, heading: null, recordedAt: '2026-12-08T15:00:00Z' };
        const newer = { lat: 3, lng: 3, heading: null, recordedAt: '2026-12-08T15:00:20Z' };
        assert.equal(newerCrewLocation(a, older, true), a);
        assert.equal(newerCrewLocation(a, newer, true), newer);
        assert.equal(newerCrewLocation(a, null, true), a);
        assert.equal(newerCrewLocation(a, null, false), null); // new phase without a fix: stop showing the old one
    });

    test('locate: checks the address with Lugg and returns map points and drive time, storing nothing', async () => {
        const h = harness(); await h.setup(); quoteWithPoints(h);
        const pickup = await h.service.locate({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', address: h.address });
        assert.deepEqual(pickup.customerPoint, { lat: HOME[1], lng: HOME[0] });
        assert.deepEqual(pickup.warehousePoint, { lat: WAREHOUSE[1], lng: WAREHOUSE[0] });
        assert.equal(pickup.driveMinutes, 13);
        const delivery = await h.service.locate({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Customer Retrieval', address: h.address });
        assert.deepEqual(delivery.customerPoint, pickup.customerPoint); // customer is the destination on a delivery
        assert.equal((await h.store.state()).trips.length, 0);
        await assert.rejects(h.service.locate({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', address: { street: 'x' } }), /full address/);
        h.fakeLugg.batchQuote = async () => { throw new h.LuggApiError('nope', 422, 'invalid_request_error', 'outside_service_area'); };
        await assert.rejects(h.service.locate({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', address: h.address }), /outside our delivery area/);
        h.fakeLugg.batchQuote = async () => ({ data: [{ id: 'q', product: 'lite', fare_estimate: [{ total: 1 }] }], recommended: 'q' });
        await assert.rejects(h.service.locate({ userId: h.DEMO_CUSTOMER_ID, orderType: 'Fort Lox Retrieval', address: h.address }), /could not find that address/);
    });

    test('quote carries the map points in the signed token onto the trip', async () => {
        const h = harness(); await h.setup(); quoteWithPoints(h);
        const { q, started } = await h.book();
        assert.equal(q.driveMinutes, 13);
        assert.equal(q.freeCancelHours, 24);
        assert.match(q.windows[0].cancelNote, /Free cancellation until Mon, Dec 7, 10:00 AM EST/); // w1 starts exactly 24h after the test clock
        assert.deepEqual(started.trip.customerPoint, { lat: HOME[1], lng: HOME[0] });
        assert.equal(started.trip.driveMinutes, 13);
    });

    test('live crew position is stored from webhooks and shown only while on the way or arrived', async () => {
        const { publicTrip } = load(lugg('store'));
        const h = harness(); await h.setup();
        const { started } = await h.book();
        await h.service.finalize(started.trip.id);
        await h.service.applyBooking({ id: 'bk1', state: 'dispatched', dispatch_state: 'origin_pending', crew: { members: [{ first_name: 'Marcus' }], location: [-80.12, 26.22], location_recorded_at: '2026-12-08T15:00:00Z' } });
        let trip = await h.store.getTrip(started.trip.id);
        assert.equal(trip.phase, 'crew_assigned');
        assert.equal(publicTrip(trip).crewLocation, null); // not yet heading to the customer
        // crew_location_changed snapshots arrive while driving (same progress level each time)
        for (const [lng, at] of [[-80.11, '2026-12-08T15:01:00Z'], [-80.10, '2026-12-08T15:01:10Z']]) {
            const r = await h.service.applyBooking({ id: 'bk1', state: 'dispatched', dispatch_state: 'origin_driving', crew: { members: [{ first_name: 'Marcus' }], heading: 45, location: [lng, 26.24], location_recorded_at: at, eta: '2026-12-08T15:10:00Z' } });
            assert.equal(r.applied, true);
        }
        trip = await h.store.getTrip(started.trip.id);
        assert.deepEqual(publicTrip(trip).crewLocation, { lat: 26.24, lng: -80.10, heading: 45, recordedAt: '2026-12-08T15:01:10Z' });
        // An out-of-order older fix does not move the truck backwards.
        await h.service.applyBooking({ id: 'bk1', state: 'dispatched', dispatch_state: 'origin_driving', crew: { members: [{ first_name: 'Marcus' }], location: [-80.13, 26.24], location_recorded_at: '2026-12-08T15:00:30Z' } });
        assert.equal((await h.store.getTrip(started.trip.id)).crewLocation.lng, -80.10);
        assert.equal(h.calls.notices.filter(n => n === 'on_the_way').length, 1); // location pings don't re-send notices
        // Completed: location hidden, proof photos only through our own URL.
        await h.service.applyBooking({ id: 'bk1', state: 'completed', dispatch_state: 'destination_done', dispatch: { events: [{ state: 'destination_done', route_position: 1, triggered_at: 'x', photo_urls: ['https://api-sandbox.lugg.com/sandbox/p.jpg'] }] } });
        const done = publicTrip(await h.store.getTrip(started.trip.id));
        assert.equal(done.crewLocation, null);
        assert.deepEqual(done.proofPhotos, [`/api/lugg/trips/${started.trip.id}/photo?n=0`]);
        assert.ok(!JSON.stringify(done).includes('lugg.com'));
        assert.equal(done.proofPhotoUrls, undefined);
    });

    test('rating: once, only by the owner, only after completion; tags filtered; low ratings alert staff', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        await h.service.finalize(started.trip.id);
        const id = started.trip.id;
        await assert.rejects(h.service.rate(id, h.DEMO_CUSTOMER_ID, { stars: 5 }), /once the trip is done/);
        await h.service.applyBooking({ id: 'bk1', state: 'completed', dispatch_state: 'destination_done' });
        await assert.rejects(h.service.rate(id, 'someone-else', { stars: 5 }), /not found/);
        await assert.rejects(h.service.rate(id, h.DEMO_CUSTOMER_ID, { stars: 6 }), /1 to 5/);
        await assert.rejects(h.service.rate(id, h.DEMO_CUSTOMER_ID, { stars: 2.5 }), /1 to 5/);
        const rated = await h.service.rate(id, h.DEMO_CUSTOMER_ID, { stars: 2, tags: ['On time', 'hacker', 'On time', 7] });
        assert.equal(rated.rating, 2);
        assert.deepEqual(rated.ratingTags, ['On time']);
        assert.ok(h.calls.staff.includes('Low crew rating'));
        await assert.rejects(h.service.rate(id, h.DEMO_CUSTOMER_ID, { stars: 5 }), /already rated/);
    });

    test('rating: two taps at once save one rating and alert staff once', async () => {
        const h = harness(); await h.setup();
        const { started } = await h.book();
        await h.service.finalize(started.trip.id);
        await h.service.applyBooking({ id: 'bk1', state: 'completed', dispatch_state: 'destination_done' });
        const results = await Promise.allSettled([
            h.service.rate(started.trip.id, h.DEMO_CUSTOMER_ID, { stars: 1 }),
            h.service.rate(started.trip.id, h.DEMO_CUSTOMER_ID, { stars: 1 }),
        ]);
        assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
        assert.match(String(results.find(r => r.status === 'rejected').reason.message), /already rated/);
        assert.equal(h.calls.staff.filter(s => s === 'Low crew rating').length, 1);
        assert.equal(await h.store.rateTrip(started.trip.id, { rating: 5, ratingTags: [], ratedAt: 'x' }), null);
    });

    test('app checkout return: the design A flow returns to /lugg-trip, older flows keep their screen', () => {
        const { mobileCheckoutReturnUrl } = load(path.join(root, 'utils/mobileCheckoutReturnUrl.ts'));
        assert.match(mobileCheckoutReturnUrl('fortloxmobile:///lugg-trip', 'lugg-trip', 'success'), /screen=lugg-trip&result=success/);
        assert.match(mobileCheckoutReturnUrl('fortloxmobile:///(customer)/requests', 'requests', 'cancelled'), /screen=requests&result=cancelled/);
        assert.equal(mobileCheckoutReturnUrl(undefined, 'lugg-trip', 'success'), null);
        const page = fs.readFileSync(path.join(root, 'app/mobile-checkout-return/page.tsx'), 'utf8');
        assert.ok(page.includes('fortloxmobile:///lugg-trip?checkout='));
        const route = fs.readFileSync(path.join(root, 'app/api/lugg/trips/route.ts'), 'utf8');
        assert.ok(route.includes("'lugg-trip' : 'requests'"));
    });

    test('boxes list: eligibility per direction and boxes already in a request are marked busy', async () => {
        const h = harness(); await h.setup();
        await h.book(['demo-box-1']);
        const boxes = await h.service.boxesFor(h.DEMO_CUSTOMER_ID);
        const byId = Object.fromEntries(boxes.map(b => [b.id, b]));
        assert.equal(byId['demo-box-1'].busy, true); // in an open checkout
        assert.equal(byId['demo-box-2'].busy, false);
        assert.equal(byId['demo-box-2'].canPickUp, true);
        assert.equal(byId['demo-box-3'].canDeliver, true);
        assert.equal(byId['demo-box-3'].canPickUp, false);
        assert.equal(byId['demo-box-1'].label, 'Winter clothes');
    });

    test('review screen cancel line uses the same cutoff as the cancel rule', () => {
        const { bookingCancelNote } = load(lugg('cancelPolicy'));
        const windowStart = '2026-12-09T15:00:00Z'; // Wed 10:00 AM EST
        assert.match(bookingCancelNote({ windowStart, priceCents: 8400, coveredByAddOn: false }, { now: new Date('2026-12-07T15:00:00Z') }), /Free cancellation until Tue, Dec 8, 10:00 AM EST/);
        assert.match(bookingCancelNote({ windowStart, priceCents: 8400, coveredByAddOn: false }, { now: new Date('2026-12-08T16:00:00Z') }), /less than 24 hours away/);
        assert.match(bookingCancelNote({ windowStart, priceCents: 0, coveredByAddOn: true }, { now: new Date('2026-12-08T16:00:00Z') }), /any time before your crew is on the way/);
    });
});

// ------------------------------------------------------------------ map math (tile map without a library)
describe('map math', () => {
    const m = load(lugg('mapMath'));
    test('project and unproject round-trip', () => {
        const p = { lat: 26.2504, lng: -80.0993 };
        const back = m.unproject(m.project(p));
        assert.ok(Math.abs(back.lat - p.lat) < 1e-9 && Math.abs(back.lng - p.lng) < 1e-9);
    });
    test('fitView keeps both points inside the area the sheet leaves free', () => {
        const a = { lat: 26.2504, lng: -80.0993 }, b = { lat: 26.2131, lng: -80.1327 };
        const insets = { top: 110, right: 0, bottom: 500, left: 0 };
        const view = m.fitView([a, b], 390, 844, insets);
        for (const p of [a, b]) {
            const s = m.toScreen(p, view, 390, 844);
            assert.ok(s.x >= 0 && s.x <= 390, `x ${s.x}`);
            assert.ok(s.y >= insets.top && s.y <= 844 - insets.bottom, `y ${s.y}`);
        }
        assert.equal(m.fitView([a], 390, 844, insets, { singleZoom: 15 }).zoom, 15);
        assert.equal(m.fitView([], 390, 844, insets), null);
    });
    test('tiles cover the viewport and wrap around the date line', () => {
        const tiles = m.visibleTiles({ center: { lat: 26.2, lng: -80.1 }, zoom: 13.4 }, 390, 844);
        assert.ok(tiles.length > 0 && tiles.every(t => t.z === 14 && t.size <= 256 && t.size >= 128));
        const minLeft = Math.min(...tiles.map(t => t.left)), maxRight = Math.max(...tiles.map(t => t.left + t.size));
        assert.ok(minLeft <= 0 && maxRight >= 390);
        assert.ok(m.visibleTiles({ center: { lat: 0, lng: 179.99 }, zoom: 3 }, 800, 400).every(t => t.x >= 0 && t.x < 8));
        assert.equal(m.tileUrl('https://{s}.t/{z}/{x}/{y}{r}.png', { z: 1, x: 2, y: 3 }, true), 'https://b.t/1/2/3@2x.png');
    });
    test('bearing: north is 0, east is 90', () => {
        assert.ok(Math.abs(m.bearing({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })) < 1e-6);
        assert.ok(Math.abs(m.bearing({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 90) < 1e-6);
    });
});

describe('customer notice wording (Hera QC F1, F3)', () => {
    const { noticeCopy } = load(lugg('notices'));
    const { formatWindowLabel } = load(lugg('schedule'));
    const trip = (direction, n) => ({ direction, boxIds: Array.from({ length: n }, (_, i) => 'b' + i), windowStart: '2026-12-08T20:00:00Z', windowEnd: '2026-12-08T21:00:00Z', crewName: null, crewEta: null, coveredByAddOn: false, priceCents: 4900 });
    const all = copy => Object.values(copy).join(' | ');
    test('time window uses "to", no en or em dash', () => {
        assert.equal(formatWindowLabel('2026-12-08T20:00:00Z', '2026-12-08T21:00:00Z', 'America/New_York'), 'Tue, Dec 8, 3 PM to 4 PM');
        for (const kind of ['booked', 'crew_assigned', 'on_the_way', 'completed', 'cancelled_by_partner', 'booking_failed'])
            for (const dir of ['to_storage', 'from_storage'])
                assert.doesNotMatch(all(noticeCopy(kind, trip(dir, 2))), /[\u2013\u2014]/, kind + ' ' + dir);
    });
    test('one box reads was/is, several boxes read were/are', () => {
        const pick1 = all(noticeCopy('completed', trip('to_storage', 1)));
        const drop1 = all(noticeCopy('completed', trip('from_storage', 1)));
        assert.match(pick1, /your 1 box was picked up/); assert.match(pick1, /Your 1 box is headed into storage/);
        assert.match(pick1, /is on its way into storage\. You can see it in/); assert.match(pick1, /Your box is safely/);
        assert.match(drop1, /Your 1 box was delivered/); assert.match(drop1, /Your Fort Lox box was delivered/);
        assert.doesNotMatch(pick1 + drop1, /1 box (were|are)\b/);
        const pick3 = all(noticeCopy('completed', trip('to_storage', 3)));
        assert.match(pick3, /your 3 boxes were picked up/); assert.match(pick3, /Your 3 boxes are headed/);
        assert.match(all(noticeCopy('completed', trip('from_storage', 3))), /Your 3 boxes were delivered/);
    });
});

// ------------------------------------------------------------------ one stage rule for customer and staff
describe('trip stages shared by the customer screens and the staff board', () => {
    const { TRIP_STEPS, tripStage, stageLabel, stageTone } = load(path.join(root, 'components/lugg/designA/stage.ts'));
    const t = (status, phase = null, direction = 'to_storage') => ({ status, phase, direction });
    test('the four steps and where each trip state lands', () => {
        assert.deepEqual([...TRIP_STEPS], ['Booked', 'On the way', 'Arrived', 'Done']);
        assert.equal(tripStage(t('booked', 'scheduled')).idx, 0);
        assert.equal(tripStage(t('booked', 'on_the_way')).idx, 1);
        assert.equal(tripStage(t('booked', 'arrived')).idx, 2);
        assert.equal(tripStage(t('completed', 'completed')).idx, 3);
        assert.equal(tripStage(t('cancelled')).idx, -1);
    });
    test('staff badges use the customer words', () => {
        assert.equal(stageLabel(t('booked', 'crew_assigned')), 'Booked');
        assert.equal(stageLabel(t('booked', 'on_the_way')), 'On the way');
        assert.equal(stageLabel(t('booked', 'arrived')), 'Arrived');
        assert.equal(stageLabel(t('completed', 'completed')), 'Done');
        assert.equal(stageLabel(t('pending_payment')), 'Waiting for payment');
        assert.equal(stageLabel(t('failed')), 'Not booked');
        assert.equal(stageLabel(t('booked', 'in_progress', 'to_customer')), 'Collecting boxes at storage');
        assert.equal(stageTone(t('booked', 'on_the_way')), 'live');
        assert.equal(stageTone(t('completed', 'completed')), 'done');
    });
});

describe('warehouse timing (from the Lugg window, anchored to the customer stop)', () => {
    const { warehouseTiming, warehouseTimingText, DEFAULT_DRIVE_MINUTES } = load(lugg('warehouseTiming'));
    const trip = { windowStart: '2026-12-14T14:00:00Z', windowEnd: '2026-12-14T15:00:00Z', driveMinutes: 20 };
    test('delivery: boxes ready before the window, by drive + load + safety', () => {
        assert.deepEqual(warehouseTiming({ ...trip, direction: 'to_customer' }), { kind: 'ready_by', at: '2026-12-14T13:10:00.000Z' });
        assert.equal(warehouseTimingText({ ...trip, direction: 'to_customer' }), 'Have the boxes ready at storage by 8:10 AM');
    });
    test('pickup: crew at storage after loading and driving', () => {
        assert.deepEqual(warehouseTiming({ ...trip, direction: 'to_storage' }), { kind: 'arrives', from: '2026-12-14T14:35:00.000Z', to: '2026-12-14T15:35:00.000Z' });
        assert.equal(warehouseTimingText({ ...trip, direction: 'to_storage' }), 'Crew expected at storage about 9:35 to 10:35 AM');
    });
    test('no drive time from Lugg: a safe default', () => {
        assert.equal(DEFAULT_DRIVE_MINUTES, 30);
        assert.deepEqual(warehouseTiming({ ...trip, driveMinutes: null, direction: 'to_customer' }), { kind: 'ready_by', at: '2026-12-14T12:60:00.000Z'.replace('12:60', '13:00') });
    });
});
