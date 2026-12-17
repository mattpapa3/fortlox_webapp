import { randomUUID } from 'node:crypto'
import { bookingCancelNote, cancelPolicy } from './cancelPolicy'
import { LuggApiError, customerMessageForLuggError, type LuggClient } from './client'
import type { LuggConfig } from './config'
import { noticeForPhase, pointFromLngLat, summarizeBooking, type BookingSummary, type CrewLocation, type CustomerTripNotice, type StaffNotice } from './bookingState'
import type { TripNotifier } from './notifier'
import type { PaymentGateway } from './payments'
import { customerPriceCents, fareRange } from './pricing'
import { signQuote, verifyQuote, type QuoteClaims } from './quoteToken'
import { isWithinWorkingHours, offerableWindows, orderSlotFromWindow, upcomingWorkingDates, type OfferedWindow } from './schedule'
import { newTripDefaults, type LuggStore, type LuggTrip } from './store'
import {
    arrivalRefFor, boxesToLuggItems, buildStops, directionForOrderType, normalizeAddress,
    type LuggOrderType, type TripAddress, type TripDirection,
} from './trip'
import type { LuggBooking, LuggQuote } from './types'
import { warehouseTimingText } from './warehouseTiming'

export type LuggServiceDeps = {
    store: LuggStore
    lugg: LuggClient
    payments: PaymentGateway
    notifier: TripNotifier
    config: LuggConfig
    now?: () => Date
    newId?: () => string
    /** Shown to Lugg in booking metadata so sandbox/demo bookings are recognisable. */
    environment?: string
}

/** A problem the customer can fix or should be told about (HTTP 4xx). */
export class TripError extends Error {
    constructor(message: string, readonly status = 400) {
        super(message)
        this.name = 'TripError'
    }
}

const ELIGIBLE_BOX_STATUS: Record<LuggOrderType, string[]> = {
    'Fort Lox Retrieval': ['With Customer'],                  // pick boxes up from the customer
    'Customer Retrieval': ['In Storage', 'Empty_Inventory'],  // bring stored (or empty) boxes back; matches the dashboard
    'Box Return': ['With Customer'],                          // collect boxes the customer is giving back (must be in their pending return)
}
const RECONCILE_STUCK_MINUTES = 10
const OUR_CANCEL = 'Cancelled by Fort Lox'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MIN_LEAD_MINUTES = 120
const RATING_TAGS = ['On time', 'Careful with boxes', 'Friendly', 'Easy to book']

/** Where each stop is on the map, read from Lugg's quote (customer stop depends on direction). */
function mapPointsFrom(quote: LuggQuote, direction: TripDirection) {
    const origin = pointFromLngLat(quote.origin?.coordinates)
    const destination = pointFromLngLat(quote.destination?.coordinates)
    const [customerPoint, warehousePoint] = direction === 'to_storage' ? [origin, destination] : [destination, origin]
    const driveMinutes = typeof quote.travel_duration === 'number' && quote.travel_duration >= 0 ? Math.max(1, Math.round(quote.travel_duration / 60)) : null
    return { customerPoint, warehousePoint, driveMinutes }
}

/** Keeps the newest crew position: a snapshot without one (or with an older one) does not wipe a fresher fix. */
export function newerCrewLocation(stored: CrewLocation | null | undefined, incoming: CrewLocation | null, samePhase: boolean): CrewLocation | null {
    if (!incoming) return samePhase ? stored ?? null : null
    if (stored?.recordedAt && incoming.recordedAt && Date.parse(incoming.recordedAt) < Date.parse(stored.recordedAt)) return stored
    return incoming
}
/** Days ahead the customer can book. Lugg is asked one day at a time, all at once (like Lugg's own day picker). */
const BOOKING_HORIZON_DAYS = 14

export function createLuggService(deps: LuggServiceDeps) {
    const { store, lugg, payments, notifier, config } = deps
    const now = deps.now ?? (() => new Date())
    const newId = deps.newId ?? randomUUID
    const environment = deps.environment ?? (config.isSandbox ? 'sandbox' : 'production')

    async function checkBoxes(userId: string, orderType: LuggOrderType, boxIds: unknown, excludeTripId?: string) {
        if (!Array.isArray(boxIds) || !boxIds.length || boxIds.some(id => typeof id !== 'string' || !id)) {
            throw new TripError('Please select at least one box.')
        }
        const unique = [...new Set(boxIds as string[])]
        if (unique.length > 40) throw new TripError('Please book at most 40 boxes per trip.')
        const boxes = await store.getCustomerBoxes(userId, unique)
        if (boxes.length !== unique.length) throw new TripError('The selected boxes do not belong to this customer.', 403)
        const wrong = boxes.filter(box => !ELIGIBLE_BOX_STATUS[orderType].includes(box.status))
        if (wrong.length) {
            throw new TripError(orderType === 'Customer Retrieval'
                ? 'Only boxes in storage can be delivered.'
                : orderType === 'Box Return' ? 'Only boxes you have at home can be returned. Get stored boxes delivered first.'
                : 'Only boxes you have at home can be picked up.', 409)
        }
        // Returns: only boxes in the customer's pending return, and those can't go back into storage instead.
        const returns = await store.pendingLuggReturns(userId)
        const returning = new Set(returns.flatMap(order => order.boxIds))
        let returnOrderId: string | null = null
        if (orderType === 'Box Return') {
            returnOrderId = returns.find(order => unique.every(id => order.boxIds.includes(id)))?.orderId ?? null
            if (!returnOrderId) throw new TripError('These boxes are not part of a return. Start a return from your Account first.', 409)
        } else if (orderType === 'Fort Lox Retrieval' && unique.some(id => returning.has(id))) {
            throw new TripError('Some of these boxes are being returned. Choose Return Boxes instead.', 409)
        }
        if ((await store.boxesInActiveOrders(userId, unique)).length) throw new TripError('One or more of these boxes already has a scheduled request.', 409)
        // Checkout sessions live ~31 minutes; anything older than 40 is abandoned.
        const openSince = new Date(now().getTime() - 40 * 60000).toISOString()
        if ((await store.boxesInOpenTrips(userId, unique, openSince, excludeTripId)).length) throw new TripError('One or more of these boxes is already being booked. Please finish or wait a few minutes.', 409)
        return { boxIds: unique, boxes, returnOrderId }
    }

    // ---------------------------------------------------------------- boxes (for the "which boxes" step)
    /** The customer's boxes with what each can be booked for right now. */
    async function boxesFor(userId: string) {
        const boxes = await store.listCustomerBoxes(userId)
        const ids = boxes.map(box => box.box_id)
        const openSince = new Date(now().getTime() - 40 * 60000).toISOString()
        const busy = new Set([...await store.boxesInActiveOrders(userId, ids), ...await store.boxesInOpenTrips(userId, ids, openSince)])
        const returning = new Set((await store.pendingLuggReturns(userId)).flatMap(order => order.boxIds))
        return boxes.map(box => ({
            id: box.box_id, label: box.customer_name || `${box.size} box`, size: box.size, status: box.status, busy: busy.has(box.box_id),
            canPickUp: ELIGIBLE_BOX_STATUS['Fort Lox Retrieval'].includes(box.status) && !returning.has(box.box_id),
            canDeliver: ELIGIBLE_BOX_STATUS['Customer Retrieval'].includes(box.status),
            /** In a return the customer has not booked a Fort Lox pickup for yet. */
            returning: returning.has(box.box_id),
            canReturn: returning.has(box.box_id) && ELIGIBLE_BOX_STATUS['Box Return'].includes(box.status),
        }))
    }

    // ---------------------------------------------------------------- locate (address check + map pin)
    /**
     * Checks the address with Lugg (geocode and service area) before the customer picks boxes,
     * and returns map points and the drive time. No price, no booking, nothing stored.
     */
    async function locate(input: { userId: string, orderType: unknown, address: unknown }) {
        if (input.orderType !== 'Fort Lox Retrieval' && input.orderType !== 'Customer Retrieval' && input.orderType !== 'Box Return') throw new TripError('Choose pickup, delivery or return.')
        let address: TripAddress
        try { address = normalizeAddress(input.address as Partial<TripAddress>) } catch (error) { throw new TripError((error as Error).message) }
        if (!await store.getCustomer(input.userId)) throw new TripError('Customer not found.', 404)
        const direction = directionForOrderType(input.orderType)
        try {
            // One medium box stands in for the real boxes, which are chosen on the next step.
            const batch = await lugg.batchQuote(buildStops(direction, address, { address: config.warehouseAddress, instructions: config.warehouseInstructions }), boxesToLuggItems([{ size: 'Medium' }]))
            const chosen = batch.data.find(candidate => candidate.id === batch.recommended) ?? batch.data[0]
            if (!chosen) throw new TripError('Delivery is not available for this address right now.', 409)
            const points = mapPointsFrom(chosen, direction)
            if (!points.customerPoint) throw new TripError('We could not find that address. Please check the street, city, state and ZIP.')
            return { address, ...points }
        } catch (error) {
            if (error instanceof TripError) throw error
            console.error('[lugg] locate failed', describeError(error))
            throw new TripError(customerMessageForLuggError(error), error instanceof LuggApiError && error.status < 500 ? 409 : 502)
        }
    }

    /**
     * Lugg's arrival windows for each date, asked in parallel (one request per day). A day that
     * fails is skipped; if every day fails, the first error is raised so the customer sees why.
     */
    async function windowsByDay(quoteId: string, arrivalRef: 'origin' | 'destination', dates: string[]) {
        const results = await Promise.allSettled(dates.map(date => lugg.schedule(quoteId, arrivalRef, date, date)))
        const failed = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
        if (dates.length && failed.length === dates.length) throw failed[0].reason
        if (failed.length) console.error('[lugg] some schedule days failed', { days: failed.length, of: dates.length, error: describeError(failed[0].reason) })
        const seen = new Set<string>()
        return results.flatMap(result => result.status === 'fulfilled' ? result.value.arrival_windows ?? [] : [])
            .filter(window => !seen.has(window.id) && Boolean(seen.add(window.id)))
    }

    // ---------------------------------------------------------------- quote
    async function quote(input: { userId: string, orderType: unknown, boxIds: unknown, address: unknown }) {
        if (input.orderType !== 'Fort Lox Retrieval' && input.orderType !== 'Customer Retrieval' && input.orderType !== 'Box Return') throw new TripError('Choose pickup, delivery or return.')
        const orderType = input.orderType
        let address: TripAddress
        try { address = normalizeAddress(input.address as Partial<TripAddress>) } catch (error) { throw new TripError((error as Error).message) }
        const { boxIds, boxes } = await checkBoxes(input.userId, orderType, input.boxIds)
        return priceTrip(input.userId, orderType, address, boxIds, boxes)
    }

    async function quoteNewBoxes(userId: string, sizes: string[], input: Partial<TripAddress>) {
        let address: TripAddress
        try { address = normalizeAddress(input) } catch (error) { throw new TripError((error as Error).message) }
        return priceTrip(userId, 'Customer Retrieval', address, sizes.map(() => newId()), sizes.map(size => ({ size })), { id: newId(), sizes })
    }

    async function quoteReturn(userId: string, type: unknown, ids: unknown, input: Partial<TripAddress>) {
        if (type !== 'Customer Retrieval' && type !== 'Box Return') throw new TripError('Invalid return trip.')
        if (!Array.isArray(ids) || !ids.length || ids.length > 40 || ids.some(id => typeof id !== 'string')) throw new TripError('Select 1 to 40 boxes.')
        const boxes = await store.getCustomerBoxes(userId, ids)
        if (boxes.length !== ids.length || boxes.some(b => b.status !== 'In Storage' && !(type === 'Box Return' && b.status === 'With Customer'))) {
            throw new TripError('Please check which boxes are in storage or at home.')
        }
        let address: TripAddress
        try { address = normalizeAddress(input) } catch (error) { throw new TripError((error as Error).message) }
        return priceTrip(userId, type, address, ids, boxes, undefined, newId())
    }

    async function priceTrip(userId: string, orderType: LuggOrderType, address: TripAddress, boxIds: string[], boxes: { size: string }[], newBoxes?: QuoteClaims['newBoxes'], returnTripId?: string) {
        const customer = await store.getCustomer(userId)
        if (!customer) throw new TripError('Customer not found.', 404)

        const direction = directionForOrderType(orderType)
        const arrivalRef = arrivalRefFor(direction)
        let quoteId: string, product: string, fare: ReturnType<typeof fareRange>, windows: OfferedWindow[]
        let map: ReturnType<typeof mapPointsFrom>
        try {
            const batch = await lugg.batchQuote(buildStops(direction, address, { address: config.warehouseAddress, instructions: config.warehouseInstructions }), boxesToLuggItems(boxes))
            const chosen = batch.data.find(candidate => candidate.id === batch.recommended) ?? batch.data[0]
            if (!chosen) throw new TripError('Delivery is not available for this request right now.', 409)
            quoteId = chosen.id
            product = chosen.product
            fare = fareRange(chosen.fare_estimate)
            map = mapPointsFrom(chosen, direction)
            const today = now()
            const offered = await windowsByDay(quoteId, arrivalRef, upcomingWorkingDates(config.hours, today, BOOKING_HORIZON_DAYS))
            windows = offerableWindows(offered, config.hours, today, MIN_LEAD_MINUTES)
        } catch (error) {
            if (error instanceof TripError) throw error
            console.error('[lugg] quote failed', describeError(error))
            throw new TripError(customerMessageForLuggError(error), error instanceof LuggApiError && error.status < 500 ? 409 : 502)
        }
        if (!windows.length && !returnTripId) throw new TripError('No pickup or delivery times are open in the next two weeks. Please check again tomorrow, or call Fort Lox and we will find a time.', 409)

        const coveredByAddOn = customer.hasDeliveryAddOn
        const priceCents = coveredByAddOn ? 0 : customerPriceCents([{ total: fare.highCents }], config)
        const quoteToken = signQuote({
            userId, orderType, boxIds, newBoxes, returnTripId, address, quoteId, product, fareLowCents: fare.lowCents, fareHighCents: fare.highCents,
            priceCents, coveredByAddOn, arrivalRef, windows: windows.map(({ id, startAt, endAt }) => ({ id, startAt, endAt })), map,
        }, config.quoteSigningSecret, now().getTime())
        const freeCancelHours = config.freeCancelHours ?? 24
        // Each window carries its cancel line for the review screen (same rule as the refund).
        const withNotes = windows.map(w => ({ ...w, cancelNote: bookingCancelNote({ windowStart: w.startAt, priceCents, coveredByAddOn }, { now: now(), freeCancelHours, timeZone: config.hours.timeZone }) }))
        return { quoteToken, priceCents, coveredByAddOn, product, boxCount: boxes.length, windows: withNotes, ...map, freeCancelHours }
    }

    // ---------------------------------------------------------------- start (create trip + payment hold)
    async function verifySelection(input: { userId: string, quoteToken: unknown, windowId: unknown }, sizes?: string[], returnLeg?: { type: LuggOrderType, boxIds: string[] }) {
        let claims: QuoteClaims
        try { claims = verifyQuote(input.quoteToken, config.quoteSigningSecret, now().getTime()) } catch (error) { throw new TripError((error as Error).message, 409) }
        if (claims.userId !== input.userId) throw new TripError('This quote belongs to a different customer.', 403)
        const window = claims.windows.find(candidate => candidate.id === input.windowId)
        if (!window) throw new TripError('Please choose one of the offered times.')
        assertWindowStillBookable(window.startAt, window.endAt)
        if (returnLeg) {
            if (!claims.returnTripId || claims.orderType !== returnLeg.type || JSON.stringify(claims.boxIds) !== JSON.stringify([...returnLeg.boxIds].sort())) {
                throw new TripError('The boxes changed. Get a new quote for your return.', 409)
            }
        } else if (claims.returnTripId) throw new TripError('Complete this trip in the return wizard.')
        else if (sizes) {
            if (!claims.newBoxes || JSON.stringify(claims.newBoxes.sizes) !== JSON.stringify(sizes)) {
                throw new TripError('Your box selection changed. Please get a new delivery quote.', 409)
            }
        } else {
            if (claims.newBoxes) throw new TripError('Complete this delivery with your box order.')
            await checkBoxes(input.userId, claims.orderType, claims.boxIds)
        }

        const customer = await store.getCustomer(input.userId)
        if (!customer) throw new TripError('Customer not found.', 404)
        // The add-on can be dropped between quote and booking; never book free in that case.
        if (claims.coveredByAddOn && !customer.hasDeliveryAddOn) throw new TripError('Your delivery add-on is no longer active. Please get a new quote.', 409)

        return { claims, window, customer }
    }

    function tripFromQuote(claims: QuoteClaims, window: QuoteClaims['windows'][number]): LuggTrip {
        const timestamp = now().toISOString()
        return {
            ...newTripDefaults(),
            id: claims.newBoxes?.id ?? claims.returnTripId ?? newId(), userId: claims.userId, orderType: claims.orderType, direction: directionForOrderType(claims.orderType),
            boxIds: claims.boxIds, address: claims.address, product: claims.product, quoteId: claims.quoteId,
            fareLowCents: claims.fareLowCents, fareHighCents: claims.fareHighCents, priceCents: claims.priceCents,
            coveredByAddOn: claims.coveredByAddOn, arrivalRef: claims.arrivalRef, windowId: window.id,
            windowStart: window.startAt, windowEnd: window.endAt, createdAt: timestamp, updatedAt: timestamp,
            customerPoint: claims.map?.customerPoint ?? null, warehousePoint: claims.map?.warehousePoint ?? null,
            driveMinutes: claims.map?.driveMinutes ?? null,
        }
    }

    async function start(input: { userId: string, quoteToken: unknown, windowId: unknown, successUrl: (tripId: string) => string, cancelUrl: (tripId: string) => string }) {
        const { claims, window, customer } = await verifySelection(input)
        const trip = await store.createTrip(tripFromQuote(claims, window))

        if (trip.coveredByAddOn) return { trip: await finalize(trip.id), checkoutUrl: null }

        try {
            const checkout = await payments.createHoldCheckout({
                tripId: trip.id, amountCents: trip.priceCents,
                description: `${trip.direction === 'to_storage' ? 'Pickup' : 'Delivery'} of ${trip.boxIds.length} Fort Lox storage box${trip.boxIds.length === 1 ? '' : 'es'}`,
                stripeCustomerId: customer.stripeCustomerId, customerEmail: customer.email,
                successUrl: input.successUrl(trip.id), cancelUrl: input.cancelUrl(trip.id),
            })
            const updated = await store.updateTrip(trip.id, { stripeSessionId: checkout.sessionId, paymentStatus: 'pending' }, ['pending_payment'])
            return { trip: updated ?? trip, checkoutUrl: checkout.url }
        } catch (error) {
            console.error('[lugg] checkout creation failed', describeError(error))
            await store.updateTrip(trip.id, { status: 'failed', failureReason: 'Payment could not be started.' }, ['pending_payment'])
            throw new TripError('We could not start the payment. Please try again.', 502)
        }
    }

    function assertWindowStillBookable(startAt: string, endAt: string) {
        if (Date.parse(startAt) < now().getTime() + 30 * 60000) throw new TripError('That time is too soon now. Please choose another time.', 409)
        if (!isWithinWorkingHours({ start_at: startAt, end_at: endAt }, config.hours)) throw new TripError('That time is outside our working hours.', 409)
    }

    // ---------------------------------------------------------------- finalize (payment authorized → book Lugg → order → capture)
    /** Idempotent. Called from the checkout return page, the Stripe webhook and (add-on) directly. */
    async function finalize(tripId: string): Promise<LuggTrip> {
        const trip = await store.getTrip(tripId)
        if (!trip) throw new TripError('Trip not found.', 404)
        if (trip.status !== 'pending_payment') return trip

        let paymentIntentId: string | null = null
        if (!trip.coveredByAddOn) {
            if (!trip.stripeSessionId) return trip
            const hold = await payments.getSessionHold(trip.stripeSessionId)
            if (hold.tripId !== trip.id || hold.amountCents !== trip.priceCents || (hold.currency && hold.currency !== 'usd')) {
                console.error('[lugg] payment does not match trip', { tripId, hold: { ...hold, paymentIntentId: undefined } })
                await store.updateTrip(trip.id, { needsReview: true, reviewReason: 'Payment amount or reference did not match this trip.' })
                throw new TripError('Payment could not be verified. Our team has been notified.', 409)
            }
            if (hold.intentStatus === 'canceled') {
                return (await store.updateTrip(trip.id, { status: 'failed', failureReason: 'Payment was cancelled.', paymentStatus: 'released' }, ['pending_payment'])) ?? trip
            }
            if (hold.intentStatus !== 'requires_capture' || !hold.paymentIntentId) return trip // not paid yet
            paymentIntentId = hold.paymentIntentId
        }

        // Exactly one caller wins this claim; everyone else sees 'booking' and returns.
        const claimed = await store.updateTrip(trip.id, {
            status: 'booking', paymentIntentId, paymentStatus: trip.coveredByAddOn ? 'none' : 'authorized',
        }, ['pending_payment'])
        if (!claimed) return (await store.getTrip(trip.id))!
        return bookClaimed(claimed, false)
    }

    // Only called after the subscription invoice is paid and its new boxes are persisted.
    // The signed quote ID is the primary key, so a repeated callback cannot book a second crew.
    async function fulfillNewBoxes(claims: QuoteClaims, boxIds: string[], paymentIntentId: string | null, sessionId: string | null) {
        if (!claims.newBoxes || claims.newBoxes.sizes.length !== boxIds.length || claims.windows.length !== 1) {
            throw new TripError('Delivery does not match the purchased boxes.')
        }
        const existing = await store.getTrip(claims.newBoxes.id)
        if (existing) return existing
        let claimed: LuggTrip
        try {
            claimed = await store.createTrip({
                ...tripFromQuote(claims, claims.windows[0]), boxIds, status: 'booking',
                paymentStatus: claims.priceCents ? 'captured' : 'none', paymentIntentId, stripeSessionId: sessionId,
            })
        } catch (error) {
            // The webhook and checkout return can race between the read and insert.
            const winner = await store.getTrip(claims.newBoxes.id)
            if (winner) return winner
            throw error
        }
        return bookClaimed(claimed, true)
    }

    // One card hold covers both legs. The first signed trip ID claims the whole
    // request, including when the Checkout return and webhook arrive together.
    async function bookReturnPlan(legs: QuoteClaims[], paymentIntentId: string | null, sessionId: string | null,
        validate: () => Promise<void>, saveOrders: (trips: LuggTrip[]) => Promise<void>) {
        const firstId = legs[0].returnTripId!
        const existing = await store.getTrip(firstId)
        if (existing) return existing
        const trips: LuggTrip[] = []
        let captured = false
        let saving = false
        let uncertain = false
        try {
            for (const [index, leg] of legs.entries()) {
                // Both Stripe reference columns are unique. The second trip can
                // resolve the shared payment through its Checkout session.
                const trip = await store.createTrip({
                    ...tripFromQuote(leg, leg.windows[0]), status: 'booking',
                    paymentStatus: leg.priceCents ? 'authorized' : 'none',
                    paymentIntentId: index === 0 ? paymentIntentId : null,
                    stripeSessionId: index === legs.length - 1 ? sessionId : null,
                })
                trips.push(trip)
            }
            await validate()
            const customer = await store.getCustomer(legs[0].userId)
            if (!customer) throw new TripError('Customer not found.')
            for (const trip of trips) {
                assertWindowStillBookable(trip.windowStart, trip.windowEnd)
                let booking: LuggBooking
                try { booking = await createBooking(trip, customer, false) }
                catch (error) {
                    uncertain = !(error instanceof LuggApiError && error.status >= 400 && error.status < 500 && error.status !== 429)
                    throw error
                }
                trip.luggBookingId = booking.id
                await store.updateTrip(trip.id, { luggBookingId: booking.id, luggHid: booking.hid ?? null })
                const summary = summarizeBooking(booking, trip.direction)
                await store.updateTripIfNewer(trip.id, summaryPatch(summary), summary.progress)
            }
            if (paymentIntentId) {
                await payments.capture(paymentIntentId, 'return-capture/' + firstId)
                captured = true
            }
            saving = true
            await saveOrders(trips)
        } catch (error) {
            if (!trips.length) {
                const winner = await store.getTrip(firstId)
                if (winner) return winner
                throw error
            }
            console.error('[lugg] return booking failed', firstId, describeError(error))
            for (const trip of trips) {
                if (trip.luggBookingId && !await cancelLuggQuietly(trip.id, trip.luggBookingId)) uncertain = true
            }
            let review = uncertain || saving
            let refunded = false
            if (paymentIntentId) {
                try {
                    if (captured) await payments.refund(paymentIntentId, 'return-refund/' + firstId, legs.reduce((sum, leg) => sum + leg.priceCents, 0))
                    else await payments.release(paymentIntentId, 'return-release/' + firstId)
                    refunded = true
                } catch { review = true }
            }
            const reason = review ? 'Your return needs review. Please contact Fort Lox before submitting again.'
                : 'We could not book your return. No payment was collected. Please choose another time or use the facility.'
            for (const trip of trips) {
                await store.updateTrip(trip.id, {
                    status: 'failed', failureReason: reason, needsReview: review,
                    reviewReason: review ? 'Check both return bookings, subscription changes, orders and Stripe payment for ' + firstId : null,
                    paymentStatus: trip.priceCents ? (refunded ? (captured ? 'refunded' : 'released') : (captured ? 'captured' : 'authorized')) : 'none',
                })
            }
            if (review) await notifier.staff('Box return needs review', reason, trips[0])
            return (await store.getTrip(firstId))!
        }
        // Link every order before sending notices or replaying early partner events.
        for (const trip of trips) {
            await store.updateTrip(trip.id, { orderId: trip.id, status: 'booked', paymentStatus: trip.priceCents ? 'captured' : 'none' })
        }
        for (const trip of trips) {
            const booked = (await store.getTrip(trip.id))!
            try {
                await sendNotice(booked, 'booked')
                await sendStaffNotice(booked, 'staff_booked')
                await sync(booked.id)
            } catch (error) { console.error('[lugg] return follow-up failed', describeError(error)) }
        }
        return (await store.getTrip(firstId))!
    }

    async function bookClaimed(claimed: LuggTrip, newBoxes: boolean): Promise<LuggTrip> {
        const paymentIntentId = claimed.paymentIntentId
        const customer = await store.getCustomer(claimed.userId)
        const fail = async (reason: string, notify: boolean) => {
            let paymentStatus = claimed.paymentStatus
            if (newBoxes) {
                if (paymentStatus === 'captured' && paymentIntentId) {
                    try {
                        await payments.refund(paymentIntentId, `lugg-refund/${claimed.id}`, claimed.priceCents)
                        paymentStatus = 'refunded'
                    } catch (error) { console.error('[lugg] new box refund failed', describeError(error)) }
                }
                reason = 'Your box order was paid, but delivery could not be confirmed. ' +
                    (paymentStatus === 'refunded' ? 'We issued a refund for delivery only. ' : '') +
                    'Please contact Fort Lox to arrange your boxes.'
            } else if (paymentIntentId) {
                try { await payments.release(paymentIntentId, `lugg-release/${claimed.id}`); paymentStatus = 'released' } catch (error) {
                    console.error('[lugg] releasing hold failed', describeError(error))
                }
            }
            const failed = await store.updateTrip(claimed.id, {
                status: 'failed', failureReason: reason, paymentStatus,
                ...(newBoxes ? { needsReview: true, reviewReason: 'Arrange fulfillment for paid new boxes. Check any existing crew booking before rescheduling.' +
                    (paymentStatus === 'captured' ? ' Check the invoice and refund the delivery fee manually.' : '') }
                    : paymentStatus !== 'released' && paymentIntentId ? { needsReview: true, reviewReason: 'Card hold could not be released automatically.' } : {}),
            })
            if (newBoxes && failed) await notifier.staff('New box delivery needs attention', failed.reviewReason!, failed)
            if (notify && failed) await notifier.customer('booking_failed', failed, customer)
            return failed ?? claimed
        }

        try {
            assertWindowStillBookable(claimed.windowStart, claimed.windowEnd)
            const box = await store.boxesInActiveOrders(claimed.userId, claimed.boxIds)
            if (box.length) return await fail('These boxes were scheduled in another request.', true)
            if (claimed.orderType === 'Box Return') await checkBoxes(claimed.userId, 'Box Return', claimed.boxIds, claimed.id)
        } catch (error) {
            if (error instanceof TripError) return await fail(error.message, true)
            throw error
        }

        // 1. Book Lugg.
        let booking: LuggBooking
        try {
            booking = await createBooking(claimed, customer, newBoxes)
        } catch (error) {
            const outcomeKnown = error instanceof LuggApiError && error.status < 500 && error.status !== 429 && error.status !== 0
            if (outcomeKnown) {
                console.error('[lugg] booking refused', describeError(error))
                return await fail(customerMessageForLuggError(error), true)
            }
            // Network error, timeout, 429 or Lugg 5xx: Lugg may or may not have created the booking.
            // Keep the hold and flag staff instead of risking a double booking or a lost one.
            console.error('[lugg] booking outcome unknown', describeError(error))
            const flagged = await store.updateTrip(claimed.id, { needsReview: true, reviewReason: 'Lugg booking outcome unknown (network or Lugg server error). Check Lugg for this trip id before retrying or releasing the hold.' })
            await notifier.staff('Lugg booking needs attention', `Trip ${claimed.id}: the Lugg booking request failed without a clear answer. ${newBoxes ? 'The box invoice is paid.' : 'The card hold is still in place.'}`, flagged ?? claimed)
            return flagged ?? claimed
        }
        const summary = summarizeBooking(booking, claimed.direction)
        await store.updateTrip(claimed.id, { luggBookingId: booking.id, luggHid: booking.hid ?? null })
        await store.updateTripIfNewer(claimed.id, summaryPatch(summary), summary.progress)

        // 2. Create the Fort Lox order (shows on the existing calendar/dashboards).
        let orderId: string
        try {
            const slot = orderSlotFromWindow(claimed.windowStart, config.hours.timeZone)
            if (claimed.orderType === 'Box Return') {
                // The return request already exists (made when the customer started the return): book it.
                const { returnOrderId } = await checkBoxes(claimed.userId, 'Box Return', claimed.boxIds, claimed.id)
                const scheduled = returnOrderId && await store.scheduleReturnOrder(returnOrderId, {
                    address: claimed.address, scheduledDate: slot.scheduled_date, scheduledTime: slot.scheduled_time,
                })
                if (!scheduled) throw new Error('The return request is no longer waiting for a pickup')
                orderId = returnOrderId
            } else {
                orderId = await store.createOrder({
                    userId: claimed.userId, orderType: newBoxes ? 'New Box' : claimed.orderType, boxIds: claimed.boxIds, address: claimed.address,
                    scheduledDate: slot.scheduled_date, scheduledTime: slot.scheduled_time,
                })
            }
        } catch (error) {
            console.error('[lugg] order creation failed after booking', describeError(error))
            const cancelled = await cancelLuggQuietly(claimed.id, booking.id)
            if (newBoxes && !cancelled) return (await store.getTrip(claimed.id)) ?? claimed
            return await fail(cancelled ? 'We could not save your request. You were not charged.' : 'We could not save your request. Our team has been notified.', true)
        }
        await store.updateTrip(claimed.id, { orderId })

        // 3. Capture the payment now that a crew is booked.
        let paymentStatus: LuggTrip['paymentStatus'] = newBoxes ? claimed.paymentStatus : 'none'
        if (!newBoxes && paymentIntentId) {
            try {
                await payments.capture(paymentIntentId, `lugg-capture/${claimed.id}`)
                paymentStatus = 'captured'
            } catch (error) {
                console.error('[lugg] capture failed', describeError(error))
                await cancelLuggQuietly(claimed.id, booking.id)
                await releaseOrder(claimed, orderId, ['Scheduled'])
                await store.updateTrip(claimed.id, { paymentStatus: 'capture_failed' })
                return await fail('Your card could not be charged, so the booking was cancelled.', true)
            }
        }

        const booked = (await store.updateTrip(claimed.id, { status: 'booked', orderId, paymentStatus }))!
        await sendNotice(booked, 'booked', customer)
        await sendStaffNotice(booked, 'staff_booked', customer)
        // Webhooks that arrived while we were mid-booking were recorded but not acted on: catch up now.
        try { await sync(booked.id) } catch (error) { console.error('[lugg] post-booking sync failed', describeError(error)) }
        return (await store.getTrip(booked.id)) ?? booked
    }

    async function createBooking(trip: LuggTrip, customer: Awaited<ReturnType<LuggStore['getCustomer']>>, newBoxes: boolean) {
        const common = {
            arrival_window_ref: trip.arrivalRef,
            customer_notifications_enabled: false,
            description: `Fort Lox Storage ${trip.direction === 'to_storage' ? 'pickup to storage' : 'delivery from storage'}: ${trip.boxIds.length} ${newBoxes ? 'new empty' : 'sealed'} storage box${trip.boxIds.length === 1 ? '' : 'es'}.`,
            order_number: trip.id,
            metadata: { fortlox_trip_id: trip.id, fortlox_env: environment, fortlox_order_type: newBoxes ? 'New Box' : trip.orderType },
            customer: {
                ...(customer?.name ? { name: customer.name } : {}),
                ...(customer?.email ? { email: customer.email } : {}),
                phone_number: normalizePhone(customer?.phone) ?? config.contactPhone,
            },
            ...(config.simulateCrew ? { test_specifications: { mode: 'auto' } } : {}),
        }
        // Lugg checks the phone number is real and requires one. If it refuses the customer's,
        // book again with the Fort Lox number so the crew can still reach someone.
        const phoneRefused = (error: unknown) => error instanceof LuggApiError && error.status === 422
            && (error.param === 'phone_number' || /phone/i.test(error.message))
        const book = async <T extends object>(body: T & typeof common) => {
            try { return await lugg.createBooking(body) } catch (error) {
                if (!phoneRefused(error) || body.customer.phone_number === config.contactPhone) throw error
                console.warn('[lugg] customer phone refused, booking with the Fort Lox number', { tripId: trip.id })
                return lugg.createBooking({ ...body, customer: { ...body.customer, phone_number: config.contactPhone } })
            }
        }
        try {
            return await book({ quote_id: trip.quoteId, arrival_window_id: trip.windowId, ...common })
        } catch (error) {
            // Quotes go stale; rebook the same route/vehicle/time without the quote.
            const staleQuote = error instanceof LuggApiError && (error.status === 404 || error.param === 'quote_id')
            if (!staleQuote) throw error
            return book({
                stops: buildStops(trip.direction, trip.address, { address: config.warehouseAddress, instructions: config.warehouseInstructions }),
                product: trip.product, arrival_window_from: trip.windowStart, arrival_window_to: trip.windowEnd, ...common,
            })
        }
    }

    /** The trip will not happen: cancel its order, except a return, which goes back to waiting for the customer to book. */
    async function releaseOrder(trip: LuggTrip, orderId: string, fromAny: string[]) {
        if (trip.orderType === 'Box Return') await reopenReturn(trip, orderId)
        else await store.setOrderStatus(orderId, 'Cancelled', fromAny)
    }

    /** A return's order outlives the trip: free it (one trip per order) so the customer can book another pickup. */
    async function reopenReturn(trip: LuggTrip, orderId: string) {
        await store.reopenReturnOrder(orderId)
        await store.updateTrip(trip.id, { orderId: null })
    }

    /** Cancels a Lugg booking we can't honour. If Lugg refuses, staff must cancel it by hand. */
    async function cancelLuggQuietly(tripId: string, bookingId: string) {
        try { await lugg.cancelBooking(bookingId, 'other'); return true } catch (error) {
            console.error('[lugg] cancel after failure did not succeed', describeError(error))
            const flagged = await store.updateTrip(tripId, { needsReview: true, reviewReason: `Lugg booking ${bookingId} could not be cancelled automatically. Cancel it in Lugg so the crew does not show up.` })
            if (flagged) await notifier.staff('Cancel a Lugg booking by hand', `Trip ${tripId}: Lugg booking ${bookingId} must be cancelled manually.`, flagged)
            return false
        }
    }

    async function sendNotice(trip: LuggTrip, notice: CustomerTripNotice, customer?: Awaited<ReturnType<LuggStore['getCustomer']>>) {
        if (trip.noticesSent.includes(notice)) return
        const claimed = await store.claimNotice(trip.id, notice)
        if (!claimed) return // someone else sent it
        await notifier.customer(notice, claimed, customer ?? await store.getCustomer(trip.userId))
    }

    /** Alerts the Fort Lox team (push to staff phones + email) once per trip and kind. */
    async function sendStaffNotice(trip: LuggTrip, notice: StaffNotice, customer?: Awaited<ReturnType<LuggStore['getCustomer']>>) {
        if (trip.noticesSent.includes(notice)) return
        const claimed = await store.claimNotice(trip.id, notice)
        if (!claimed) return
        try {
            const person = customer ?? await store.getCustomer(trip.userId)
            const boxes = await store.getCustomerBoxes(trip.userId, trip.boxIds).catch(() => [])
            const { subject, body } = staffAlertCopy(notice, claimed, { name: person?.name ?? null, boxNames: boxes.map(box => box.customer_name || `${box.size} box`) }, config.hours.timeZone)
            await notifier.staff(subject, body, claimed)
        } catch (error) {
            console.error('[lugg] staff alert failed', describeError(error))
        }
    }

    // ---------------------------------------------------------------- booking updates (webhooks + polling)
    async function applyBooking(booking: LuggBooking): Promise<{ applied: boolean, tripId: string | null, reason?: string }> {
        if (!booking?.id) return { applied: false, tripId: null, reason: 'no booking' }
        let trip = await store.findTripByBookingId(booking.id)
        if (!trip) {
            // A webhook can beat us saving the booking id; match on our own reference.
            const ref = typeof booking.metadata?.fortlox_trip_id === 'string' ? booking.metadata.fortlox_trip_id : booking.order_number
            const candidate = typeof ref === 'string' && UUID_RE.test(ref) ? await store.getTrip(ref) : null
            if (candidate && (!candidate.luggBookingId || candidate.luggBookingId === booking.id)) trip = candidate
        }
        if (!trip) return { applied: false, tripId: null, reason: 'unknown booking' }

        const summary = summarizeBooking(booking, trip.direction)
        // Sandbox trips can finish together, and production webhooks can arrive
        // out of order. Never recycle a box that is still waiting for delivery.
        if (summary.phase === 'completed' && trip.status === 'booked' && trip.orderType === 'Box Return') {
            const boxes = await store.getCustomerBoxes(trip.userId, trip.boxIds)
            if (boxes.some(box => box.status === 'In Storage')) {
                const pending = (await store.listTripsForUser(trip.userId, 50)).find(other =>
                    other.orderType === 'Customer Retrieval' && other.status === 'booked' && other.boxIds.some(id => trip.boxIds.includes(id)))
                if (pending) await sync(pending.id)
                const refreshed = await store.getCustomerBoxes(trip.userId, trip.boxIds)
                if (refreshed.some(box => box.status === 'In Storage')) {
                    // Leave the trip booked so reconciliation can retry after a facility pickup.
                    return { applied: false, tripId: trip.id, reason: 'waiting for receipt' }
                }
            }
        }
        const stale = summary.progress < trip.progress
        if (stale) return { applied: false, tripId: trip.id, reason: 'stale' }

        const crewLocation = newerCrewLocation(trip.crewLocation, summary.crewLocation, summary.phase === trip.phase)
        const written = await store.updateTripIfNewer(trip.id, { luggBookingId: booking.id, luggHid: booking.hid ?? trip.luggHid, ...summaryPatch(summary), crewLocation }, summary.progress)
        if (!written) return { applied: false, tripId: trip.id, reason: 'stale' } // a newer snapshot landed first
        let current = written
        // Still mid-finalize (or failed): record Lugg's view but leave orders and payment alone.
        // Our own cancel in flight (or done): Lugg's cancel/updates are expected. No partner-cancel path,
        // no staff flag, no customer notice, and orders/payments are left to cancelForOrder.
        if (current.status === 'cancelling' || (current.status === 'cancelled' && current.failureReason === OUR_CANCEL)) {
            return { applied: true, tripId: current.id, reason: 'our cancel' }
        }
        if (!['booked', 'completed', 'cancelled'].includes(current.status) || !current.orderId) return { applied: true, tripId: current.id, reason: 'not booked yet' }

        if (summary.orderInTransit && current.status === 'booked') {
            await store.setOrderStatus(current.orderId!, 'In Transit', ['Scheduled', 'Ready'])
        }
        // The warehouse team is next: a delivery crew driving to storage, or a pickup crew bringing boxes in.
        const storageStop = current.direction === 'to_customer' ? 'origin' : 'destination'
        if (current.status === 'booked' && summary.dispatchState === `${storageStop}_driving`) await sendStaffNotice(current, 'staff_inbound')

        if (summary.phase === 'completed' && current.status === 'booked') {
            try {
                await store.completeOrderWithPartnerProof(current.orderId!, summary.proofPhotoUrls)
            } catch (error) {
                console.error('[lugg] auto-complete failed', describeError(error))
                await store.flagOrderForReview(current.orderId!, `Lugg completed the job but Fort Lox could not complete the order: ${(error as Error).message}`)
            }
            // Routine completions go straight to Done. Only real problems ask staff to look.
            const overCost = summary.finalFareCents !== null && !current.coveredByAddOn && summary.finalFareCents > current.priceCents
            const problems = [
                ...(summary.proofPhotoUrls.length === 0 ? ['The crew sent no proof photo. Confirm the boxes arrived.'] : []),
                ...(overCost ? [`The crew's final fare (${usdText(summary.finalFareCents!)}) is above the customer's price (${usdText(current.priceCents)}).`] : []),
            ]
            const reason = problems.length ? `Trip done, but: ${problems.join(' ')}` : null
            current = (await store.updateTrip(current.id, { status: 'completed', ...(reason ? { needsReview: true, reviewReason: reason } : {}) })) ?? current
            if (reason) {
                await store.flagOrderForReview(current.orderId!, reason)
                await notifier.staff('Pickup or delivery needs a look', `${reason} Order ${current.orderId}.`, current)
            }
        }

        if (summary.phase === 'cancelled' && current.status === 'booked') {
            const reason = `Lugg cancelled the booking (${summary.cancellationType ?? 'no reason given'}). Contact the customer to reschedule; decide on refund.`
            current = (await store.updateTrip(current.id, { status: 'cancelled', needsReview: true, reviewReason: reason })) ?? current
            await store.flagOrderForReview(current.orderId!, reason)
            // A return goes back to waiting, so the customer can book another pickup time.
            if (current.orderType === 'Box Return') await reopenReturn(current, current.orderId!)
            await notifier.staff('Lugg cancelled a booking', `${reason} Order ${current.orderId}.`, current)
        }

        const notice = noticeForPhase(summary.phase)
        // A cancellation we asked for is not "cancelled by partner".
        if (notice && !(notice === 'cancelled_by_partner' && current.failureReason === OUR_CANCEL)) await sendNotice(current, notice)
        return { applied: true, tripId: current.id }
    }

    async function sync(tripId: string) {
        const trip = await store.getTrip(tripId)
        if (!trip?.luggBookingId) return trip
        await applyBooking(await lugg.getBooking(trip.luggBookingId))
        return store.getTrip(tripId)
    }

    // ---------------------------------------------------------------- cancellation
    /**
     * Customer or staff cancels. Allowed until the crew is on the way. Refunds the trip in full
     * when cancelled at least LUGG_FREE_CANCEL_HOURS before the window (default 24), otherwise
     * keeps the charge (Fort Lox may still be billed by Lugg). Returns null if the order is not a Lugg trip.
     */
    async function cancelForOrder(orderId: string, { by, freeCancelHours = config.freeCancelHours ?? 24 }: { by: 'customer' | 'staff', freeCancelHours?: number }) {
        const found = await store.findTripByOrderId(orderId)
        if (!found) return null
        // Repeat of a cancel we already finished: same answer, no second Lugg call or refund.
        if (found.status === 'cancelled' && found.failureReason === OUR_CANCEL) return { trip: found, refunded: found.paymentStatus === 'refunded' }
        if (found.status === 'cancelling') throw new TripError('This delivery is already being cancelled.', 409)
        const policy = cancelPolicy(found, { now: now(), freeCancelHours, by, timeZone: config.hours.timeZone })
        if (found.status !== 'booked') throw new TripError('This delivery can no longer be cancelled.', 409)
        if (!policy.canCancelOnline) throw new TripError(policy.text, 409)

        // Claim the cancel BEFORE telling Lugg, so Lugg's booking.cancelled webhook (which can beat
        // us back) is recognised as our own cancel, and two concurrent cancels can't both run.
        const trip = await store.updateTrip(found.id, { status: 'cancelling', failureReason: OUR_CANCEL }, ['booked'])
        if (!trip) throw new TripError('This delivery is already being cancelled.', 409)
        if (trip.luggBookingId) {
            try { await lugg.cancelBooking(trip.luggBookingId, 'im_not_ready') } catch (error) {
                console.error('[lugg] cancel refused', describeError(error))
                await store.updateTrip(trip.id, { status: 'booked', failureReason: null }, ['cancelling'])
                throw new TripError('This delivery can no longer be cancelled online. Please call Fort Lox.', 409)
            }
        }
        const refundable = policy.refundable
        let paymentStatus = trip.paymentStatus
        let reviewReason: string | null = null
        if (refundable && trip.paymentStatus === 'captured') {
            try {
                const intent = trip.paymentIntentId ?? (trip.orderType === 'Box Return' && trip.stripeSessionId
                    ? (await payments.getSessionHold(trip.stripeSessionId)).paymentIntentId : null)
                if (!intent) throw new Error('No card payment found. Review invoice credit.')
                await payments.refund(intent, `lugg-refund/${trip.id}`, trip.priceCents)
                paymentStatus = 'refunded'
            } catch (error) {
                console.error('[lugg] refund failed', describeError(error))
                reviewReason = 'Cancelled, but the automatic refund failed. Refund manually in Stripe.'
            }
        }
        await releaseOrder(trip, orderId, ['Scheduled', 'Ready', 'Waiting for Approval'])
        const updated = await store.updateTrip(trip.id, {
            status: 'cancelled', paymentStatus, failureReason: OUR_CANCEL,
            ...(reviewReason ? { needsReview: true, reviewReason } : {}),
        }, ['cancelling'])
        if (updated) await sendNotice(updated, 'cancelled')
        return { trip: updated ?? trip, refunded: paymentStatus === 'refunded' }
    }

    async function markReviewed(tripId: string) {
        const trip = await store.updateTrip(tripId, { needsReview: false, reviewReason: null })
        if (trip?.orderId) await store.clearOrderReview(trip.orderId)
        return trip
    }

    async function expireCheckout(tripId: string) {
        return store.updateTrip(tripId, { status: 'failed', failureReason: 'Checkout expired before payment.', paymentStatus: 'released' }, ['pending_payment'])
    }

    /**
     * Customer backed out of checkout. Expires the Stripe session so it can't be paid later,
     * frees the boxes, and leaves the trip alone if payment did in fact go through.
     */
    async function abandonCheckout(tripId: string) {
        const trip = await store.getTrip(tripId)
        if (!trip || trip.status !== 'pending_payment') return trip
        if (trip.stripeSessionId) {
            try { await payments.expireSession(trip.stripeSessionId) } catch (error) {
                console.error('[lugg] could not expire checkout', describeError(error))
            }
            const settled = await finalize(trip.id).catch(() => null) // paid after all? book it
            if (settled && settled.status !== 'pending_payment') return settled
        }
        return (await expireCheckout(trip.id)) ?? (await store.getTrip(trip.id))
    }

    /**
     * Run every few minutes (cron). Finishes paid checkouts nobody returned from, expires old
     * ones, flags trips stuck mid-booking, and polls Lugg for booked trips in case a webhook was missed.
     */
    /** How long a started return may wait for the customer to book its pickup before staff are told. */
    const RETURN_FOLLOW_UP_HOURS = 48

    async function reconcile() {
        const result = { finalized: 0, expired: 0, flagged: 0, synced: 0, errors: 0 }
        const nowMs = now().getTime()
        for (const trip of await store.listTripsToReconcile()) {
            try {
                const ageMinutes = (nowMs - Date.parse(trip.updatedAt)) / 60000
                if (trip.status === 'pending_payment') {
                    const after = await finalize(trip.id)
                    if (after.status !== 'pending_payment') result.finalized++
                    else if ((nowMs - Date.parse(trip.createdAt)) / 60000 > 40) { await abandonCheckout(trip.id); result.expired++ }
                } else if (trip.status === 'booking' && ageMinutes > RECONCILE_STUCK_MINUTES && !trip.needsReview) {
                    const reason = `Stuck while booking for ${Math.round(ageMinutes)} minutes. Lugg booking: ${trip.luggBookingId ?? 'none recorded'}; order: ${trip.orderId ?? 'none'}; payment: ${trip.paymentStatus}. Check Lugg and Stripe, then finish or release by hand.`
                    const flagged = await store.updateTrip(trip.id, { needsReview: true, reviewReason: reason }, ['booking'])
                    if (flagged) { await notifier.staff('Lugg trip stuck mid-booking', `Trip ${trip.id}: ${reason}`, flagged); result.flagged++ }
                } else if (trip.status === 'cancelling' && ageMinutes > RECONCILE_STUCK_MINUTES && !trip.needsReview) {
                    const reason = `Cancel started ${Math.round(ageMinutes)} minutes ago but did not finish. Check the Lugg booking ${trip.luggBookingId ?? ''}, the refund (payment: ${trip.paymentStatus}) and the order.`
                    const flagged = await store.updateTrip(trip.id, { needsReview: true, reviewReason: reason }, ['cancelling'])
                    if (flagged) { await notifier.staff('Lugg cancel did not finish', `Trip ${trip.id}: ${reason}`, flagged); result.flagged++ }
                } else if (trip.status === 'booked' && trip.luggBookingId) {
                    await sync(trip.id); result.synced++
                }
            } catch (error) {
                result.errors++
                console.error('[lugg] reconcile failed for trip', trip.id, describeError(error))
            }
        }
        // Returns where the customer chose a Fort Lox pickup but never booked one: staff follow up once.
        try {
            const before = new Date(nowMs - RETURN_FOLLOW_UP_HOURS * 3600000).toISOString()
            for (const pending of await store.staleLuggReturns(before)) {
                const reason = `Box return started over ${RETURN_FOLLOW_UP_HOURS} hours ago, but the customer has not booked the Fort Lox pickup yet. Contact them to book it, or switch it to a drop-off.`
                await store.flagOrderForReview(pending.orderId, reason)
                await notifier.staff('Box return pickup not booked', `${reason} Order ${pending.orderId}.`, { id: `return-${pending.orderId}`, orderId: pending.orderId })
                result.flagged++
            }
        } catch (error) {
            result.errors++
            console.error('[lugg] reconcile failed for pending returns', describeError(error))
        }
        return result
    }

    // ---------------------------------------------------------------- rating (after completion)
    /** Customer rates the crew once, after the trip is completed. Low ratings alert staff. */
    async function rate(tripId: string, userId: string, input: { stars: unknown, tags?: unknown }) {
        const stars = input.stars
        if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) throw new TripError('Please choose 1 to 5 stars.')
        const tags = Array.isArray(input.tags) ? [...new Set(input.tags.filter((tag): tag is string => typeof tag === 'string' && RATING_TAGS.includes(tag)))] : []
        const trip = await store.getTrip(tripId)
        if (!trip || trip.userId !== userId) throw new TripError('Trip not found.', 404)
        if (trip.status !== 'completed') throw new TripError('You can rate your crew once the trip is done.', 409)
        if (trip.rating) throw new TripError('Thanks, you already rated this trip.', 409)
        const rated = await store.rateTrip(trip.id, { rating: stars, ratingTags: tags, ratedAt: now().toISOString() })
        if (!rated) throw new TripError('Thanks, you already rated this trip.', 409) // a second tap lost the race
        if (stars <= 2) await notifier.staff('Low crew rating', `Trip ${rated.id} (order ${rated.orderId}): ${stars} star${stars === 1 ? '' : 's'}. Follow up with the customer.`, rated)
        return rated
    }

    return { boxesFor, locate, quote, quoteNewBoxes, quoteReturn, bookReturnPlan, verifySelection, fulfillNewBoxes, start, finalize, applyBooking, sync, cancelForOrder, markReviewed, expireCheckout, abandonCheckout, reconcile, rate }
}

const usdText = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

/** E.164, and for US/Canada (+1) a real-looking area code and exchange (neither starts with 0 or 1, no 555-01xx). */
export function plausiblePhone(phone: string) {
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) return false
    if (!phone.startsWith('+1')) return true
    return /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(phone) && !/^\+1\d{3}55501\d{2}$/.test(phone)
}

/** A profile phone as Lugg wants it (+1XXXXXXXXXX), or null if it is not a plausible number. Profiles store
 *  numbers as typed: "(954) 555-1234", "954-555-1234", "19545551234", "+1 954 555 1234". */
export function normalizePhone(raw: string | null | undefined) {
    if (!raw) return null
    const digits = raw.replace(/\D/g, '')
    const e164 = raw.trim().startsWith('+') ? `+${digits}`
        : digits.length === 10 ? `+1${digits}`
        : digits.length === 11 && digits.startsWith('1') ? `+${digits}`
        : null
    return e164 && plausiblePhone(e164) ? e164 : null
}

/** What the Fort Lox team reads on their phones: who, when (customer's window), which boxes, and when storage is needed. */
export function staffAlertCopy(notice: StaffNotice, trip: LuggTrip, who: { name: string | null, boxNames: string[] }, timeZone: string) {
    const kind = trip.direction === 'to_storage' ? 'pickup' : 'delivery'
    const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone, ...options })
    const day = fmt({ weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(trip.windowStart))
    const time = (iso: string) => fmt({ hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
    const a = time(trip.windowStart), b = time(trip.windowEnd)
    const window = `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`
    const count = trip.boxIds.length
    const boxes = `${count} box${count === 1 ? '' : 'es'}${who.boxNames.length ? ` (${who.boxNames.join(', ')})` : ''}`
    const name = who.name || 'A customer'
    if (notice === 'staff_booked') {
        return {
            subject: `New ${kind}: ${day}, ${window}`,
            body: `${name} booked a ${kind} of ${boxes}. Crew at the customer ${day}, ${window}. ${warehouseTimingText(trip, timeZone)}.`,
        }
    }
    const eta = trip.crewEta ? ` Arriving about ${time(trip.crewEta)}.` : ''
    return trip.direction === 'to_customer'
        ? { subject: 'Crew heading to storage', body: `Delivery for ${name}: the crew is on the way to collect ${boxes}.${eta} Have them at the door.` }
        : { subject: 'Boxes on the way to storage', body: `Pickup for ${name}: the crew is bringing ${boxes} to storage.${eta}` }
}

export type LuggService = ReturnType<typeof createLuggService>

function summaryPatch(summary: BookingSummary): Partial<LuggTrip> {
    return {
        luggState: summary.luggState, dispatchState: summary.dispatchState, phase: summary.phase, progress: summary.progress,
        crewName: summary.crewName, crewPhone: summary.crewPhone, crewEta: summary.crewEta, vehicleType: summary.vehicleType,
        finalFareCents: summary.finalFareCents, proofPhotoUrls: summary.proofPhotoUrls, crewLocation: summary.crewLocation,
    }
}

/** Log-safe error description (no tokens, no card data). */
export function describeError(error: unknown) {
    if (error instanceof LuggApiError) return { name: error.name, status: error.status, type: error.type, code: error.code, param: error.param, requestId: error.requestId, message: error.message }
    if (error instanceof Error) return { name: error.name, message: error.message }
    return { error: String(error) }
}
