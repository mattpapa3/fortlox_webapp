import { authenticateRequest, authorizeCustomer } from '@/utils/requestAuthorization'
import { NextResponse } from 'next/server'
import { notifyAppointment } from '@/utils/appointmentEmails'
import { isDeliveryEnabled } from '@/utils/lugg/config'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'crypto'
import { buildBoxItemUpdates, getBoxPriceItems, getSecurityDepositCharge, getUpgradeBoxAdditions, validateBoxCounts } from '@/utils/boxPricing'
import { BOX_SIZES, getSubscriptionBoxCounts, totalBoxes } from '@/utils/boxSizes'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-06-24.dahlia',
})

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const body = await request.json()
        const { userId, stripeSubscriptionId, smallBoxesAdded = 0, mediumBoxesAdded = 0, largeBoxesAdded = 0, xlargeBoxesAdded = 0, logistics, deliveryAddOn, prorationDate } = body
        const accessError = await authorizeCustomer(supabaseAdmin, auth.user!, userId)
        if (accessError) return accessError
        const additions = { small: smallBoxesAdded, medium: mediumBoxesAdded, large: largeBoxesAdded, xlarge: xlargeBoxesAdded }
        validateBoxCounts(additions)
        const hasBoxesAdded = totalBoxes(additions) > 0

        // Fetch the existing Supabase Subscription so we can get the customer ID and update it later
        const { data: existingSub, error: subscriptionError } = await supabaseAdmin
            .from('subscriptions')
            .select('*')
            .eq('user_id', userId)
            .single()

        if (subscriptionError || !existingSub) throw new Error('Subscription not found.')
        if (existingSub.stripe_subscription_id !== stripeSubscriptionId) throw new Error('Subscription does not match this customer.')
        const existing = getSubscriptionBoxCounts(existingSub)
        const newCounts = { small: existing.small + smallBoxesAdded, medium: existing.medium + mediumBoxesAdded, large: existing.large + largeBoxesAdded, xlarge: existing.xlarge + xlargeBoxesAdded }
        const newItems = getBoxPriceItems(newCounts)
        const addDeliveryAddOn = Boolean(deliveryAddOn) && !existingSub.delivery_add_on
        if (!hasBoxesAdded && !addDeliveryAddOn) return NextResponse.json({ error: 'Select boxes or a new delivery add-on.' }, { status: 400 })
        const deposit = await getSecurityDepositCharge(stripe, additions)
        const previousDepositCents = Number(existingSub.total_security_deposit_cents ?? 0)
        const totalDepositCents = previousDepositCents + deposit.totalCents
        if (!Number.isSafeInteger(previousDepositCents) || previousDepositCents < 0 || !Number.isSafeInteger(totalDepositCents)) throw new Error('Invalid subscription security deposit balance.')
        const subscription = hasBoxesAdded ? await stripe.subscriptions.retrieve(stripeSubscriptionId) : null
        if (subscription) {
            const billingAdditions = getUpgradeBoxAdditions(subscription.items.data, newItems)
            if (BOX_SIZES.some(size => billingAdditions[size.key] !== additions[size.key])) {
                throw new Error('Your billing box quantities do not match your account. Please contact support before adding boxes.')
            }
        }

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
        if (addDeliveryAddOn) {
            // Add the recurring add-on to the subscription without prorating it for the current month
            await stripe.subscriptions.update(stripeSubscriptionId, {
                items: [{ price: process.env.NEXT_PUBLIC_STRIPE_PRICE_DELIVERY_ADD_ON_RECURRING, quantity: 1 }],
                proration_behavior: 'none',
            });

            // An add-on-only purchase needs its own invoice. Box upgrades attach
            // this fee directly to their proration invoice below.
            if (!hasBoxesAdded) {
                await stripe.invoiceItems.create({
                    customer: existingSub.stripe_customer_id,
                    pricing: { price: process.env.STRIPE_PRICE_DELIVERY_FEE_ONE_OFF },
                });
            }
        }

        // 2. Process Box Upgrades if any
        if (hasBoxesAdded && subscription) {
            const itemsToUpdate = buildBoxItemUpdates(subscription.items.data, newItems)
            const invoiceItems: Stripe.SubscriptionUpdateParams.AddInvoiceItem[] = [...deposit.items]
            if (addDeliveryAddOn) invoiceItems.push({ price: process.env.STRIPE_PRICE_DELIVERY_FEE_ONE_OFF, quantity: 1 })

            // Tell Stripe to perform the swap and charge the prorated amount immediately.
            // Because we use 'always_invoice', Stripe generates an invoice right now.
            const updatedSubscription = await stripe.subscriptions.update(stripeSubscriptionId, {
                items: itemsToUpdate,
                add_invoice_items: invoiceItems,
                proration_behavior: 'always_invoice',
                payment_behavior: 'error_if_incomplete',
                expand: ['latest_invoice'],
                ...(Number.isSafeInteger(prorationDate) ? { proration_date: prorationDate } : {}),
            })
            const invoice = updatedSubscription.latest_invoice
            const previousInvoiceId = typeof subscription.latest_invoice === 'string' ? subscription.latest_invoice : subscription.latest_invoice?.id
            if (!invoice || typeof invoice === 'string' || invoice.id === previousInvoiceId || invoice.status !== 'paid') {
                throw new Error('The upgrade invoice has not been paid. No boxes or security deposit were added to your account.')
            }
        } else if (addDeliveryAddOn) {
            // If they didn't add boxes (so the 'always_invoice' above didn't run), we need to manually generate an invoice
            // to sweep up and charge that pending $25 invoiceItem we staged in step 1.
            const invoice = await stripe.invoices.create({
                customer: existingSub.stripe_customer_id,
                auto_advance: true,
                collection_method: 'charge_automatically',
                pending_invoice_items_behavior: 'include',
                description: 'Delivery Add-On Initial Fee'
            });
            await stripe.invoices.finalizeInvoice(invoice.id);
            await stripe.invoices.pay(invoice.id);
        }

        // 3. Update the Supabase Subscriptions Table
        const { error: updateError } = await supabaseAdmin
            .from('subscriptions')
            .update({
                number_of_small_boxes: newCounts.small,
                number_of_medium_boxes: newCounts.medium,
                number_of_large_boxes: newCounts.large,
                number_of_extra_large_boxes: newCounts.xlarge,
                total_security_deposit_cents: totalDepositCents,
                delivery_add_on: deliveryAddOn ? true : existingSub.delivery_add_on,
                updated_at: new Date().toISOString()
            })
            .eq('user_id', userId)

        if (updateError) throw updateError

        // 4. Log the physical delivery task in the Orders table ONLY if boxes were ordered
        if (hasBoxesAdded) {
        // "Deliver my boxes" (Lugg): no collection appointment; the customer books the delivery right after.
        const luggBoxDelivery = logistics?.transportMethod === 'Lugg' && isDeliveryEnabled()
        let orderId: string | null = null
        if (!luggBoxDelivery) {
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
                    pickup_name: logistics.pickupName || null,
                }])
                .select('order_id')
                .single()
            if (orderError) throw new Error("Failed to insert order")
            orderId = newOrder.order_id
        }

        const boxesToInsert = []
        for (let i = 0; i < smallBoxesAdded; i++) {
            const newBoxId = randomUUID()
            boxesToInsert.push({
                box_id: newBoxId,
                user_id: userId,
                subscription_id: existingSub.subscription_id,
                size: 'Small',
                status: 'Empty_Inventory',
                customer_name: 'Small Box ' + (i + 1),
                admin_name: 'Small Box ' + (i + 1),
                qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}` // The exact URL the scanner will hit
            })
        }

        for (let i = 0; i < mediumBoxesAdded; i++) {
             const newBoxId = randomUUID()
             boxesToInsert.push({
                 box_id: newBoxId,
                 user_id: userId,
                 subscription_id: existingSub.subscription_id,
                 size: 'Medium',
                 status: 'Empty_Inventory',
                 customer_name: 'Medium Box ' + (i + 1),
                 admin_name: 'Medium Box ' + (i + 1),
                 qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}`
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
                 customer_name: 'Large Box ' + (i + 1),
                 admin_name: 'Large Box ' + (i + 1),
                 qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}`
             })
         }
        for (let i = 0; i < xlargeBoxesAdded; i++) {
             const newBoxId = randomUUID()
             boxesToInsert.push({
                 box_id: newBoxId,
                 user_id: userId,
                 subscription_id: existingSub.subscription_id,
                 size: 'Extra Large',
                 status: 'Empty_Inventory',
                 customer_name: 'XL Box ' + (i + 1),
                 admin_name: 'XL Box ' + (i + 1),
                 qr_code: `${process.env.NEXT_PUBLIC_SITE_URL}/box/${newBoxId}`
             })
         }

        // Bulk insert all boxes at once
        if (boxesToInsert.length > 0) {
            const { error: boxesError } = await supabaseAdmin
                .from('boxes')
                .insert(boxesToInsert)

            if (boxesError) throw Error("Failed to insert boxes: ", { cause: boxesError })

            if (orderId) {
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
        }
        if (orderId) await notifyAppointment(supabaseAdmin, orderId)
        } // end of if boxes added

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Upgrade Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
