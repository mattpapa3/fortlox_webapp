import { authenticateRequest, authorizeCustomer, authorizeBoxes } from '@/utils/requestAuthorization'
import { NextResponse } from 'next/server'
import { notifyAppointment } from '@/utils/appointmentEmails'
import { createClient } from '@supabase/supabase-js'

import Stripe from 'stripe'
import { BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE, findBoxesInActiveOrders } from '../../../utils/activeOrderBoxes'
import { mobileCheckoutReturnUrl } from '@/utils/mobileCheckoutReturnUrl'
import { isDeliveryEnabled } from '@/utils/lugg/config'

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const body = await request.json()
        const { userId, requestType, selectedBoxes, logistics, returnUrl } = body
        const accessError = await authorizeCustomer(supabaseAdmin, auth.user!, userId)
        if (accessError) return accessError
        // With delivery on, Fort Lox trips are quoted and booked through /api/lugg (live price, crew booking).
        if (isDeliveryEnabled() && logistics?.transportMethod === 'Fort Lox') {
            return NextResponse.json({ error: 'Please refresh the page to book Fort Lox delivery.' }, { status: 409 })
        }
        const boxIds = Array.isArray(selectedBoxes)
            ? selectedBoxes.filter((boxId: unknown): boxId is string => typeof boxId === 'string' && boxId.length > 0)
            : []

        if (!userId || boxIds.length === 0) {
            return NextResponse.json({ error: 'Please select at least one box.' }, { status: 400 })
        }

        const boxError = await authorizeBoxes(supabaseAdmin, userId, selectedBoxes)
        if (boxError) return boxError

        const boxesInActiveOrders = await findBoxesInActiveOrders(supabaseAdmin, userId, boxIds)
        if (boxesInActiveOrders.length > 0) {
            return NextResponse.json({ error: BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE }, { status: 409 })
        }

        // 1. Fetch Subscription Data
        const { data: subData, error: subError } = await supabaseAdmin
            .from('subscriptions')
            .select('delivery_add_on, stripe_customer_id')
            .eq('user_id', userId)
            .single()

        if (subError) throw new Error("Could not verify subscription status")

        // 1.5 Update Profile Address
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

        // 2. Handle Delivery Fee for Retrievals without Add-On
        if ((requestType === 'Customer Retrieval' || requestType === 'Fort Lox Retrieval') && logistics.transportMethod === 'Fort Lox' && !subData.delivery_add_on) {
            const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })
            
            const session = await stripe.checkout.sessions.create({
                customer: subData.stripe_customer_id,
                payment_method_types: ['card'],
                mode: 'payment',
                line_items: [{
                    price: process.env.STRIPE_PRICE_DELIVERY_FEE_ONE_OFF,
                    quantity: 1,
                }],
                success_url: mobileCheckoutReturnUrl(returnUrl, 'requests', 'success') || `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?delivery_fee_paid=true`,
                cancel_url: mobileCheckoutReturnUrl(returnUrl, 'requests', 'cancelled') || `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?delivery_fee_canceled=true`,
                metadata: {
                    type: 'delivery_fee',
                    user_id: userId,
                    order_type: requestType,
                    transport_method: logistics.transportMethod,
                    scheduled_date: logistics.scheduledDate,
                    scheduled_time: logistics.scheduledTime,
                    street: logistics.street || '',
                    city: logistics.city || '',
                    state: logistics.state || '',
                    zip_code: logistics.zip || '',
                    signature_required: logistics.signatureRequired ? 'true' : 'false',
                    selected_boxes: selectedBoxes.join(','),
                    pickup_name: logistics.pickupName || ''
                }
            })

            return NextResponse.json({ requiresCheckout: true, url: session.url })
        }

        // 3. Free Request -> Insert the Order and get the ID back
        const { data: newOrder, error: orderError } = await supabaseAdmin
            .from('orders')
            .insert([{
                user_id: userId,
                status: 'Waiting for Approval',
                type: requestType,
                transport_method: logistics.transportMethod,
                scheduled_date: logistics.scheduledDate,
                scheduled_time: logistics.scheduledTime,
                street: logistics.street || null,
                city: logistics.city || null,
                state: logistics.state || null,
                zip_code: logistics.zip || null,
                signature_required: logistics.signatureRequired ? true : false,
                pickup_name: logistics.pickupName || null,
            }])
            .select('order_id')
            .single()

        if (orderError) throw orderError

        // 2. Build the Join Table Array
        const orderBoxesToInsert = selectedBoxes.map((boxId: string) => ({
            order_id: newOrder.order_id,
            box_id: boxId
        }))

        // 3. Bulk Insert into order_boxes
        const { error: joinError } = await supabaseAdmin
            .from('order_boxes')
            .insert(orderBoxesToInsert)

        if (joinError) throw new Error("Failed to insert order_boxes")

        await notifyAppointment(supabaseAdmin, newOrder.order_id)

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Request Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
