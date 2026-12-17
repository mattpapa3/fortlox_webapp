import type Stripe from 'stripe'
import { BOX_SIZES, totalBoxes, type BoxCounts } from '../boxSizes'
import { validateBoxCounts } from '../boxPricing'
import { isDeliveryEnabled, isDemoMode } from './config'
import { getLuggRuntime } from './runtime'
import { TripError } from './service'
import type { QuoteClaims } from './quoteToken'

export function newBoxSizes(counts: BoxCounts) {
    try { validateBoxCounts(counts) } catch { throw new TripError('Invalid box quantities.') }
    if (!totalBoxes(counts) || totalBoxes(counts) > 40) throw new TripError('Select 1 to 40 boxes per delivery.')
    return BOX_SIZES.flatMap(size => Array<string>(counts[size.key]).fill(size.label))
}

export async function selectedDelivery(userId: string, counts: BoxCounts, logistics?: {
    transportMethod?: string, quoteToken?: unknown, windowId?: unknown
}) {
    // Legacy app orders with "Lugg" schedule separately after checkout.
    if (logistics?.transportMethod !== 'Lugg' || (!logistics.quoteToken && !logistics.windowId)) return null
    if (!isDeliveryEnabled() || isDemoMode()) throw new TripError('Delivery is unavailable. Please choose Pick Up.')
    const { service, store } = getLuggRuntime()
    const { claims, window } = await service.verifySelection({
        userId, quoteToken: logistics.quoteToken, windowId: logistics.windowId,
    }, newBoxSizes(counts))
    if (await store.getTrip(claims.newBoxes!.id)) throw new TripError('This delivery was already submitted. Check your dashboard.', 409)
    return { ...claims, windows: [window] }
}

// Store only the server-verified selection in Stripe. The paid webhook can run after
// quote expiry, without trusting browser state or creating unpaid trips in Logistics.
export function deliveryMetadata(delivery: QuoteClaims) {
    const payload = Buffer.from(JSON.stringify(delivery)).toString('base64url')
    const chunks = payload.match(/.{1,490}/g)!
    if (chunks.length > 24) throw new TripError('Delivery details are too long. Please shorten the address notes.')
    return Object.fromEntries(chunks.map((part, index) => [`delivery_${index}`, part]))
}

export function readDelivery(metadata: Stripe.Metadata): QuoteClaims {
    let payload = ''
    for (let i = 0; metadata[`delivery_${i}`]; i++) payload += metadata[`delivery_${i}`]
    const claims: QuoteClaims = JSON.parse(Buffer.from(payload, 'base64url').toString())
    if (!claims.newBoxes || claims.userId !== metadata.user_id || claims.windows.length !== 1) throw new Error('Invalid delivery metadata.')
    return claims
}

// A promotion can apply to the delivery line as well as the subscription. Only
// the amount Stripe actually charged for that line can be refunded for the trip.
export async function paidDelivery(stripe: Stripe, session: Stripe.Checkout.Session) {
    const delivery = readDelivery(session.metadata!)
    if (!delivery.priceCents || session.total_details?.amount_discount === 0) return delivery
    const lines = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100, expand: ['data.price.product'] })
    const fee = lines.data.find(line => {
        const product = line.price?.product
        return product && typeof product !== 'string' && !product.deleted && product.metadata.trip_id === delivery.newBoxes!.id
    })
    if (!fee || fee.amount_subtotal !== delivery.priceCents) throw new Error('Unable to verify paid delivery amount.')
    return { ...delivery, priceCents: fee.amount_total }
}

export async function fulfillDelivery(stripe: Stripe, delivery: QuoteClaims, boxes: { box_id: string, size: string }[],
    invoice: Stripe.Invoice | string | null, sessionId: string | null) {
    if (isDemoMode() || JSON.stringify(boxes.map(box => box.size)) !== JSON.stringify(delivery.newBoxes?.sizes)
        || boxes.some((box, i) => box.box_id !== delivery.boxIds[i])) {
        throw new Error('Paid box delivery does not match this order.')
    }
    // Subscription Checkout pays the invoice, not a separate delivery PaymentIntent.
    // Credits can cover some or all of the invoice. Flag non-card refunds for staff.
    let intent: string | null = null
    if (delivery.priceCents && invoice) {
        try {
            const payments = await stripe.invoicePayments.list({ invoice: typeof invoice === 'string' ? invoice : invoice.id, status: 'paid' })
            const payment = payments.data.find(p => p.payment.payment_intent && (p.amount_paid ?? 0) >= delivery.priceCents)
            const pi = payment?.payment.payment_intent
            intent = typeof pi === 'string' ? pi : pi?.id ?? null
        } catch { console.error('Unable to identify delivery payment for invoice', typeof invoice === 'string' ? invoice : invoice.id) }
    }
    return getLuggRuntime().service.fulfillNewBoxes(delivery, boxes.map(box => box.box_id), intent, sessionId)
}
