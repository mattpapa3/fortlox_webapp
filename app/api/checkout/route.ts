import { authenticateRequest, authorizeCustomer } from '@/utils/requestAuthorization'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { getBoxPriceItems, getSecurityDepositCharge } from '@/utils/boxPricing'
import { totalBoxes } from '@/utils/boxSizes'
import { mobileCheckoutReturnUrl } from '@/utils/mobileCheckoutReturnUrl'
import { isDeliveryEnabled } from '@/utils/lugg/config'
import { deliveryMetadata, selectedDelivery } from '@/utils/lugg/newBoxDelivery'

// Initialize Stripe with your SECRET key (never expose this to the frontend)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-06-24.dahlia',
})

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const body = await request.json()
        const { userId, logistics, smallBoxes = 0, mediumBoxes = 0, largeBoxes = 0, deliveryAddOn } = body
        const accessError = await authorizeCustomer(supabaseAdmin, auth.user!, userId)
        if (accessError) return accessError
        const xlargeBoxes = body.xlargeBoxes ?? body.XLBoxes ?? 0
        const counts = { small: smallBoxes, medium: mediumBoxes, large: largeBoxes, xlarge: xlargeBoxes }
        const items = getBoxPriceItems(counts)
        if (!userId || totalBoxes(counts) === 0) {
            return NextResponse.json({ error: 'Select at least one box to start a subscription.' }, { status: 400 })
        }
        // New web orders include a signed delivery window. Older clients schedule separately.
        const luggBoxDelivery = logistics?.transportMethod === 'Lugg'
        if (luggBoxDelivery && !isDeliveryEnabled()) {
            return NextResponse.json({ error: 'Box delivery is not available yet. Please choose to pick up your boxes.' }, { status: 400 })
        }
        const delivery = await selectedDelivery(userId, counts, logistics)
        const address = delivery?.address ?? logistics
        const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = items.map(item => ({ price: item.priceId, quantity: item.quantity }))
        if (delivery?.priceCents) lineItems.push({
            quantity: 1,
            price_data: {
                currency: 'usd', unit_amount: delivery.priceCents,
                product_data: { name: 'Lugg Delivery', metadata: { trip_id: delivery.newBoxes!.id } },
            },
        })
        const deposit = await getSecurityDepositCharge(stripe, counts)
        // One-time prices in subscription Checkout appear on the initial invoice only.
        lineItems.push(...deposit.items.map(item => ({ price: item.price, quantity: item.quantity })))

        // Add the Delivery Add-On if selected
        if (deliveryAddOn) {
            const deliveryPrice = process.env.NEXT_PUBLIC_STRIPE_PRICE_DELIVERY_ADD_ON_RECURRING
            if (!deliveryPrice) throw new Error('Stripe delivery add-on price is not configured.')
            lineItems.push({
                price: deliveryPrice,
                quantity: 1,
            });
        }

        const { data: existingCustomer, error } = await supabaseAdmin
            .from('subscriptions')
            .select('stripe_customer_id')
            .eq('user_id', userId)
            .single()

        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://fortloxstorage.com'
        const successUrl = mobileCheckoutReturnUrl(body.returnUrl, 'order', 'success')
            || `${siteUrl}/dashboard?checkout=success${delivery ? '&box_session={CHECKOUT_SESSION_ID}&lugg_trip=' + delivery.newBoxes!.id : ''}`
        const cancelUrl = mobileCheckoutReturnUrl(body.returnUrl, 'order', 'cancelled')
            || `${siteUrl}/orders?checkout=canceled`

        // 2. Create the Checkout Session
        const sessionConfig: Stripe.Checkout.SessionCreateParams = {
            payment_method_types: ['card'],
            mode: 'subscription', // Because these are monthly recurring boxes
            allow_promotion_codes: true,
            // Full billing address, saved on the Stripe customer; box label scans show it to admins.
            billing_address_collection: 'required',
            ...(delivery ? { expires_at: Math.floor(delivery.expiresAt / 1000) + 31 * 60 } : {}),
            line_items: lineItems,
            success_url: successUrl,
            cancel_url: cancelUrl,

            // THE MAGIC: Hide the order details in the metadata!
            // All metadata values MUST be strings.
            metadata: {
                type: 'new_subscription',
                user_id: userId,
                small_boxes_ordered: smallBoxes.toString(),
                medium_boxes_ordered: mediumBoxes.toString(),
                large_boxes_ordered: largeBoxes.toString(),
                xlarge_boxes_ordered: xlargeBoxes.toString(),
                security_deposit_cents: deposit.totalCents.toString(),
                transport_method: logistics.transportMethod,
                scheduled_date: logistics.scheduledDate,
                scheduled_time: logistics.scheduledTime,
                street: address.street || '',
                city: address.city || '',
                state: address.state || '',
                zip_code: address.zip || '',
                // Include what kind of order it is for your 'Intake / Retrieval' column
                order_type: 'New Box',
                signature_required: logistics.signatureRequired ? 'true' : 'false',
                delivery_add_on: deliveryAddOn ? 'true' : 'false',
                pickup_name: logistics.pickupName || '',
                new_box_fulfillment: luggBoxDelivery ? 'lugg' : 'appointment',
                ...(delivery ? deliveryMetadata(delivery) : {}),
            }
        }
        if (existingCustomer?.stripe_customer_id) {
            sessionConfig.customer = existingCustomer.stripe_customer_id
            sessionConfig.customer_update = { address: 'auto' }
        }

        const session = delivery
            ? await stripe.checkout.sessions.create(sessionConfig, { idempotencyKey: 'new-box-checkout/' + delivery.newBoxes!.id })
            : await stripe.checkout.sessions.create(sessionConfig)

        // 3. Return the secure URL to the frontend
        return NextResponse.json({ url: session.url })

    } catch (error: any) {
        console.error('Stripe Checkout Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
