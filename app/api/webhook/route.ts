import { processReturn } from '@/utils/processReturn'
import { confirmReturn } from '@/utils/lugg/returnWizard'
import { editOrder } from '@/utils/editOrder'
import { NextResponse } from 'next/server'
import { notifyAppointment } from '@/utils/appointmentEmails'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { fulfillBoxSubscription } from '@/utils/fulfillBoxSubscription'
import { findBoxesInActiveOrders } from '../../../utils/activeOrderBoxes'
import { getLuggRuntime, luggAvailable } from '@/utils/lugg/runtime'
import { TripError } from '@/utils/lugg/service'

export const dynamic = 'force-dynamic';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-06-24.dahlia',
})

// Initialize the Admin Supabase client (bypasses RLS to insert securely from the backend)
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    const payload = await request.text()
    const signature = request.headers.get('stripe-signature')!

    let event;

    try {
        // Verify the webhook is actually from Stripe
        event = stripe.webhooks.constructEvent(
            payload,
            signature,
            process.env.STRIPE_WEBHOOK_SECRET!
        )
    } catch (err: any) {
        console.error("⚠️ Webhook Signature Verification Failed:", err.message)
        return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 })
    }

    // Combined purchases use the Checkout session as their shared idempotency key.
    if (event.type === 'checkout.session.completed' && event.data.object.metadata?.type === 'lugg_return') {
        const result = await confirmReturn(supabaseAdmin, stripe, event.data.object)
        return NextResponse.json({ received: true, ...result })
    }
    if (event.type === 'checkout.session.completed' && event.data.object.mode === 'subscription'
        && event.data.object.metadata?.order_type === 'New Box' && event.data.object.metadata.delivery_0) {
        return fulfillBoxSubscription(stripe, supabaseAdmin, event.data.object)
    }

    // --- IDEMPOTENCY CHECK ---
    const { error: idempotencyError } = await supabaseAdmin
        .from('processed_webhooks')
        .insert([{ id: event.id }])

    // Postgres error code '23505' is unique_violation
    if (idempotencyError && idempotencyError.code === '23505') {
        console.log(`Duplicate webhook detected and ignored: ${event.id}`)
        return NextResponse.json({ received: true }, { status: 200 })
    } else if (idempotencyError) {
        console.error("Database error during idempotency check:", idempotencyError)
        return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }
    // -------------------------

    // Only run this logic if a checkout was successfully paid for
    if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session

        if (session.metadata?.type === 'debt_settlement') {
            const { userId, invoiceId, subscriptionId } = session.metadata;

            try {
                // 1. Tell Stripe: "We collected this money custom. Mark the old failed invoice as Paid."
                // 'paid_out_of_band' tells Stripe to close the invoice without trying to charge a card again.
                await stripe.invoices.pay(invoiceId, {
                    paid_out_of_band: true,
                });

                // 2. Make the card they just used the new default for future billing
                // First, retrieve the payment intent to get the actual payment method ID
                if (session.payment_intent) {
                    const intent = await stripe.paymentIntents.retrieve(session.payment_intent as string);
                    if (intent.payment_method) {
                        // Attach it as the default for the customer
                        await stripe.customers.update(session.customer as string, {
                            invoice_settings: { default_payment_method: intent.payment_method as string }
                        });
                        // Attach it as the default for the specific subscription
                        await stripe.subscriptions.update(subscriptionId, {
                            default_payment_method: intent.payment_method as string
                        });
                    }
                }

                // 3. Update Supabase to unlock the user's dashboard!
                const { error } = await supabaseAdmin
                    .from('subscriptions')
                    .update({
                        status: 'Active',
                        updated_at: new Date().toISOString()
                    })
                    .eq('user_id', userId)
                    .neq('status', 'Cancelled'); // Prevents overwriting a cancellation!

                if (error) throw new Error("Failed to update database status");

                console.log(`Debt settled and dashboard unlocked for user ${userId}`);
            } catch (err) {
                console.error("Error processing debt settlement:", err);
                return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
            }

        } else if (session.metadata?.type === 'cancel_delivery_request') {
            const { order_id } = session.metadata;

            try {
                const { error: updateError } = await supabaseAdmin
                    .from('orders')
                    .update({
                        status: 'Cancelled',
                        updated_at: new Date().toISOString()
                    })
                    .eq('order_id', order_id);

                if (updateError) throw updateError;
                console.log(`Order ${order_id} cancelled via paid checkout fee.`);
            } catch (err) {
                console.error("Error updating order status after cancellation payment:", err);
                return NextResponse.json({ error: 'Failed to update order status' }, { status: 500 });
            }
        } else if (session.metadata?.type === 'lugg_trip') {
            // Card hold placed: book the Lugg crew, then capture (see utils/lugg/service.ts).
            try {
                if (session.metadata.trip_id && luggAvailable()) await getLuggRuntime().service.finalize(session.metadata.trip_id)
            } catch (err) {
                console.error('Lugg trip finalization failed:', err)
                // Business-rule refusal (e.g. amount mismatch): already flagged for staff, retrying won't help.
                if (err instanceof TripError) return NextResponse.json({ received: true, flagged: true })
                // Let Stripe retry: forget this event id (finalize is idempotent).
                await supabaseAdmin.from('processed_webhooks').delete().eq('id', event.id)
                return NextResponse.json({ error: 'Lugg trip finalization failed' }, { status: 500 })
            }
        } else if (session.metadata?.type === 'delivery_fee') {
            const metadata = session.metadata;
            const selectedBoxesArray = metadata.selected_boxes
                ? metadata.selected_boxes.split(',').map((boxId: string) => boxId.trim()).filter(Boolean)
                : [];

            try {
                const boxesInActiveOrders = await findBoxesInActiveOrders(
                    supabaseAdmin,
                    metadata.user_id,
                    selectedBoxesArray
                )
                if (boxesInActiveOrders.length > 0) {
                    console.error('Delivery fee paid but one or more boxes already exist in an active order. Skipping duplicate order.', {
                        userId: metadata.user_id,
                        boxes: boxesInActiveOrders,
                    })
                    return NextResponse.json({ received: true, skipped: true }, { status: 200 })
                }

                // 1. Insert the order
                const { data: newOrder, error: orderError } = await supabaseAdmin
                    .from('orders')
                    .insert([
                        {
                            user_id: metadata.user_id,
                            status: 'Waiting for Approval',
                            type: metadata.order_type,
                            transport_method: metadata.transport_method,
                            scheduled_date: metadata.scheduled_date,
                            scheduled_time: metadata.scheduled_time,
                            street: metadata.street || null,
                            city: metadata.city || null,
                            state: metadata.state || null,
                            zip_code: metadata.zip_code || null,
                            signature_required: metadata.signature_required === 'true',
                            pickup_name: metadata.pickup_name || null,
                        }
                    ])
                    .select('order_id')
                    .single();

                if (orderError) throw orderError;

                // 2. Insert order_boxes for the selected boxes
                if (selectedBoxesArray.length > 0) {
                    const orderBoxesToInsert = selectedBoxesArray.map((boxId: string) => ({
                        order_id: newOrder.order_id,
                        box_id: boxId
                    }));

                    const { error: joinError } = await supabaseAdmin
                        .from('order_boxes')
                        .insert(orderBoxesToInsert);

                    if (joinError) throw joinError;
                }

                await notifyAppointment(supabaseAdmin, newOrder.order_id)
                console.log(`Delivery fee paid and order ${newOrder.order_id} created.`);
            } catch (err) {
                console.error("Error inserting order after delivery fee payment:", err);
                return NextResponse.json({ error: 'Failed to insert order' }, { status: 500 });
            }
        } else if (session.metadata?.type === 'cancellation_fee') {
            const metadata = session.metadata;
            try {
                const numChunks = parseInt(metadata.selectedBoxes_chunks || '0', 10);
                let boxesString = '';
                for (let i = 0; i < numChunks; i++) {
                    boxesString += metadata[`selectedBoxes_part_${i}`] || '';
                }
                const selectedBoxes = JSON.parse(boxesString || '[]');
                const logistics = JSON.parse(metadata.logistics || '{}');

                const response = await processReturn({ userId: metadata.userId, selectedBoxes, logistics, sessionId: session.id });

                if (!response.ok) {
                    const data = await response.json();
                    throw new Error(data.error || 'Failed to process return via webhook');
                }

                console.log(`Cancellation fee paid and return processed for session ${session.id}`);
            } catch (err: any) {
                console.error("Error processing return after cancellation fee payment:", err);
                return NextResponse.json({ error: 'Failed to process cancellation fee' }, { status: 500 });
            }
        } else if (session.metadata?.type === 'edit_fee') {
            const metadata = session.metadata;
            try {
                const logistics = JSON.parse(metadata.logistics || '{}');
                const selectedBoxes = JSON.parse(metadata.selectedBoxes || '[]');

                const response = await editOrder({ userId: metadata.userId, orderId: metadata.orderId, selectedBoxes, logistics }, true);

                if (!response.ok) {
                    const data = await response.json();
                    throw new Error(data.error || 'Failed to process edit via webhook');
                }

                console.log(`Edit fee paid and order updated for session ${session.id}`);
            } catch (err: any) {
                console.error("Error processing edit after edit fee payment:", err);
                return NextResponse.json({ error: 'Failed to process edit fee' }, { status: 500 });
            }
        } else if (session.mode === 'subscription' && session.metadata?.order_type === 'New Box') {

            return fulfillBoxSubscription(stripe, supabaseAdmin, session)
        }
    }
    else if (event.type === 'checkout.session.expired') {
        const session = event.data.object as Stripe.Checkout.Session
        if (session.metadata?.type === 'lugg_trip' && session.metadata.trip_id && luggAvailable()) {
            try { await getLuggRuntime().service.expireCheckout(session.metadata.trip_id) } catch (err) { console.error('Lugg checkout expiry failed:', err) }
        }
    }
    else if (event.type === 'invoice.payment_failed') {
        const invoice = event.data.object as Stripe.Invoice;

        // We only care about subscription invoices, not one-off manual payments
        const subscriptionRef = invoice.parent?.subscription_details?.subscription || (invoice as any).subscription;
        if (subscriptionRef) {
            const stripeSubscriptionId = typeof subscriptionRef === 'string' ? subscriptionRef : subscriptionRef.id;

            // Instantly lock them out in the database
            const { error: lockError } = await supabaseAdmin
                .from('subscriptions')
                .update({
                    status: 'Past Due',
                    updated_at: new Date().toISOString()
                })
                .eq('stripe_subscription_id', stripeSubscriptionId);

            if (lockError) {
                console.error(`Failed to lock out subscription ${stripeSubscriptionId}:`, lockError);
                return NextResponse.json({ error: 'Database update failed' }, { status: 500 });
            }

        }
    }

    return NextResponse.json({ received: true }, { status: 200 })
}
