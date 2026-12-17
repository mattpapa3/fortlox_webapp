import { authenticateRequest, authorizeResource, isAdmin } from '@/utils/requestAuthorization'
import { getLuggRuntime, luggAvailable } from '@/utils/lugg/runtime'
import { TripError } from '@/utils/lugg/service'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { mobileCheckoutReturnUrl } from '@/utils/mobileCheckoutReturnUrl'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const { orderId, returnUrl } = await request.json()
        const accessError = await authorizeResource(supabaseAdmin, auth.user!, 'orders', 'order_id', orderId)
        if (accessError) return accessError
        if (!orderId) throw new Error("Missing orderId")

        // 1. Fetch the order details
        const { data: order, error: orderError } = await supabaseAdmin
            .from('orders')
            .select('*')
            .eq('order_id', orderId)
            .single()

        if (orderError || !order) throw new Error("Order not found")

        // 2. Prevent cancelling if not allowed
        if (['In Transit', 'Completed', 'Cancelled', 'Delivered', 'Stored'].includes(order.status)) {
            throw new Error("You cannot cancel an order that is already in transit or completed.")
        }

        // Lugg-fulfilled trips: cancel the crew booking and apply the trip refund rule instead of the legacy fee.
        if (order.fulfillment_provider === 'lugg') {
            if (!luggAvailable()) return NextResponse.json({ error: 'Please contact Fort Lox to cancel this delivery.' }, { status: 409 })
            try {
                const result = await getLuggRuntime().service.cancelForOrder(orderId, {
                    by: await isAdmin(supabaseAdmin, auth.user!) ? 'staff' : 'customer',
                })
                if (result) return NextResponse.json({ success: true, refunded: result.refunded })
                // A Lugg order with no linked trip is an inconsistency; never fall back to the legacy fee path.
                return NextResponse.json({ error: 'Please contact Fort Lox to cancel this delivery.' }, { status: 409 })
            } catch (error) {
                if (error instanceof TripError) return NextResponse.json({ error: error.message }, { status: error.status })
                throw error
            }
        }

        const userId = order.user_id

        // Customer pickups/drop-offs are always free to cancel. The age-based fee
        // is retained only for Fort Lox delivery/pickup service.
        const orderAgeInHours = (new Date().getTime() - new Date(order.created_at).getTime()) / (1000 * 60 * 60);
        if (order.transport_method === 'Customer' || orderAgeInHours < 24) {
            const { data: cancelledOrder, error: cancelError } = await supabaseAdmin
                .from('orders')
                .update({ status: 'Cancelled', updated_at: new Date().toISOString() })
                .eq('order_id', orderId)
                .eq('status', order.status)
                .select('order_id')
                .maybeSingle()

            if (cancelError) throw cancelError;
            if (!cancelledOrder) return NextResponse.json({ error: 'This request has changed and can no longer be cancelled. Please refresh your dashboard.' }, { status: 409 })
            return NextResponse.json({ success: true })
        }

        // 4. Fetch user's Stripe customer ID from subscriptions
        const { data: subData, error: subError } = await supabaseAdmin
            .from('subscriptions')
            .select('stripe_customer_id')
            .eq('user_id', userId)
            .single()

        if (subError || !subData?.stripe_customer_id) {
            throw new Error("Could not find Stripe customer ID.")
        }

        const customerId = subData.stripe_customer_id
        const customer = await stripe.customers.retrieve(customerId)

        // 4. Check if customer has a default payment method
        const hasDefaultPaymentMethod = (customer as Stripe.Customer).invoice_settings?.default_payment_method != null

        // 5. Try automatic charge if a payment method exists
        if (hasDefaultPaymentMethod) {
            try {
                await stripe.invoiceItems.create({
                    customer: customerId,
                    pricing: {
                        price: process.env.STRIPE_PRICE_CANCEL_ORDER_FEE
                    },
                    description: `Cancellation Fee for Order ${orderId}`
                })

                const invoice = await stripe.invoices.create({
                    customer: customerId,
                    auto_advance: true,
                    collection_method: 'charge_automatically',
                    description: 'Order Cancellation Fee'
                })

                const paidInvoice = await stripe.invoices.pay(invoice.id)
                
                if (paidInvoice.status === 'paid') {
                    // Update order status to Cancelled immediately
                    await supabaseAdmin
                        .from('orders')
                        .update({ status: 'Cancelled', updated_at: new Date().toISOString() })
                        .eq('order_id', orderId)

                    return NextResponse.json({ success: true })
                }
            } catch (err: any) {
                console.error("Automatic cancellation charge failed, falling back to checkout session:", err.message)
                // Proceed to fallback checkout session
            }
        }

        // 6. Fallback: Create Checkout Session for the cancellation fee
        const session = await stripe.checkout.sessions.create({
            customer: customerId,
            mode: 'payment',
            line_items: [{
                price: process.env.STRIPE_PRICE_CANCEL_ORDER_FEE,
                quantity: 1,
            }],
            success_url: mobileCheckoutReturnUrl(returnUrl, 'requests', 'success') || `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?cancel_success=true&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: mobileCheckoutReturnUrl(returnUrl, 'requests', 'cancelled') || `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?cancel_error=true`,
            metadata: {
                type: 'cancel_delivery_request',
                order_id: orderId
            }
        })

        return NextResponse.json({ requiresCheckout: true, url: session.url })

    } catch (error: any) {
        console.error('Cancel Delivery Request Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
