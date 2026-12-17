import { NextResponse } from 'next/server'
import { notifyAppointment } from '@/utils/appointmentEmails'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { buildBoxItemUpdates, getBoxPriceItems } from '@/utils/boxPricing'
import { countBoxesBySize, remainingSubscriptionCounts } from '@/utils/boxSizes'
import { BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE, findBoxesInActiveOrders } from './activeOrderBoxes'
import { isDeliveryEnabled } from './lugg/config'
import type { LuggTrip } from './lugg/store'
import { isTimeSlotPast } from './time'
import { PICKUP_TIME_SLOTS } from './pickupTimes'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

function bookedOrder(trip?: LuggTrip) {
    if (!trip) return {}
    const { street, unit, city, state, zip } = trip.address
    return {
        order_id: trip.id, status: 'Scheduled', transport_method: 'Fort Lox', fulfillment_provider: 'lugg',
        street: [street, unit].filter(Boolean).join(', '), city, state, zip_code: zip, signature_required: false,
    }
}

export function validAppointment(date: string, time: string, lugg: boolean) {
    return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
        && new Date(date).toISOString().slice(0, 10) === date && typeof time === 'string'
        && (lugg || PICKUP_TIME_SLOTS.includes(time.slice(0, 5)) && /^\d\d:\d\d(:00)?$/.test(time))
        && !isTimeSlotPast(date, time)
}

// Only the server's coordinated Lugg booking can supply confirmed trips.
export async function processReturn(body: any, trips: LuggTrip[] = []) {
    try {
        const { userId, selectedBoxes: requestedBoxes, logistics, sessionId } = body
        const delivery = trips.find(t => t.orderType === 'Customer Retrieval')
        const collection = trips.find(t => t.orderType === 'Box Return')
        // "Fort Lox handles it": a Lugg crew collects the boxes (delivering stored ones first). The customer books
        // and pays for each trip in the app, so the return waits here with no date until the pickup is booked.
        const luggReturn = logistics?.returnMethod === 'Lugg'
        if (luggReturn && !isDeliveryEnabled()) {
            return NextResponse.json({ error: 'Fort Lox pickup is not available yet. Please choose Self Drop Off.' }, { status: 400 })
        }

        if (!userId || !Array.isArray(requestedBoxes) || requestedBoxes.length === 0) {
            throw new Error("Missing required data.")
        }

        // Read ownership, size, and status from the database before changing assignments.
        const selectedBoxIds = [...new Set(requestedBoxes.map((box: any) => box.box_id))]
        const { data: allUserBoxes, error: countError } = await supabaseAdmin
            .from('boxes')
            .select('*')
            .eq('user_id', userId)
        if (countError || !allUserBoxes) throw new Error('Could not verify total box count.')
        const selectedBoxes = allUserBoxes.filter(box => selectedBoxIds.includes(box.box_id))
        if (selectedBoxes.length !== selectedBoxIds.length) {
            return NextResponse.json({ error: 'One or more selected boxes do not belong to this customer.' }, { status: 400 })
        }
        const keepingBoxes = allUserBoxes.filter(box => !selectedBoxIds.includes(box.box_id))
        const isFullCancellation = keepingBoxes.length === 0
        if (!luggReturn && selectedBoxes.some(b => b.status !== 'Empty_Inventory')) {
            const receive = selectedBoxes.some(b => b.status === 'In Storage')
            if (!validAppointment(logistics?.intakeDate, logistics?.intakeTime, !!collection)
                || (receive && !validAppointment(logistics.retrievalDate, logistics.retrievalTime, !!delivery))
                || (!receive && logistics.retrievalDate)) {
                return NextResponse.json({ error: 'Choose valid appointment dates and times.' }, { status: 400 })
            }
            if (receive && logistics.intakeDate <= logistics.retrievalDate) {
                return NextResponse.json({ error: 'Return must be on a later date than receipt.' }, { status: 400 })
            }
        }

        // --- SECURITY CHECK ---
        if (sessionId) {
            // 1. Verify the checkout session was actually paid
            const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId)
            if (checkoutSession.payment_status !== 'paid' || checkoutSession.metadata?.userId !== userId || checkoutSession.metadata?.type !== 'cancellation_fee') {
                return NextResponse.json({ error: 'This payment does not authorize this return.' }, { status: 403 })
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

        const boxesForNewOrders = selectedBoxes
            .filter((box: any) => box.status !== 'Empty_Inventory')
            .map((box: any) => box?.box_id)
            .filter((boxId: unknown): boxId is string => typeof boxId === 'string' && boxId.length > 0)
        const boxesInActiveOrders = await findBoxesInActiveOrders(supabaseAdmin, userId, boxesForNewOrders)
        if (boxesInActiveOrders.length > 0) {
            return NextResponse.json({ error: BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE }, { status: 409 })
        }

        // 0. Process Empty Inventory Boxes immediately
        const emptyBoxes = selectedBoxes.filter((b: any) => b.status === 'Empty_Inventory')
        if (emptyBoxes.length > 0) {
            const emptyBoxIds = emptyBoxes.map((b: any) => b.box_id)
            // Newly purchased boxes remain empty inventory until their delivery completes.
            // Do not unassign them while a crew is still responsible for the order.
            if (isDeliveryEnabled()) {
                const { data: deliveries, error: deliveryError } = await supabaseAdmin.from('order_boxes')
                    .select('box_id, orders!inner(fulfillment_provider, status)').in('box_id', emptyBoxIds)
                    .eq('orders.fulfillment_provider', 'lugg').not('orders.status', 'in', '("Completed","Cancelled")')
                if (deliveryError) throw new Error('Could not check active deliveries.')
                if (deliveries?.length) return NextResponse.json({ error: 'Please finish or cancel the active box delivery first.' }, { status: 409 })
            }

            // Unassign from customer
            await supabaseAdmin
                .from('boxes')
                .update({
                    user_id: null,
                    subscription_id: null,
                    customer_name: null,
                    updated_at: new Date().toISOString()
                })
                .in('box_id', emptyBoxIds)

            const { data: subscription, error: subscriptionError } = await supabaseAdmin
                .from('subscriptions')
                .select('number_of_small_boxes, number_of_medium_boxes, number_of_large_boxes, number_of_extra_large_boxes')
                .eq('user_id', userId)
                .single()
            if (subscriptionError || !subscription) throw new Error('Could not update subscription quantities.')
            const remaining = remainingSubscriptionCounts(subscription, emptyBoxes)
            const { error: quantitiesError } = await supabaseAdmin
                .from('subscriptions')
                .update({ ...remaining, updated_at: new Date().toISOString() })
                .eq('user_id', userId)
            if (quantitiesError) throw quantitiesError
            if (Object.values(remaining).every(quantity => quantity === 0)) {
                await supabaseAdmin
                    .from('orders')
                    .update({ status: 'Cancelled', updated_at: new Date().toISOString() })
                    .eq('user_id', userId)
                    .not('status', 'in', '("Completed","Cancelled","In Transit")')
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
        if (!luggReturn && logistics.retrievalDate) {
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
                    ...bookedOrder(delivery),
                }])
                .select('order_id')
                .single()

            if (retrievalError) throw new Error("Failed to create retrieval order.")
            retrievalOrderId = retrievalOrder.order_id
        }


        const returningBoxes = selectedBoxes.filter((box: any) => box.status !== 'Empty_Inventory')
        if (luggReturn && returningBoxes.length > 0) {
            const { data: intakeOrder, error: intakeError } = await supabaseAdmin
                .from('orders')
                .insert([{
                    user_id: userId,
                    type: 'Box Return',
                    status: 'Waiting for Approval',
                    transport_method: 'Fort Lox',
                    fulfillment_provider: 'lugg',
                    signature_required: false,
                }])
                .select('order_id')
                .single()
            if (intakeError) throw new Error("Failed to create return order.")
            intakeOrderId = intakeOrder.order_id
        } else if (!luggReturn && logistics.intakeDate) {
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
                    ...bookedOrder(collection),
                }])
                .select('order_id')
                .single()

            if (intakeError) throw new Error("Failed to create return order.")
            intakeOrderId = intakeOrder.order_id
        }

        // 4. Link the Boxes to the Orders
        const orderBoxesToInsert = []
        for (const box of selectedBoxes.filter(box => box.status !== 'Empty_Inventory')) {
            if (retrievalOrderId && box.status === 'In Storage') orderBoxesToInsert.push({ order_id: retrievalOrderId, box_id: box.box_id })
            if (intakeOrderId) orderBoxesToInsert.push({ order_id: intakeOrderId, box_id: box.box_id })
        }

        if (orderBoxesToInsert.length > 0) {
            const { error: joinError } = await supabaseAdmin
                .from('order_boxes')
                .insert(orderBoxesToInsert)

            if (joinError) throw new Error("Failed to link boxes to return orders.")
        }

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

            const newItems = getBoxPriceItems(countBoxesBySize(keepingBoxes))

            const stripeSub = await stripe.subscriptions.retrieve(subData.stripe_subscription_id)
            const itemsToUpdate = buildBoxItemUpdates(stripeSub.items.data, newItems)

            // 5. Push to Stripe with NO PRORATION
            await stripe.subscriptions.update(subData.stripe_subscription_id, {
                items: itemsToUpdate,
                proration_behavior: 'none', // CRITICAL: Changes the subscription blueprint for next month without triggering a refund today!
            })

            // Note: We leave the Supabase subscription status as 'Active' because they are still paying!
        }

        if (retrievalOrderId && !delivery) await notifyAppointment(supabaseAdmin, retrievalOrderId)
        // A Lugg return has no appointment yet; the booking sends its own emails.
        if (intakeOrderId && !luggReturn && !collection) await notifyAppointment(supabaseAdmin, intakeOrderId)
        return NextResponse.json({
            success: true,
            ...(luggReturn ? {
                returnOrderId: intakeOrderId,
                // The app books these next: stored boxes are delivered first, then everything is picked up.
                deliverFirst: returningBoxes.filter((box: any) => box.status === 'In Storage').map((box: any) => box.box_id),
                pickUp: returningBoxes.map((box: any) => box.box_id),
            } : {}),
        })

    } catch (error: any) {
        console.error('Process Return Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
