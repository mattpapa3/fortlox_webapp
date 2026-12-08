import { createHmac, timingSafeEqual } from 'node:crypto'

// Lugg delivers webhooks through Svix. Svix's documented scheme: HMAC-SHA256 over
// `${svix-id}.${svix-timestamp}.${raw body}` keyed with the base64 part of the
// `whsec_...` secret; `svix-signature` holds space-separated `v1,<base64>` entries.
// Implemented here (instead of adding the svix package) to avoid a new dependency.

const TOLERANCE_SECONDS = 5 * 60

export class WebhookSignatureError extends Error {}

function secretBytes(secret: string) {
    const raw = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret
    const bytes = Buffer.from(raw, 'base64')
    if (!raw || bytes.length < 16) throw new WebhookSignatureError('Webhook secret is not configured correctly')
    return bytes
}

export function signSvixPayload(secret: string, id: string, timestamp: number, body: string) {
    return createHmac('sha256', secretBytes(secret)).update(`${id}.${timestamp}.${body}`).digest('base64')
}

export function verifySvixSignature(
    secret: string,
    headers: { get(name: string): string | null },
    body: string,
    nowSeconds = Math.floor(Date.now() / 1000),
) {
    if (!secret) throw new WebhookSignatureError('Webhook secret is not configured')
    const id = headers.get('svix-id')
    const timestamp = headers.get('svix-timestamp')
    const signatureHeader = headers.get('svix-signature')
    if (!id || !timestamp || !signatureHeader) throw new WebhookSignatureError('Missing webhook signature headers')
    if (!/^\d{1,12}$/.test(timestamp)) throw new WebhookSignatureError('Invalid webhook timestamp')
    if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) throw new WebhookSignatureError('Webhook timestamp is too old or too new')

    const expected = Buffer.from(signSvixPayload(secret, id, Number(timestamp), body))
    const matched = signatureHeader.split(' ').some(entry => {
        const [version, signature] = entry.split(',')
        if (version !== 'v1' || !signature) return false
        const given = Buffer.from(signature)
        return given.length === expected.length && timingSafeEqual(given, expected)
    })
    if (!matched) throw new WebhookSignatureError('Webhook signature does not match')
    return { id, timestamp: Number(timestamp) }
}
