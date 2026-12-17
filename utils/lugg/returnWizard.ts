import type Stripe from 'stripe'
import type { SupabaseClient } from '@supabase/supabase-js'
import { findBoxesInActiveOrders } from '../activeOrderBoxes'
import { processReturn, validAppointment } from '../processReturn'
import { isDeliveryEnabled, isDemoMode } from './config'
import { getLuggRuntime, siteUrl } from './runtime'
import { TripError } from './service'
import { orderSlotFromWindow } from './schedule'
import type { QuoteClaims } from './quoteToken'

type Selection = { date: string, time: string, quoteToken?: string, windowId?: string }
type RequestData = { ids: string[], receive?: Selection, intake: Selection, pickupName?: string }
type Plan = {
    userId: string, ids: string[], stored: string[], returning: string[], legs: QuoteClaims[],
    logistics: {
        retrievalDate?: string, retrievalTime?: string, intakeDate: string, intakeTime: string,
        retrievalPickupName?: string, retrievalTransportMethod: 'Customer', intakeTransportMethod: 'Customer',
        signatureRequired: boolean
    }
}

async function inventory(userId: string, ids: string[]) {
    if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !id)) throw new TripError('Select boxes to return.')
    const boxes = await getLuggRuntime().store.getCustomerBoxes(userId, ids)
    if (boxes.length !== ids.length || boxes.some(b => !['Empty_Inventory', 'In Storage', 'With Customer'].includes(b.status))) {
        throw new TripError('Please check your box selection.')
    }
    return {
        stored: boxes.filter(b => b.status === 'In Storage').map(b => b.box_id).sort(),
        returning: boxes.filter(b => b.status !== 'Empty_Inventory').map(b => b.box_id).sort(),
    }
}

async function validatePlan(db: SupabaseClient, stripe: Stripe, plan: Plan) {
    const { userId, logistics: l, legs } = plan
    const delivery = legs.some(t => t.orderType === 'Customer Retrieval')
    const pickup = legs.some(t => t.orderType === 'Box Return')
    if (!validAppointment(l.intakeDate, l.intakeTime, pickup) ||
        (plan.stored.length && (!validAppointment(l.retrievalDate!, l.retrievalTime!, delivery) || l.intakeDate <= l.retrievalDate!))) {
        throw new TripError('Choose valid times and return the boxes on a later day than you receive them.')
    }
    const { data: sub, error } = await db.from('subscriptions').select('stripe_subscription_id, stripe_customer_id, delivery_add_on, status')
        .eq('user_id', userId).single()
    if (error || sub?.status !== 'Active') throw new TripError('An active subscription is required. Check your billing details.')
    if (legs.some(t => t.coveredByAddOn !== !!sub.delivery_add_on)) throw new TripError('Your plan changed. Refresh your quotes.')
    const subscription = await stripe.subscriptions.retrieve(sub.stripe_subscription_id)
    const end = subscription.items.data[0]?.current_period_end
    if (!end || l.intakeDate > new Date((end + 5 * 86400) * 1000).toISOString().slice(0, 10)) {
        throw new TripError('Choose a return within your billing period and five-day grace period.')
    }
    if ((await findBoxesInActiveOrders(db, userId, plan.ids)).length) throw new TripError('A selected box already has an active request.')
    return sub.stripe_customer_id as string
}

async function finish(db: SupabaseClient, stripe: Stripe, plan: Plan, intent: string | null, session: string | null) {
    const { service } = getLuggRuntime()
    const trip = await service.bookReturnPlan(plan.legs, intent, session, async () => {
        const current = await inventory(plan.userId, plan.ids)
        if (JSON.stringify(current.stored) !== JSON.stringify(plan.stored) || JSON.stringify(current.returning) !== JSON.stringify(plan.returning)) {
            throw new TripError('Box locations changed during checkout.')
        }
        await validatePlan(db, stripe, plan)
    }, async trips => {
        const response = await processReturn({
            userId: plan.userId, selectedBoxes: plan.ids.map(box_id => ({ box_id })), logistics: plan.logistics,
        }, trips)
        if (!response.ok) throw new Error((await response.json()).error)
    })
    if (trip.status === 'failed') return { error: trip.failureReason }
    if (trip.status === 'booking') return { processing: true }
    return { success: true }
}

export async function startReturn(db: SupabaseClient, stripe: Stripe, userId: string, input: RequestData) {
    if (!isDeliveryEnabled() || isDemoMode()) throw new TripError('Lugg is unavailable. Please use the facility.')
    const { service, store, config } = getLuggRuntime()
    const { stored, returning } = await inventory(userId, input.ids)
    if (!returning.length || !!input.receive !== !!stored.length) throw new TripError('Check which boxes need delivery.')
    const legs: QuoteClaims[] = []
    async function slot(selection: Selection, type: 'Customer Retrieval' | 'Box Return', boxIds: string[]) {
        if (!selection) throw new TripError('Choose a date and time.')
        if (!selection.quoteToken && !selection.windowId) return { scheduled_date: selection.date, scheduled_time: selection.time }
        const { claims, window } = await service.verifySelection({
            userId, quoteToken: selection.quoteToken, windowId: selection.windowId,
        }, undefined, { type, boxIds })
        if (await store.getTrip(claims.returnTripId!)) throw new TripError('This quote has already been used. Refresh the quote.')
        legs.push({ ...claims, windows: [window] })
        return orderSlotFromWindow(window.startAt, config.hours.timeZone)
    }
    const receive = input.receive && await slot(input.receive, 'Customer Retrieval', stored)
    const intake = await slot(input.intake, 'Box Return', returning)
    if (!legs.length) throw new TripError('Choose a Lugg trip.')
    const plan: Plan = {
        userId, ids: input.ids, stored, returning, legs,
        logistics: {
            retrievalDate: receive?.scheduled_date, retrievalTime: receive?.scheduled_time,
            intakeDate: intake.scheduled_date, intakeTime: intake.scheduled_time,
            retrievalPickupName: receive && !input.receive?.quoteToken ? input.pickupName?.trim().slice(0, 120) : undefined,
            retrievalTransportMethod: 'Customer', intakeTransportMethod: 'Customer', signatureRequired: true,
        },
    }
    const customer = await validatePlan(db, stripe, plan)
    const busy = await store.boxesInOpenTrips(userId, returning, new Date(Date.now() - 40 * 60000).toISOString())
    if (busy.length) throw new TripError('A selected box is already being booked.')
    if (!legs.some(t => t.priceCents)) return finish(db, stripe, plan, null, null)

    // Persist only the verified windows, never the full schedule or browser prices.
    const chunks = Buffer.from(JSON.stringify(plan)).toString('base64url').match(/.{1,490}/g)!
    if (chunks.length > 47) throw new TripError('Too many boxes for one checkout. Please split the return.')
    const session = await stripe.checkout.sessions.create({
        mode: 'payment', customer, payment_method_types: ['card'], payment_intent_data: { capture_method: 'manual' },
        line_items: legs.filter(t => t.priceCents).map(t => ({
            quantity: 1, price_data: { currency: 'usd', unit_amount: t.priceCents,
                product_data: { name: t.orderType === 'Box Return' ? 'Lugg empty box pickup' : 'Lugg delivery from storage' } },
        })),
        expires_at: Math.floor(Math.min(...legs.map(t => t.expiresAt)) / 1000) + 31 * 60,
        success_url: siteUrl('/account?return_session={CHECKOUT_SESSION_ID}'), cancel_url: siteUrl('/account'),
        metadata: { type: 'lugg_return', userId, ...Object.fromEntries(chunks.map((part, i) => ['plan_' + i, part])) },
    }, { idempotencyKey: 'lugg-return/' + legs[0].returnTripId })
    return { url: session.url }
}

export async function confirmReturn(db: SupabaseClient, stripe: Stripe, session: Stripe.Checkout.Session, owner?: string) {
    const meta = session.metadata
    if (session.mode !== 'payment' || session.status !== 'complete' || meta?.type !== 'lugg_return' ||
        (owner && meta.userId !== owner) || isDemoMode()) throw new TripError('Return checkout not found.', 404)
    let encoded = ''
    for (let i = 0; meta['plan_' + i]; i++) encoded += meta['plan_' + i]
    const plan: Plan = JSON.parse(Buffer.from(encoded, 'base64url').toString())
    const total = plan.legs.reduce((sum, leg) => sum + leg.priceCents, 0)
    if (plan.userId !== meta.userId || session.amount_total !== total || session.currency !== 'usd' || !session.payment_intent) {
        throw new TripError('Return payment does not match the requested trips.')
    }
    const intent = typeof session.payment_intent === 'string' ? await stripe.paymentIntents.retrieve(session.payment_intent) : session.payment_intent
    if (intent.status !== 'requires_capture' && !await getLuggRuntime().store.getTrip(plan.legs[0].returnTripId!)) {
        throw new TripError('Return payment could not be authorized.')
    }
    return finish(db, stripe, plan, intent.id, session.id)
}
