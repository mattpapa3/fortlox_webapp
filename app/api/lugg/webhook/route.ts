import { NextResponse } from 'next/server'
import { getLuggRuntime, luggAvailable, notAvailable } from '@/utils/lugg/runtime'
import { verifySvixSignature, WebhookSignatureError } from '@/utils/lugg/webhookSignature'
import { describeError } from '@/utils/lugg/service'
import type { LuggWebhookEvent } from '@/utils/lugg/types'

export const dynamic = 'force-dynamic'

const HANDLED = new Set([
    'booking.created', 'booking.dispatched', 'booking.dispatch_state_changed',
    'booking.crew_location_changed', 'booking.completed', 'booking.cancelled',
])

// Lugg -> Fort Lox booking updates. Register with scripts/lugg-webhooks.mjs (prints the signing secret once).
export async function POST(request: Request) {
    if (!luggAvailable()) return notAvailable()
    const runtime = getLuggRuntime()
    const raw = await request.text()
    let eventId: string
    try {
        eventId = verifySvixSignature(runtime.config.webhookSecret, request.headers, raw).id
    } catch (error) {
        const message = error instanceof WebhookSignatureError ? error.message : 'Invalid signature'
        console.error('[lugg] webhook rejected', { message })
        return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
    }

    let event: LuggWebhookEvent
    try { event = JSON.parse(raw) } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
    if (!HANDLED.has(event.type) || !event.data?.object?.id) return NextResponse.json({ received: true, ignored: true })

    // Svix retries with the same svix-id. Claim it; on failure release it so a retry can succeed.
    if (!await runtime.store.claimWebhookEvent(eventId)) return NextResponse.json({ received: true, duplicate: true })
    try {
        const result = await runtime.service.applyBooking(event.data.object)
        return NextResponse.json({ received: true, ...result })
    } catch (error) {
        console.error('[lugg] webhook handling failed', { eventId, type: event.type, error: describeError(error) })
        await runtime.store.releaseWebhookEvent(eventId)
        return NextResponse.json({ error: 'Handler failed' }, { status: 500 })
    }
}
