#!/usr/bin/env node
// List or register Lugg webhook endpoints for the account in .env.local (sandbox by default).
//
//   node scripts/lugg-webhooks.mjs list
//   node scripts/lugg-webhooks.mjs create https://fortloxstorage.com/api/lugg/webhook
//
// Registering against production requires LUGG_API_URL=https://api.lugg.com AND --production.
// Lugg returns the signing secret ONCE in the create response: put it in LUGG_WEBHOOK_SECRET
// (Vercel env for production). It can be rotated later in Lugg's Svix portal (GET /webhooks/portal).

import { readFileSync } from 'node:fs'

const EVENTS = ['booking.created', 'booking.dispatched', 'booking.dispatch_state_changed', 'booking.crew_location_changed', 'booking.completed', 'booking.cancelled']
const [command, endpoint] = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const production = process.argv.includes('--production')

const env = { ...Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/)
    .filter(line => /^[A-Z_]+=/.test(line)).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])), ...process.env }
const apiUrl = env.LUGG_API_URL || 'https://api-sandbox.lugg.com'
const isSandbox = new URL(apiUrl).hostname === 'api-sandbox.lugg.com'
if (!isSandbox && !production) throw new Error('LUGG_API_URL is production. Re-run with --production if you really mean it.')

const headers = { Accept: 'application/vnd.lugg+json; version=2', 'Content-Type': 'application/json' }
const { access_token } = await fetch(`${apiUrl}/oauth/token`, {
    method: 'POST', headers,
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: env.LUGG_CLIENT_ID, client_secret: env.LUGG_CLIENT_SECRET, scope: 'public org' }),
}).then(r => r.json())
const auth = { ...headers, Authorization: `Bearer ${access_token}` }

if (command === 'list') {
    console.log(JSON.stringify(await fetch(`${apiUrl}/webhooks`, { headers: auth }).then(r => r.json()), null, 2))
} else if (command === 'create' && endpoint) {
    if (!endpoint.startsWith('https://')) throw new Error('Webhook URL must be https://')
    const created = await fetch(`${apiUrl}/webhooks`, {
        method: 'POST', headers: auth, body: JSON.stringify({ url: endpoint, events: EVENTS, description: 'Fort Lox Storage booking updates' }),
    }).then(r => r.json())
    console.log(JSON.stringify({ ...created, secret: created.secret ? '(shown below once)' : null }, null, 2))
    if (created.secret) console.log(`\nLUGG_WEBHOOK_SECRET=${created.secret}\n`)
} else {
    console.error('Usage: node scripts/lugg-webhooks.mjs list | create <https-url> [--production]')
    process.exit(1)
}
