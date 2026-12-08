#!/usr/bin/env node
// Local testing without a tunnel: fetch a real SANDBOX booking from Lugg, wrap it in a
// webhook event, sign it the way Svix does with LUGG_WEBHOOK_SECRET, and POST it to the
// local /api/lugg/webhook route.
//
//   node scripts/lugg-replay-webhook.mjs <lugg-booking-id> [event-type] [--url http://localhost:3001] [--tamper]
//
// --tamper changes the body after signing, to show the route rejects forged events.

import { createHmac, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const flag = name => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, name.startsWith('--url') ? 2 : 1)[1] ?? true : null }
const url = (flag('--url') || 'http://localhost:3001') + '/api/lugg/webhook'
const tamper = flag('--tamper') !== null
const [bookingId, typeArg] = args
if (!bookingId) {
    console.error('Usage: node scripts/lugg-replay-webhook.mjs <lugg-booking-id> [event-type] [--url http://localhost:3001] [--tamper]')
    process.exit(1)
}

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/)
    .filter(line => /^[A-Z_]+=/.test(line)).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]))
const apiUrl = env.LUGG_API_URL || 'https://api-sandbox.lugg.com'
if (new URL(apiUrl).hostname !== 'api-sandbox.lugg.com') throw new Error('Refusing to run against a non-sandbox Lugg API.')
if (!env.LUGG_WEBHOOK_SECRET) throw new Error('Set LUGG_WEBHOOK_SECRET in .env.local (any whsec_<base64> value for local testing).')

const accept = { Accept: 'application/vnd.lugg+json; version=2', 'Content-Type': 'application/json' }
const token = await fetch(`${apiUrl}/oauth/token`, {
    method: 'POST', headers: accept,
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: env.LUGG_CLIENT_ID, client_secret: env.LUGG_CLIENT_SECRET, scope: 'public org' }),
}).then(r => r.json())
const booking = await fetch(`${apiUrl}/bookings/${encodeURIComponent(bookingId)}`, { headers: { ...accept, Authorization: `Bearer ${token.access_token}` } }).then(r => r.json())
if (!booking.id) throw new Error(`Lugg did not return the booking: ${JSON.stringify(booking)}`)

const type = typeArg || ({ created: 'booking.created', dispatched: 'booking.dispatch_state_changed', completed: 'booking.completed', cancelled: 'booking.cancelled' })[booking.state]
const event = { id: randomUUID().replace(/-/g, '').slice(0, 16), type, triggered_at: new Date().toISOString(), data: { object: booking } }
const body = JSON.stringify(event)
const svixId = `msg_${randomUUID()}`
const timestamp = Math.floor(Date.now() / 1000)
const secret = Buffer.from(env.LUGG_WEBHOOK_SECRET.replace(/^whsec_/, ''), 'base64')
const signature = createHmac('sha256', secret).update(`${svixId}.${timestamp}.${body}`).digest('base64')

const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'svix-id': svixId, 'svix-timestamp': String(timestamp), 'svix-signature': `v1,${signature}` },
    body: tamper ? body.replace('"state":', '"state" :') : body,
})
console.log(`${type} for booking ${booking.hid ?? booking.id} (state ${booking.state}, ${booking.dispatch_state}) -> HTTP ${response.status}`, await response.text())
