import { NextResponse, type NextRequest } from 'next/server'
import type { LuggTrip } from '@/utils/lugg/store'
import { TripError } from '@/utils/lugg/service'
import { authenticateCaller, errorResponse, getLuggRuntime, luggAvailable, notAvailable, tripForCaller, type Caller } from '@/utils/lugg/runtime'

export const dynamic = 'force-dynamic'

// Customer screens poll every few seconds; only ask Lugg directly when our copy is older than this.
// trip.updatedAt is the shared signal (webhooks and syncs both refresh it), so the limit holds across
// server instances. The in-memory map only covers stale snapshots that do not write.
const SYNC_MIN_INTERVAL_MS = 10000
const lastSync = new Map<string, number>()

function syncDue(trip: LuggTrip, nowMs: number) {
    const updated = Date.parse(trip.updatedAt)
    if (Number.isFinite(updated) && nowMs - updated < SYNC_MIN_INTERVAL_MS) return false
    if (nowMs - (lastSync.get(trip.id) ?? 0) < SYNC_MIN_INTERVAL_MS) return false
    if (lastSync.size > 500) lastSync.clear()
    lastSync.set(trip.id, nowMs)
    return true
}

function view(trip: LuggTrip, caller: Caller) {
    return tripForCaller(trip, caller)
}

async function load(request: Request, id: string, adminOnly = false) {
    const runtime = getLuggRuntime()
    const { caller, error } = await authenticateCaller(request, runtime, adminOnly)
    if (error) return { error }
    const trip = await runtime.store.getTrip(id)
    // Same answer for "missing" and "not yours" so trip ids cannot be probed.
    if (!trip || (trip.userId !== caller!.userId && !caller!.isAdmin)) return { error: NextResponse.json({ error: 'Trip not found.' }, { status: 404 }) }
    return { runtime, caller: caller!, trip }
}

// GET ?sync=1 also asks Lugg for the latest booking state (used while webhooks cannot reach us).
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    if (!luggAvailable()) return notAvailable()
    try {
        const { id } = await ctx.params
        const loaded = await load(request, id)
        if (loaded.error) return loaded.error
        let trip = loaded.trip
        const wantsSync = request.nextUrl.searchParams.get('sync') === '1'
        if (wantsSync && trip.luggBookingId && !['completed', 'cancelled', 'failed'].includes(trip.status)) {
            if (syncDue(trip, Date.now())) trip = (await loaded.runtime.service.sync(trip.id)) ?? trip
        }
        // A customer back from checkout before the Stripe webhook arrives: finish booking now.
        if (trip.status === 'pending_payment' && trip.stripeSessionId) trip = await loaded.runtime.service.finalize(trip.id)
        return NextResponse.json({ trip: view(trip, loaded.caller) })
    } catch (error) {
        return errorResponse(error)
    }
}

// POST { action: 'confirm' | 'abandon' | 'cancel' | 'review' | 'sync' | 'rate' }
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    if (!luggAvailable()) return notAvailable()
    try {
        const { id } = await ctx.params
        const body = await request.json().catch(() => null)
        const action = body?.action
        const loaded = await load(request, id, action === 'review')
        if (loaded.error) return loaded.error
        const { runtime, caller, trip } = loaded
        if (action === 'confirm') {
            return NextResponse.json({ trip: view(await runtime.service.finalize(trip.id), caller) })
        }
        if (action === 'abandon') {
            // Customer left checkout: expire the session and free the boxes (books it if it was paid after all).
            return NextResponse.json({ trip: view((await runtime.service.abandonCheckout(trip.id)) ?? trip, caller) })
        }
        if (action === 'sync') {
            return NextResponse.json({ trip: view((await runtime.service.sync(trip.id)) ?? trip, caller) })
        }
        if (action === 'cancel') {
            if (!trip.orderId) throw new TripError('This trip has no booked order to cancel.', 409)
            const result = await runtime.service.cancelForOrder(trip.orderId, {
                by: caller.isAdmin ? 'staff' : 'customer',
            })
            return NextResponse.json({ trip: result ? view(result.trip, caller) : null, refunded: result?.refunded ?? false })
        }
        if (action === 'rate') {
            const rated = await runtime.service.rate(trip.id, caller.userId, { stars: body?.stars, tags: body?.tags })
            return NextResponse.json({ trip: view(rated, caller) })
        }
        if (action === 'review') {
            const reviewed = await runtime.service.markReviewed(trip.id)
            return NextResponse.json({ trip: reviewed ? view(reviewed, caller) : null })
        }
        return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
    } catch (error) {
        return errorResponse(error)
    }
}
