import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mobile = path.resolve(web, '../fortlox_mobile');
function load(file) {
    const compiled = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    new Function('module', 'exports', code)(compiled, compiled.exports);
    return compiled.exports;
}

for (const [platform, root, helper, clock, checkName] of [
    ['web', web, 'utils/pickupTimes.ts', 'utils/time.ts', 'isTimeSlotPast'],
    ['mobile', mobile, 'lib/pickupTimes.ts', 'lib/easternTime.ts', 'isTimeWindowPast'],
]) {
    if (!fs.existsSync(path.join(root, helper))) continue;
    const { PICKUP_TIME_SLOTS, formatPickupTime } = load(path.join(root, helper));
    const checkPast = load(path.join(root, clock))[checkName];

    test(`${platform}: offers every half hour from 9 AM through 4:30 PM`, () => {
        assert.equal(PICKUP_TIME_SLOTS.length, 16);
        assert.equal(PICKUP_TIME_SLOTS[0], '09:00');
        assert.equal(PICKUP_TIME_SLOTS.at(-1), '16:30');
        assert.equal(new Set(PICKUP_TIME_SLOTS).size, 16);
        assert(PICKUP_TIME_SLOTS.includes('09:30'));
        assert(PICKUP_TIME_SLOTS.includes('12:00'));
        assert(!PICKUP_TIME_SLOTS.includes('08:00'));
        assert(!PICKUP_TIME_SLOTS.includes('17:00'));
        for (let i = 1; i < PICKUP_TIME_SLOTS.length; i++) {
            const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
            assert.equal(minutes(PICKUP_TIME_SLOTS[i]) - minutes(PICKUP_TIME_SLOTS[i - 1]), 30);
        }
    });

    test(`${platform}: displays exact appointment times, including the old window start times`, () => {
        assert.equal(formatPickupTime('09:30'), '9:30 AM');
        assert.equal(formatPickupTime('11:00:00'), '11:00 AM');
        assert.equal(formatPickupTime('12:00:00'), '12:00 PM');
        assert.equal(formatPickupTime('14:00'), '2:00 PM');
        assert.equal(formatPickupTime('16:30'), '4:30 PM');
        assert.equal(formatPickupTime(''), '');
    });

    test(`${platform}: a future half hour remains available after the hour starts`, () => {
        const now = new Date('2026-10-23T13:05:00Z'); // 9:05 AM Eastern
        assert.equal(checkPast('2026-10-23', '09:00', now), true);
        assert.equal(checkPast('2026-10-23', '09:30', now), false);
        assert.equal(checkPast('2026-10-23', '09:30:00', now), false);
        assert.equal(checkPast('2026-10-23', '09:30', new Date('2026-10-23T13:30:00Z')), true);
        assert.equal(checkPast('2026-10-23', '16:30', new Date('2026-10-23T20:29:59Z')), false);
        assert.equal(checkPast('2026-10-23', '16:30', new Date('2026-10-23T20:30:00Z')), true);
    });

    test(`${platform}: at 2:15 PM today's 2 PM appointment is closed and 2:30 PM is next`, () => {
        const now = new Date('2026-10-23T18:15:00Z'); // 2:15 PM Eastern
        assert.equal(checkPast('2026-10-23', '14:00', now), true);
        assert.equal(checkPast('2026-10-23', '14:30', now), false);
        assert.deepEqual(PICKUP_TIME_SLOTS.filter(time => !checkPast('2026-10-23', time, now)),
            ['14:30', '15:00', '15:30', '16:00', '16:30']);
        assert.equal(PICKUP_TIME_SLOTS.filter(time => !checkPast('2026-10-24', time, now)).length, 16);
    });

    test(`${platform}: uses the facility date across UTC midnight and daylight saving time`, () => {
        assert.equal(checkPast('2026-10-24', '09:00', new Date('2026-10-24T01:00:00Z')), false);
        assert.equal(checkPast('2026-10-22', '16:30', new Date('2026-10-23T13:05:00Z')), true);
        assert.equal(checkPast('2026-12-01', '09:30', new Date('2026-12-01T14:05:00Z')), false);
        assert.equal(checkPast('2026-12-01', '09:00', new Date('2026-12-01T14:05:00Z')), true);
        assert.equal(checkPast('', '09:30', new Date()), false);
        assert.equal(checkPast('2026-10-23', '', new Date()), false);
    });
}

test('web and mobile offer identical appointment times', { skip: !fs.existsSync(path.join(mobile, 'lib/pickupTimes.ts')) }, () => {
    assert.deepEqual(load(path.join(web, 'utils/pickupTimes.ts')).PICKUP_TIME_SLOTS,
        load(path.join(mobile, 'lib/pickupTimes.ts')).PICKUP_TIME_SLOTS);
});
