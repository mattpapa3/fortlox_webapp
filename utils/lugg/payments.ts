import Stripe from 'stripe'

// Card is authorized at checkout (capture_method: manual) and only captured once Lugg
// accepts the booking. If Lugg refuses, the hold is released and the customer is never charged.

export type HoldCheckoutInput = {
    tripId: string
    amountCents: number
    description: string
    stripeCustomerId: string | null
    customerEmail: string | null
    successUrl: string
    cancelUrl: string
}

export type SessionHold = {
    tripId: string | null
    paymentIntentId: string | null
    /** Stripe PaymentIntent status; 'requires_capture' means the hold is in place. */
    intentStatus: string | null
    amountCents: number | null
    currency: string | null
}

export interface PaymentGateway {
    createHoldCheckout(input: HoldCheckoutInput): Promise<{ sessionId: string, url: string }>
    getSessionHold(sessionId: string): Promise<SessionHold>
    capture(paymentIntentId: string, idempotencyKey: string): Promise<void>
    release(paymentIntentId: string, idempotencyKey: string): Promise<void>
    refund(paymentIntentId: string, idempotencyKey: string, amountCents: number): Promise<void>
    expireSession(sessionId: string): Promise<void>
}

export function createStripeGateway(secretKey = process.env.STRIPE_SECRET_KEY): PaymentGateway {
    if (!secretKey) throw new Error('Stripe is not configured')
    const stripe = new Stripe(secretKey, { apiVersion: '2026-06-24.dahlia' })
    return {
        async createHoldCheckout(input) {
            const session = await stripe.checkout.sessions.create({
                mode: 'payment',
                payment_method_types: ['card'],
                ...(input.stripeCustomerId ? { customer: input.stripeCustomerId } : input.customerEmail ? { customer_email: input.customerEmail } : {}),
                line_items: [{
                    quantity: 1,
                    price_data: {
                        currency: 'usd',
                        unit_amount: input.amountCents,
                        product_data: { name: 'Fort Lox delivery service', description: input.description.slice(0, 500) },
                    },
                }],
                payment_intent_data: {
                    capture_method: 'manual',
                    description: input.description.slice(0, 500),
                    metadata: { type: 'lugg_trip', trip_id: input.tripId },
                },
                // Checkout requires at least 30 minutes; matches the signed quote lifetime.
                expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
                success_url: input.successUrl,
                cancel_url: input.cancelUrl,
                metadata: { type: 'lugg_trip', trip_id: input.tripId },
            }, { idempotencyKey: `lugg-trip-checkout/${input.tripId}` })
            if (!session.url) throw new Error('Stripe did not return a checkout URL')
            return { sessionId: session.id, url: session.url }
        },
        async getSessionHold(sessionId) {
            const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent'] })
            const intent = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent : null
            return {
                tripId: session.metadata?.type === 'lugg_trip' ? session.metadata.trip_id ?? null : null,
                paymentIntentId: intent?.id ?? (typeof session.payment_intent === 'string' ? session.payment_intent : null),
                intentStatus: intent?.status ?? null,
                amountCents: intent?.amount ?? session.amount_total ?? null,
                currency: intent?.currency ?? session.currency ?? null,
            }
        },
        async capture(paymentIntentId, idempotencyKey) {
            await stripe.paymentIntents.capture(paymentIntentId, {}, { idempotencyKey })
        },
        async release(paymentIntentId, idempotencyKey) {
            await stripe.paymentIntents.cancel(paymentIntentId, { cancellation_reason: 'abandoned' }, { idempotencyKey })
        },
        async refund(paymentIntentId, idempotencyKey, amountCents) {
            if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error('Invalid delivery refund amount.')
            const refund = await stripe.refunds.create({ payment_intent: paymentIntentId, amount: amountCents, reason: 'requested_by_customer' }, { idempotencyKey })
            if (refund.status === 'failed' || refund.status === 'canceled') throw new Error('Delivery refund failed.')
        },
        async expireSession(sessionId) {
            await stripe.checkout.sessions.expire(sessionId)
        },
    }
}
