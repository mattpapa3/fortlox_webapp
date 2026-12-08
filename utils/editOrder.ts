import { authorizeBoxes } from './requestAuthorization'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE, findBoxesInActiveOrders } from './activeOrderBoxes'
import { mobileCheckoutReturnUrl } from './mobileCheckoutReturnUrl'
import { isDeliveryEnabled } from './lugg/config'

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function editOrder(body: any, trustedWebhook = false) {
    try {
        const { orderId, logistics, selectedBoxes, returnUrl } = body
        const isWebhook = trustedWebhook

        const { data: currentOrder, error: lookupError } = await supabaseAdmin.from('orders').select('*').eq('order_id', orderId).single()
        if (lookupError || !currentOrder) return NextResponse.json({ error: 'Request not found.' }, { status: 404 })
        // Lugg trips are priced and booked with the crew; changing them here would desync Lugg.
        if (currentOrder.fulfillment_provider === 'lugg') {
            return NextResponse.json({ error: 'To change a Fort Lox delivery, cancel it and book a new time.' }, { status: 409 })
        }
        if (isDeliveryEnabled() && logistics?.transportMethod === 'Fort Lox' && currentOrder.transport_method !== 'Fort Lox') {
            return NextResponse.json({ error: 'To switch to Fort Lox delivery, cancel this request and book delivery instead.' }, { status: 409 })
        }
        const userId = currentOrder.user_id
        if (['Completed', 'Cancelled', 'In Transit', 'Delivered', 'Stored'].includes(currentOrder.status)) {
            return NextResponse.json({ error: 'This request can no longer be edited. Please refresh your dashboard.' }, { status: 409 })
        }

        if (selectedBoxes && Array.isArray(selectedBoxes) && selectedBoxes.length > 0) {
            const ownerId = userId
            if (ownerId) {
                const boxesInActiveOrders = await findBoxesInActiveOrders(
                    supabaseAdmin,
                    ownerId,
                    selectedBoxes,
                    orderId
                )
                if (boxesInActiveOrders.length > 0) {
                    return NextResponse.json({ error: BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE }, { status: 409 })
                }
            }
        }

        if (selectedBoxes !== undefined) {
            const boxError = await authorizeBoxes(supabaseAdmin, currentOrder.user_id, selectedBoxes)
            if (boxError) return boxError
        }

        // If not from webhook, we need to check if a fee is required
        if (!isWebhook && logistics.transportMethod === 'Fort Lox') {
            const { data: order } = await supabaseAdmin.from('orders').select('transport_method, user_id').eq('order_id', orderId).single()
            if (order && order.transport_method === 'Customer') {
                const customerId = userId || order.user_id
                const { data: sub } = await supabaseAdmin.from('subscriptions').select('delivery_add_on, stripe_customer_id').eq('user_id', customerId).single()
                
                if (sub && !sub.delivery_add_on) {
                    const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY)
                    
                    const sessionConfig: any = {
                        payment_method_types: ['card'],
                        mode: 'payment',
                        customer: sub.stripe_customer_id,
                        line_items: [{
                            price: process.env.STRIPE_PRICE_DELIVERY_FEE_ONE_OFF,
                            quantity: 1,
                        }],
                        success_url: mobileCheckoutReturnUrl(returnUrl, 'requests', 'success') || `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?edit_success=true&session_id={CHECKOUT_SESSION_ID}`,
                        cancel_url: mobileCheckoutReturnUrl(returnUrl, 'requests', 'cancelled') || `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard`,
                        metadata: {
                            type: 'edit_fee',
                            orderId,
                            logistics: JSON.stringify(logistics),
                            selectedBoxes: JSON.stringify(selectedBoxes || []),
                            userId: customerId
                        }
                    }
                    
                    const session = await stripe.checkout.sessions.create(sessionConfig)
                    return NextResponse.json({ requiresCheckout: true, url: session.url })
                }
            }
        }

        // 1. Update the Order Details
        const { data: updatedOrder, error: orderError } = await supabaseAdmin
            .from('orders')
            .update({
                transport_method: logistics.transportMethod,
                scheduled_date: logistics.scheduledDate,
                scheduled_time: logistics.scheduledTime,
                street: logistics.transportMethod === 'Fort Lox' ? logistics.street : null,
                city: logistics.transportMethod === 'Fort Lox' ? logistics.city : null,
                state: logistics.transportMethod === 'Fort Lox' ? logistics.state : null,
                zip_code: logistics.transportMethod === 'Fort Lox' ? logistics.zip : null,
                signature_required: logistics.transportMethod === 'Fort Lox' ? logistics.signatureRequired : null,
                pickup_name: logistics.pickupName || null,
                updated_at: new Date().toISOString()
            })
            .eq('order_id', orderId)
            .eq('status', currentOrder.status)
            .select('order_id')
            .maybeSingle()

        if (orderError) throw new Error("Failed to update order logistics")
        if (!updatedOrder) return NextResponse.json({ error: 'This request has changed and can no longer be edited. Please refresh your dashboard.' }, { status: 409 })

        // 2. Only modify boxes if this IS NOT a "New Box" order
        if (selectedBoxes && Array.isArray(selectedBoxes)) {
            // Remove existing box links
            await supabaseAdmin
                .from('order_boxes')
                .delete()
                .eq('order_id', orderId)

            // Insert the newly selected box links
            if (selectedBoxes.length > 0) {
                const orderBoxesToInsert = selectedBoxes.map((boxId: string) => ({
                    order_id: orderId,
                    box_id: boxId
                }))

                const { error: joinError } = await supabaseAdmin
                    .from('order_boxes')
                    .insert(orderBoxesToInsert)

                if (joinError) throw new Error("Failed to update order boxes")
            }
        }

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Edit Order Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
