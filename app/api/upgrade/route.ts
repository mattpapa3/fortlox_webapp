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
        const { userId, stripeSubscriptionId, newItems, smallBoxesAdded, largeBoxesAdded, logistics, deliveryAddOn } = body

        // Fetch the existing Supabase Subscription so we can get the customer ID and update it later
        const { data: existingSub } = await supabaseAdmin
            .from('subscriptions')
            .select('*')
            .eq('user_id', userId)
            .single()

        // 0.5 Update Profile Address
        if (logistics && logistics.street) {
            await supabaseAdmin
                .from('profiles')
                .update({
                    address: logistics.street,
                    city: logistics.city,
                    state: logistics.state,
                    zip: logistics.zip
                })
                .eq('user_id', userId)
        }

        // 1. Process Delivery Add-On if requested
        if (deliveryAddOn) {
            // Add the recurring add-on to the subscription without prorating it for the current month
            await stripe.subscriptions.update(stripeSubscriptionId, {
                items: [{ price: process.env.NEXT_PUBLIC_STRIPE_PRICE_DELIVERY_ADD_ON_RECURRING, quantity: 1 }],
                proration_behavior: 'none',
            });

            // Create a pending one-off invoice item for $25 to cover the current month immediately.
            // Note: This does NOT charge the customer yet. It just stages the charge on their account.
            // It will be captured and billed by the next invoice that gets created.
            await stripe.invoiceItems.create({
                customer: existingSub.stripe_customer_id,
                pricing: {
                    price: process.env.STRIPE_PRICE_DELIVERY_FEE_ONE_OFF,
                }
            });
        }

        // 2. Process Box Upgrades if any
        if (smallBoxesAdded > 0 || largeBoxesAdded > 0) {
            const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId)
            const itemsToUpdate: any[] = []

            // Mark all existing BOX items for deletion (we assume the add-on is completely new and not in this old list since we just added it, wait - if we just added it, it IS in the subscription now. So we must ONLY delete the box items, not the add-on. Actually, the easiest way is to filter out the add-on price)
            subscription.items.data.forEach(item => {
                if (item.price.id !== process.env.NEXT_PUBLIC_STRIPE_PRICE_DELIVERY_ADD_ON_RECURRING) {
                    itemsToUpdate.push({ id: item.id, deleted: true })
                }
            })

            // Add the brand new Grand Total items
            newItems.forEach((newItem: any) => {
                itemsToUpdate.push({ price: newItem.priceId, quantity: newItem.quantity })
            })

            // Tell Stripe to perform the swap and charge the prorated amount immediately.
            // Because we use 'always_invoice', Stripe generates an invoice right now.
            // This invoice will automatically sweep up the pending $25 invoiceItem we staged above and charge it all together!
            await stripe.subscriptions.update(stripeSubscriptionId, {
                items: itemsToUpdate,
                proration_behavior: 'always_invoice', 
            })
        } else if (deliveryAddOn) {
            // If they didn't add boxes (so the 'always_invoice' above didn't run), we need to manually generate an invoice
            // to sweep up and charge that pending $25 invoiceItem we staged in step 1.
            const invoice = await stripe.invoices.create({
                customer: existingSub.stripe_customer_id,
                auto_advance: true,
                collection_method: 'charge_automatically',
                description: 'Delivery Add-On Initial Fee'
            });
            await stripe.invoices.pay(invoice.id);
        }

        // 3. Update the Supabase Subscriptions Table
        await supabaseAdmin
            .from('subscriptions')
            .update({
                number_of_small_boxes: existingSub.number_of_small_boxes + smallBoxesAdded,
                number_of_large_boxes: existingSub.number_of_large_boxes + largeBoxesAdded,
                delivery_add_on: deliveryAddOn ? true : existingSub.delivery_add_on,
                updated_at: new Date().toISOString()
            })
            .eq('user_id', userId)

        // 4. Log the physical delivery task in the Orders table ONLY if boxes were ordered
        if (smallBoxesAdded > 0 || largeBoxesAdded > 0) {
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
                signature_required: logistics.signatureRequired ? true : false,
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
                customer_name: 'Box ' + (i + 1),
                admin_name: 'Box ' + (i + 1),
                qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}` // The exact URL the scanner will hit
            })
        }

        /*
        for (let i = 0; i < largeBoxesAdded; i++) {
            const newBoxId = randomUUID()
            boxesToInsert.push({
                box_id: newBoxId,
                user_id: userId,
                subscription_id: existingSub.subscription_id,
                size: 'Large',
                status: 'Empty_Inventory',
                customer_name: 'Large Box ' + (i + 1),
                admin_name: 'Large Box ' + (i + 1),
                qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}`
            })
        }
        */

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
        } // end of if boxes added

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Upgrade Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}