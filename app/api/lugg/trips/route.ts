import { NextResponse } from 'next/server'
import { mobileCheckoutReturnUrl } from '@/utils/mobileCheckoutReturnUrl'
import { adminTrip, publicTrip } from '@/utils/lugg/store'
import { authenticateCaller, customerIdFor, errorResponse, getLuggRuntime, luggAvailable, notAvailable, siteUrl, tripForCaller } from '@/utils/lugg/runtime'

export const dynamic = 'force-dynamic'

// POST { userId?, quoteToken, windowId, returnUrl? } -> creates the trip; returns a Stripe
// checkout URL (card hold) or, for delivery add-on customers, the booked trip.
export async function POST(request: Request) {
    if (!luggAvailable()) return notAvailable()
    try {
        const runtime = getLuggRuntime()
        const { caller, error } = await authenticateCaller(request, runtime)
        if (error) return error
        const body = await request.json().catch(() => null)
        if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
        // Checkout returns to the pickup and delivery screens (design A), which open live tracking.
        const page = runtime.mode === 'demo' ? '/lugg-demo' : '/dashboard/trip'
        // The design A app flow (/lugg-trip) must get its checkout return on its own path; older app builds return to requests.
        const returnScreen = typeof body.returnUrl === 'string' && /\/lugg-trip(?:[?#]|$)/.test(body.returnUrl) ? 'lugg-trip' : 'requests'
        const mobile = (result: 'success' | 'cancelled') => mobileCheckoutReturnUrl(body.returnUrl, returnScreen, result)
        const { trip, checkoutUrl } = await runtime.service.start({
            userId: customerIdFor(caller!, body.userId),
            quoteToken: body.quoteToken,
            windowId: body.windowId,
            successUrl: tripId => mobile('success') ?? siteUrl(`${page}?lugg_trip=${encodeURIComponent(tripId)}&lugg_checkout=success`),
            cancelUrl: tripId => mobile('cancelled') ?? siteUrl(`${page}?lugg_trip=${encodeURIComponent(tripId)}&lugg_checkout=cancelled`),
        })
        return NextResponse.json({ trip: publicTrip(trip), checkoutUrl })
    } catch (error) {
        return errorResponse(error)
    }
}

// GET ?orderId=... -> the trip for that order (owner or admin). GET ?mine=1 -> the caller's own recent trips.
// GET with no params -> recent trips (admin).
export async function GET(request: Request) {
    if (!luggAvailable()) return notAvailable()
    try {
        const runtime = getLuggRuntime()
        const params = new URL(request.url).searchParams
        const orderId = params.get('orderId')
        const mine = params.get('mine') === '1'
        const { caller, error } = await authenticateCaller(request, runtime, !orderId && !mine)
        if (error) return error
        if (mine) {
            const trips = await runtime.store.listTripsForUser(customerIdFor(caller!, null), 10)
            return NextResponse.json({ trips: trips.map(trip => tripForCaller(trip, { ...caller!, isAdmin: false }, runtime.config)) })
        }
        if (orderId) {
            const trip = await runtime.store.findTripByOrderId(orderId)
            if (!trip || (trip.userId !== caller!.userId && !caller!.isAdmin)) return NextResponse.json({ trip: null })
            return NextResponse.json({ trip: tripForCaller(trip, caller!, runtime.config) })
        }
        const trips = await runtime.store.listTrips(100)
        return NextResponse.json({ trips: trips.map(adminTrip) })
    } catch (error) {
        return errorResponse(error)
    }
}
