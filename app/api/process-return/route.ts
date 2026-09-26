import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE, findBoxesInActiveOrders } from '../../../utils/activeOrderBoxes'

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
        const body = await request.json()
        const { userId, selectedBoxes, logistics, sessionId } = body

        if (!userId || !selectedBoxes || selectedBoxes.length === 0) {
            throw new Error("Missing required data.")
        }

        // --- SECURITY CHECK ---
        if (sessionId) {
            // 1. Verify the checkout session was actually paid
            const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId)
            if (checkoutSession.payment_status !== 'paid') {
                throw new Error("Unauthorized: Payment was not completed.")
            }
        } else {
            // 2. If no session ID, make sure their account isn't locked!
            const { data: subData } = await supabaseAdmin
                .from('subscriptions')
                .select('stripe_subscription_id, status')
                .eq('user_id', userId)
                .single()

            if (subData?.status === 'Past Due') {
                // Double check stripe to be absolutely sure the webhook isn't just delayed
                const invoices = await stripe.invoices.list({
                    subscription: subData.stripe_subscription_id,
                    status: 'open'
                })
                if (invoices.data.length > 0) {
                    throw new Error("Unauthorized: You must settle your balance before processing a return.")
                }
            }
        }
        // ----------------------

        // 0. Process Empty Inventory Boxes immediately
        const emptyBoxes = selectedBoxes.filter((b: any) => b.status === 'Empty_Inventory')
        if (emptyBoxes.length > 0) {
            const emptyBoxIds = emptyBoxes.map((b: any) => b.box_id)

            // Unassign from customer
            await supabaseAdmin
                .from('boxes')
                .update({
                    user_id: null,
                    customer_name: null,
                    updated_at: new Date().toISOString()
                })
                .in('box_id', emptyBoxIds)

            // Update local subscription numbers
            const small_boxes = emptyBoxes.filter((b: any) => b.size === 'Small').length
            const large_boxes = emptyBoxes.filter((b: any) => b.size === 'Large').length

            const { data: subscription } = await supabaseAdmin
                .from('subscriptions')
                .select('number_of_large_boxes, number_of_small_boxes')
                .eq('user_id', userId)
                .single()

            if (subscription) {
                const newLarge = Math.max(0, (subscription.number_of_large_boxes || 0) - large_boxes)
                const newSmall = Math.max(0, (subscription.number_of_small_boxes || 0) - small_boxes)


                // If subscription is totally empty, cancel all pending orders for this user
                if (newLarge === 0 && newSmall === 0) {
                    await supabaseAdmin
                        .from('orders')
                        .update({
                            status: 'Cancelled',
                            updated_at: new Date().toISOString()
                        })
                        .eq('user_id', userId)
                        .not('status', 'in', '("Completed","Cancelled","In Transit")')

                    await supabaseAdmin
                        .from('subscriptions')
                        .update({
                            number_of_large_boxes: newLarge,
                            number_of_small_boxes: newSmall
                        })
                        .eq('user_id', userId)
                }
            }

            // 3. Remove these boxes from any pending orders
            const { data: orderBoxesToCheck } = await supabaseAdmin
                .from('order_boxes')
                .select(`
                    order_id,
                    box_id,
                    orders ( status )
                `)
                .in('box_id', emptyBoxIds)

            if (orderBoxesToCheck && orderBoxesToCheck.length > 0) {
                const excludedStatuses = ['Completed', 'Cancelled', 'In Transit']

                const orderBoxesToDelete = orderBoxesToCheck.filter((ob: any) => {
                    // Check if orders exists and status is not in the excluded list
                    return ob.orders && !excludedStatuses.includes(ob.orders.status)
                })

                if (orderBoxesToDelete.length > 0) {
                    // Delete the specific order_boxes safely
                    for (const ob of orderBoxesToDelete) {
                        await supabaseAdmin
                            .from('order_boxes')
                            .delete()
                            .match({ order_id: ob.order_id, box_id: ob.box_id })
                    }

                    // Check if affected orders are now empty
                    const affectedOrderIds = [...new Set(orderBoxesToDelete.map((ob: any) => ob.order_id))]

                    for (const orderId of affectedOrderIds) {
                        const { count } = await supabaseAdmin
                            .from('order_boxes')
                            .select('*', { count: 'exact', head: true })
                            .eq('order_id', orderId)

                        // If the order has no boxes left, cancel it!
                        if (count === 0) {
                            await supabaseAdmin
                                .from('orders')
                                .update({ status: 'Cancelled', updated_at: new Date().toISOString() })
                                .eq('order_id', orderId)
                        }
                    }
                }
            }
        }

        const boxesForNewOrders = selectedBoxes
            .filter((box: any) => box.status !== 'Empty_Inventory')
            .map((box: any) => box?.box_id)
            .filter((boxId: unknown): boxId is string => typeof boxId === 'string' && boxId.length > 0)
        const boxesInActiveOrders = await findBoxesInActiveOrders(supabaseAdmin, userId, boxesForNewOrders)
        if (boxesInActiveOrders.length > 0) {
            return NextResponse.json({ error: BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE }, { status: 409 })
        }

        // 1. Fetch current subscription data
        const { data: subData, error: subError } = await supabaseAdmin
            .from('subscriptions')
            .select('stripe_subscription_id')
            .eq('user_id', userId)
            .single()

        if (subError || !subData) throw new Error("Could not find active subscription.")

        // 3. Create the Orders in Supabase
        let retrievalOrderId = null
        let intakeOrderId = null

        // A. Create Retrieval Order (if boxes are currently in the warehouse)
        if (logistics.retrievalDate) {
            const retMethod = logistics.retrievalTransportMethod || logistics.transportMethod || 'Fort Lox';
            const isRetFortLox = retMethod === 'Fort Lox';
            const { data: retrievalOrder, error: retrievalError } = await supabaseAdmin
                .from('orders')
                .insert([{
                    user_id: userId,
                    type: 'Customer Retrieval', // Specific identifier for the admin
                    status: 'Waiting for Approval',
                    transport_method: isRetFortLox ? 'Fort Lox' : 'Customer',
                    scheduled_date: logistics.retrievalDate,
                    scheduled_time: logistics.retrievalTime,
                    street: isRetFortLox ? logistics.street : null,
                    city: isRetFortLox ? logistics.city : null,
                    state: isRetFortLox ? logistics.state : null,
                    zip_code: isRetFortLox ? logistics.zip : null,
                    signature_required: logistics.signatureRequired ? true : false,
                    pickup_name: logistics.retrievalPickupName || null,
                }])
                .select('order_id')
                .single()

            if (retrievalError) throw new Error("Failed to create retrieval order.")
            retrievalOrderId = retrievalOrder.order_id
        }


        if (logistics.intakeDate) {
            // B. Create Intake Order
            const inMethod = logistics.intakeTransportMethod || logistics.transportMethod || 'Fort Lox';
            const isInFortLox = inMethod === 'Fort Lox';
            const { data: intakeOrder, error: intakeError } = await supabaseAdmin
                .from('orders')
                .insert([{
                    user_id: userId,
                    type: 'Box Return',
                    status: 'Waiting for Approval',
                    transport_method: isInFortLox ? 'Fort Lox' : 'Customer',
                    scheduled_date: logistics.intakeDate,
                    scheduled_time: logistics.intakeTime,
                    street: isInFortLox ? logistics.street : null,
                    city: isInFortLox ? logistics.city : null,
                    state: isInFortLox ? logistics.state : null,
                    zip_code: isInFortLox ? logistics.zip : null,
                    signature_required: logistics.signatureRequired ? true : false,
                }])
                .select('order_id')
                .single()

            if (intakeError) throw new Error("Failed to create return order.")
            intakeOrderId = intakeOrder.order_id
        }

        // 4. Link the Boxes to the Orders
        const orderBoxesToInsert = []
        for (const box of selectedBoxes) {
            if (retrievalOrderId && box.status === 'In Storage') orderBoxesToInsert.push({ order_id: retrievalOrderId, box_id: box.box_id })
            if (intakeOrderId) orderBoxesToInsert.push({ order_id: intakeOrderId, box_id: box.box_id })
        }

        if (intakeOrderId) {
            const { error: joinError } = await supabaseAdmin
                .from('order_boxes')
                .insert(orderBoxesToInsert)

            if (joinError) throw new Error("Failed to link boxes to return orders.")
        }

        // 5. Check how many total boxes the user currently owns
        const { data: allUserBoxes, error: countError } = await supabaseAdmin
            .from('boxes')
            .select('box_id, size')
            .eq('user_id', userId)

        if (countError) throw new Error("Could not verify total box count.")

        const totalBoxesCount = allUserBoxes.length
        const isFullCancellation = selectedBoxes.length >= totalBoxesCount

        if (isFullCancellation) {
            // FULL CANCELLATION: Terminate at the end of the month
            await stripe.subscriptions.update(subData.stripe_subscription_id, {
                cancel_at_period_end: true
            })

            await supabaseAdmin
                .from('subscriptions')
                .update({
                    status: 'Cancelled',
                    updated_at: new Date().toISOString()
                })
                .eq('user_id', userId)

        } else {
            // --- PARTIAL DOWNGRADE

            // 1. Identify exactly which boxes the user is KEEPING
            const selectedBoxIds = selectedBoxes.map((b: any) => b.box_id)
            const keepingBoxes = allUserBoxes.filter(box => !selectedBoxIds.includes(box.box_id))

            const newItems = calculatePricingLogic(keepingBoxes)

            const itemsToUpdate: any[] = []

            const stripeSub = await stripe.subscriptions.retrieve(subData.stripe_subscription_id)

            const oldItems = stripeSub.items.data;
            const newItemsList = [...newItems];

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

            // 5. Push to Stripe with NO PRORATION
            await stripe.subscriptions.update(subData.stripe_subscription_id, {
                items: itemsToUpdate,
                proration_behavior: 'none', // CRITICAL: Changes the subscription blueprint for next month without triggering a refund today!
            })

            // Note: We leave the Supabase subscription status as 'Active' because they are still paying!
        }

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Process Return Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}