import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'crypto'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-06-24.dahlia',
})

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    try {
        const body = await request.json()
        const { userId, stripeSubscriptionId, newItems, smallBoxesAdded, largeBoxesAdded, logistics } = body

        // 1. Fetch the existing Stripe Subscription so we can delete the old items
        const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId)

        // Stripe requires us to pass the specific IDs of the old items we want to delete
        const itemsToUpdate: any[] = []

        // Mark all existing items for deletion
        subscription.items.data.forEach(item => {
            itemsToUpdate.push({ id: item.id, deleted: true })
        })

        // Add the brand new Grand Total items
        newItems.forEach((newItem: any) => {
            itemsToUpdate.push({ price: newItem.priceId, quantity: newItem.quantity })
        })

        // 2. Tell Stripe to perform the swap and charge the prorated amount immediately
        await stripe.subscriptions.update(stripeSubscriptionId, {
            items: itemsToUpdate,
            proration_behavior: 'always_invoice', // This instantly generates an invoice and charges their card!
        })

        // 3. Update the Supabase Subscriptions Table
        // (We do this here directly, bypassing the webhook, because it's an instant synchronous action)
        const { data: existingSub } = await supabaseAdmin
            .from('subscriptions')
            .select('*')
            .eq('user_id', userId)
            .single()

        await supabaseAdmin
            .from('subscriptions')
            .update({
                number_of_small_boxes: existingSub.number_of_small_boxes + smallBoxesAdded,
                number_of_large_boxes: existingSub.number_of_large_boxes + largeBoxesAdded,
                updated_at: new Date().toISOString()
            })
            .eq('user_id', userId)

        // 4. Log the physical delivery task in the Orders table
        const { data: newOrder, error: orderError } = await supabaseAdmin
            .from('orders')
            .insert([{
                user_id: userId,
                status: 'Waiting for Approval',
                type: 'New Box',
                transport_method: logistics.transportMethod,
                scheduled_date: logistics.scheduledDate,
                scheduled_time: logistics.scheduledTime,
                street: logistics.street || null,
                city: logistics.city || null,
                state: logistics.state || null,
                zip_code: logistics.zip || null,
            }])
            .select('order_id')
            .single()
        if (orderError) throw new Error("Failed to insert order")
        const orderId = newOrder.order_id

        const boxesToInsert = []
        for (let i = 0; i < smallBoxesAdded; i++) {
            const newBoxId = randomUUID()
            boxesToInsert.push({
                box_id: newBoxId,
                user_id: userId,
                subscription_id: existingSub.subscription_id,
                size: 'Small',
                status: 'Empty_Inventory',
                name: 'Small Box ' + (i + 1),
                qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}` // The exact URL the scanner will hit
            })
        }

        for (let i = 0; i < largeBoxesAdded; i++) {
            const newBoxId = randomUUID()
            boxesToInsert.push({
                box_id: newBoxId,
                user_id: userId,
                subscription_id: existingSub.subscription_id,
                size: 'Large',
                status: 'Empty_Inventory',
                name: 'Large Box ' + (i + 1),
                qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}`
            })
        }

        // Bulk insert all boxes at once
        if (boxesToInsert.length > 0) {
            const { error: boxesError } = await supabaseAdmin
                .from('boxes')
                .insert(boxesToInsert)

            if (boxesError) throw Error("Failed to insert boxes: ", { cause: boxesError })

            // Build the join table array
            const orderBoxesToInsert = boxesToInsert.map((box) => ({
                order_id: orderId,
                box_id: box.box_id
            }))

            // Bulk insert the join table relations
            const { error: joinError } = await supabaseAdmin
                .from('order_boxes')
                .insert(orderBoxesToInsert)

            if (joinError) throw Error("Failed to link boxes to order: ", { cause: joinError })
        }

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Upgrade Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}