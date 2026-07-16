import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const calculatePricingLogic = (boxes: any[]) => {

    let small = 0;
    let large = 0;

    // 1. Count the boxes
    boxes.forEach((box: any) => {
        if (box.size === 'Small') small++
        if (box.size === 'Large') large++
    })

    let items: any[] = []

    if (small == 3 && large == 0) {
        items.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_3_SMALL, quantity: 1 })
    }
    else if (small == 6 && large == 0) {
        items.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_6_SMALL, quantity: 1 })
    }
    else if (small == 12 && large == 0) {
        items.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_12_SMALL, quantity: 1 })
    }
    else if (small > 0) {
        items.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_SMALL_BOX, quantity: small })
    }

    if (large == 3 && small == 0) {
        items.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_3_LARGE, quantity: 1 })
    }
    else if (large == 6 && small == 0) {
        items.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_6_LARGE, quantity: 1 })
    }
    else if (large == 12 && small == 0) {
        items.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_12_LARGE, quantity: 1 })
    }
    else if (large > 0) {
        items.push({
            priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_LARGE_BOX,
            quantity: large
        })
    }

    return items
}

export async function POST(request: Request) {
    try {
        const { orderId } = await request.json()
        if (!orderId) throw new Error("Missing orderId")

        // 1. Fetch the order details
        const { data: order, error: orderError } = await supabaseAdmin
            .from('orders')
            .select('*')
            .eq('order_id', orderId)
            .single()

        if (orderError || !order) throw new Error("Order not found")

        // 2. Prevent cancelling if not allowed
        if (['In Transit', 'Completed', 'Cancelled'].includes(order.status)) {
            throw new Error("You cannot cancel an order that is already in transit or completed.")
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

            const newItems = calculatePricingLogic(allUserBoxes)
            const stripeSub = await stripe.subscriptions.retrieve(subData.stripe_subscription_id)

            const oldItems = stripeSub.items.data;
            const newItemsList = [...newItems];
            const itemsToUpdate: any[] = [];

            oldItems.forEach(oldItem => {
                if (newItemsList.length > 0) {
                    const newItem = newItemsList.shift();
                    itemsToUpdate.push({
                        id: oldItem.id,
                        price: newItem.priceId,
                        quantity: newItem.quantity
                    });
                } else {
                    itemsToUpdate.push({
                        id: oldItem.id,
                        deleted: true
                    });
                }
            });

            newItemsList.forEach((newItem: any) => {
                itemsToUpdate.push({
                    price: newItem.priceId,
                    quantity: newItem.quantity
                });
            });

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
        const { error: cancelError } = await supabaseAdmin
            .from('orders')
            .update({
                status: 'Cancelled',
                updated_at: new Date().toISOString()
            })
            .eq('order_id', orderId)

        if (cancelError) throw cancelError

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Cancel Order Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
