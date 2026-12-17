import type Stripe from 'stripe'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { notifyAppointment } from './appointmentEmails'
import { BOX_SIZES, type BoxCounts } from './boxSizes'
import { validateBoxCounts } from './boxPricing'
import { fulfillDelivery, paidDelivery } from './lugg/newBoxDelivery'
import { getLuggRuntime } from './lugg/runtime'

export function buildNewBoxes(userId: string, subscriptionId: string, counts: BoxCounts, boxIds?: string[]) {
    let index = 0
    return BOX_SIZES.flatMap(size => Array.from({ length: counts[size.key] }, (_, i) => {
        const id = boxIds?.[index++] ?? randomUUID()
        const name = (size.key === 'xlarge' ? 'XL' : size.label) + ' Box ' + (i + 1)
        return {
            box_id: id, user_id: userId, subscription_id: subscriptionId, size: size.label,
            status: 'Empty_Inventory', customer_name: name, admin_name: name,
            qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${id}`,
        }
    }))
}

// Only pass a session retrieved from Stripe or received via a verified Stripe webhook.
export async function fulfillBoxSubscription(stripe: Stripe, supabaseAdmin: SupabaseClient, session: Stripe.Checkout.Session) {
    if (session.payment_status !== 'paid') {
        // Customer credit can settle an invoice without a new card payment.
        const invoice = session.payment_status === 'no_payment_required' && session.invoice
            ? (typeof session.invoice === 'string' ? await stripe.invoices.retrieve(session.invoice) : session.invoice)
            : null
        if (invoice?.status !== 'paid') {
            return NextResponse.json({ received: true, skipped: true }, { status: 200 })
        }
    }

    // Pull out all the data we hid inside the metadata
    const metadata = session.metadata

    if (metadata) {
        const userId = metadata.user_id
        const delivery = metadata.new_box_fulfillment === 'lugg' && metadata.delivery_0 ? await paidDelivery(stripe, session) : null
        const stripeSubId = session.subscription as string
        const stripeCustomerId = session.customer as string
        const incSmall = parseInt(metadata.small_boxes_ordered || '0', 10)
        const incMedium = parseInt(metadata.medium_boxes_ordered || '0', 10)
        const incLarge = parseInt(metadata.large_boxes_ordered || '0', 10)
        const incXLarge = parseInt(metadata.xlarge_boxes_ordered || '0', 10)
        const counts = { small: incSmall, medium: incMedium, large: incLarge, xlarge: incXLarge }
        validateBoxCounts(counts)
        // Snapshot recorded by our checkout route; older sessions have no deposit.
        const depositCents = Number(metadata.security_deposit_cents ?? 0)
        if (!Number.isSafeInteger(depositCents) || depositCents < 0) {
            return NextResponse.json({ error: 'Invalid security deposit metadata' }, { status: 400 })
        }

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
        const previousDepositCents = Number(existingSub?.total_security_deposit_cents ?? 0)
        const totalDepositCents = previousDepositCents + depositCents
        if (!Number.isSafeInteger(previousDepositCents) || previousDepositCents < 0 || !Number.isSafeInteger(totalDepositCents)) {
            return NextResponse.json({ error: 'Invalid subscription security deposit balance' }, { status: 500 })
        }

        // The return page and Stripe can arrive in either order. Claim once per paid
        // session before changing subscription quantities or adding deposits.
        let resume = false
        if (delivery) {
            const { error } = await supabaseAdmin.from('processed_webhooks').insert([{ id: session.id }])
            if (error?.code === '23505') {
                if (await getLuggRuntime().store.getTrip(delivery.newBoxes!.id)) return NextResponse.json({ received: true })
                // Do not acknowledge an unfinished write. Stripe can retry, and the
                // return page can poll until the subscription is visible.
                if (!existingSub || existingSub.stripe_subscription_id !== stripeSubId) {
                    return NextResponse.json({ processing: true }, { status: 503 })
                }
                resume = true
            } else if (error) throw error
        }

        if (resume) {
            sub_id = existingSub!.subscription_id
        } else if (existingSub && delivery) {
            // Keep the paid subscription ID, quantities and deposit in one write.
            // That ID tells a retried callback it can continue with box creation.
            const { error } = await supabaseAdmin.from('subscriptions').update({
                stripe_subscription_id: stripeSubId, stripe_customer_id: stripeCustomerId, status: 'Active',
                delivery_add_on: existingSub.delivery_add_on || metadata.delivery_add_on === 'true',
                total_security_deposit_cents: totalDepositCents,
                ...Object.fromEntries(BOX_SIZES.map(size => [size.countColumn, (existingSub[size.countColumn] ?? 0) + counts[size.key]])),
                updated_at: new Date().toISOString(),
            }).eq('subscription_id', existingSub.subscription_id).select('subscription_id').single()
            if (error) {
                if (error.code?.length === 5) await supabaseAdmin.from('processed_webhooks').delete().eq('id', session.id)
                throw error
            }
            sub_id = existingSub.subscription_id
        } else if (existingSub) {
            // Scenario A: Active plan exists -> Increment the target box counts relatively (Atomic RPC)
            const { error: incrementError } = await supabaseAdmin.rpc(
                'increment_subscription_boxes',
                {
                    sub_id: existingSub.subscription_id,
                    small_inc: incSmall,
                    medium_inc: incMedium,
                    large_inc: incLarge,
                    extra_large_inc: incXLarge
                }
            );

            if (incrementError) {
                console.error("Subscription Increment Error:", incrementError)
                return NextResponse.json({ error: 'Failed to increment subscription' }, { status: 500 })
            }

            // Update the remaining non-increment fields
            const { error: updateSubError } = await supabaseAdmin
                .from('subscriptions')
                .update({
                    stripe_subscription_id: stripeSubId, // Keeps the latest reference active
                    stripe_customer_id: stripeCustomerId,
                    status: "Active",
                    delivery_add_on: existingSub.delivery_add_on || (metadata.delivery_add_on === 'true'),
                    total_security_deposit_cents: totalDepositCents,
                    updated_at: new Date().toISOString()
                })
                .eq('subscription_id', existingSub.subscription_id)

            if (updateSubError) {
                console.error("Subscription Details Update Error:", updateSubError)
                return NextResponse.json({ error: 'Failed to update subscription details' }, { status: 500 })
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
                        number_of_medium_boxes: incMedium,
                        number_of_large_boxes: incLarge,
                        number_of_extra_large_boxes: incXLarge,
                        total_security_deposit_cents: depositCents,
                        delivery_add_on: metadata.delivery_add_on === 'true'
                    }
                ])
                .select('subscription_id')
                .single()

            if (insertSubError) {
                if (delivery && insertSubError.code?.length === 5) await supabaseAdmin.from('processed_webhooks').delete().eq('id', session.id)
                console.error("Subscription Insertion Error:", insertSubError)
                return NextResponse.json({ error: 'Failed to insert subscription' }, { status: 500 })
            }
            sub_id = newSub.subscription_id
        }
        // Lugg creates the delivery order after acceptance, never a pickup appointment.
        const luggBoxDelivery = metadata.new_box_fulfillment === 'lugg'
        let orderId: string | null = null
        if (!luggBoxDelivery) {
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
                .single()

            if (orderError) {
                console.error("Orders Database Insert Error:", orderError)
                return NextResponse.json({ error: 'Database error' }, { status: 500 })
            }
            orderId = newOrder.order_id
        }

        const boxesToInsert = buildNewBoxes(userId, sub_id, counts, delivery?.boxIds)

        // Bulk insert all boxes at once
        if (boxesToInsert.length > 0) {
            const { error: boxesError } = delivery
                ? await supabaseAdmin.from('boxes').upsert(boxesToInsert, { onConflict: 'box_id', ignoreDuplicates: true })
                : await supabaseAdmin.from('boxes').insert(boxesToInsert)

            if (boxesError) throw Error("Failed to insert boxes", { cause: boxesError })

            // Build the join table array
            if (orderId) {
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
        if (delivery) {
            await fulfillDelivery(stripe, delivery, boxesToInsert, session.invoice, session.id)
        }
        if (orderId) await notifyAppointment(supabaseAdmin, orderId)
    }
    return NextResponse.json({ received: true })
}
