import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'crypto';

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

        }
        else {

            // Pull out all the data we hid inside the metadata
            const metadata = session.metadata

            if (metadata) {
                const userId = metadata.user_id
                const stripeSubId = session.subscription as string
                const stripeCustomerId = session.customer as string
                const incSmall = parseInt(metadata.small_boxes_ordered || '0', 10)
                const incLarge = parseInt(metadata.large_boxes_ordered || '0', 10)

                // 1. Check for an active existing subscription row
                const { data: existingSub, error: findError } = await supabaseAdmin
                    .from('subscriptions')
                    .select('*')
                    .eq('user_id', userId)
                    .maybeSingle()

                if (findError) {
                    console.error("Subscription Lookup Error:", findError)
                    return NextResponse.json({ error: 'Database lookup error' }, { status: 500 })
                }

                let sub_id: string;

                if (existingSub) {
                    // Scenario A: Active plan exists -> Increment the target box counts relatively
                    const { error: updateSubError } = await supabaseAdmin
                        .from('subscriptions')
                        .update({
                            number_of_small_boxes: existingSub.number_of_small_boxes + incSmall,
                            number_of_large_boxes: existingSub.number_of_large_boxes + incLarge,
                            stripe_subscription_id: stripeSubId, // Keeps the latest reference active
                            stripe_customer_id: stripeCustomerId,
                            status: "Active",
                            updated_at: new Date().toISOString()
                        })
                        .eq('subscription_id', existingSub.subscription_id)

                    if (updateSubError) {
                        console.error("Subscription Increment Error:", updateSubError)
                        return NextResponse.json({ error: 'Failed to increment subscription' }, { status: 500 })
                    }
                    sub_id = existingSub.subscription_id
                }
                else {
                    // Scenario B: No active plan -> Insert a fresh baseline row
                    const { data: newSub, error: insertSubError } = await supabaseAdmin
                        .from('subscriptions')
                        .insert([
                            {
                                user_id: userId,
                                stripe_subscription_id: stripeSubId,
                                stripe_customer_id: stripeCustomerId,
                                status: 'Active',
                                number_of_small_boxes: incSmall,
                                number_of_large_boxes: incLarge
                            }
                        ])
                        .select('subscription_id')
                        .single()

                    if (insertSubError) {
                        console.error("Subscription Insertion Error:", insertSubError)
                        return NextResponse.json({ error: 'Failed to insert subscription' }, { status: 500 })
                    }
                    sub_id = newSub.subscription_id
                }
                // Insert the new order into Supabase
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
                        }
                    ])
                    .select('order_id')
                    .single()

                if (orderError) {
                    console.error("Orders Database Insert Error:", orderError)
                    return NextResponse.json({ error: 'Database error' }, { status: 500 })
                }
                const orderId = newOrder.order_id

                const boxesToInsert = []
                // Loop to build Small Boxes
                for (let i = 0; i < incSmall; i++) {
                    const newBoxId = randomUUID() // Generate a true UUID right here in Node.js!
                    boxesToInsert.push({
                        box_id: newBoxId,
                        user_id: userId,
                        subscription_id: sub_id,
                        size: 'Small',
                        status: 'Empty_Inventory',
                        name: 'Small Box ' + (i + 1),
                        qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}` // The exact URL the scanner will hit
                    })
                }

                // Loop to build Large Boxes
                for (let i = 0; i < incLarge; i++) {
                    const newBoxId = randomUUID()
                    boxesToInsert.push({
                        box_id: newBoxId,
                        user_id: userId,
                        subscription_id: sub_id,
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

                    if (boxesError) throw Error("Failed to insert boxes", { cause: boxesError })

                    // Build the join table array
                    const orderBoxesToInsert = boxesToInsert.map((box) => ({
                        order_id: orderId,
                        box_id: box.box_id
                    }))

                    // Bulk insert the join table relations
                    const { error: joinError } = await supabaseAdmin
                        .from('order_boxes')
                        .insert(orderBoxesToInsert)

                    if (joinError) throw Error("Failed to insert order_boxes", { cause: joinError })
                }
            }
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