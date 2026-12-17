import { authenticateRequest, authorizeResource } from '@/utils/requestAuthorization'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { buildBoxItemUpdates, getBoxPriceItems } from '@/utils/boxPricing'
import { countBoxesBySize } from '@/utils/boxSizes'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const { orderId } = await request.json()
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

        // Lugg trips must cancel the crew booking and follow the trip refund rule.
        if (order.fulfillment_provider === 'lugg') {
            return NextResponse.json({ error: 'Please cancel this delivery from your dashboard or contact Fort Lox.' }, { status: 409 })
        }

        const userId = order.user_id

        // 3. Reactivate Stripe subscription if it's a Box Return
        if (order.type === 'Box Return') {
            // Fetch the user's active subscription
            const { data: subData, error: subError } = await supabaseAdmin
                .from('subscriptions')
                .select('stripe_subscription_id')
                .eq('user_id', userId)
                .single()

            if (subError || !subData) throw new Error("Could not find active subscription to reactivate.")

            // Fetch ALL of the user's boxes (they are keeping them all now)
            const { data: allUserBoxes, error: countError } = await supabaseAdmin
                .from('boxes')
                .select('box_id, size')
                .eq('user_id', userId)

            if (countError) throw new Error("Could not verify total box count.")

            const newItems = getBoxPriceItems(countBoxesBySize(allUserBoxes))
            const stripeSub = await stripe.subscriptions.retrieve(subData.stripe_subscription_id)

            const itemsToUpdate = buildBoxItemUpdates(stripeSub.items.data, newItems)

            // Push to Stripe to restore the full plan.
            // proration_behavior: 'none' ensures they aren't charged a proration today
            // cancel_at_period_end: false ensures if it was fully cancelled, it is reactivated
            await stripe.subscriptions.update(subData.stripe_subscription_id, {
                cancel_at_period_end: false,
                items: itemsToUpdate,
                proration_behavior: 'none',
            })

            // Mark the subscription as Active in Supabase
            await supabaseAdmin
                .from('subscriptions')
                .update({
                    status: 'Active',
                    updated_at: new Date().toISOString()
                })
                .eq('user_id', userId)
        }

        // 4. Update the order status to Cancelled
        const { data: cancelledOrder, error: cancelError } = await supabaseAdmin
            .from('orders')
            .update({
                status: 'Cancelled',
                updated_at: new Date().toISOString()
            })
            .eq('order_id', orderId)
            .eq('status', order.status)
            .select('order_id')
            .maybeSingle()

        if (cancelError) throw cancelError
        if (!cancelledOrder) return NextResponse.json({ error: 'This request has changed and can no longer be cancelled. Please refresh your dashboard.' }, { status: 409 })

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Cancel Order Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
