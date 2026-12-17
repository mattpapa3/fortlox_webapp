import { createClient } from '@supabase/supabase-js'
import { authenticateRequest, authorizeResource } from '@/utils/requestAuthorization'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { selectedDelivery } from '@/utils/lugg/newBoxDelivery'
import { buildBoxItemUpdates, getSecurityDepositCharge, getUpgradeBoxAdditions } from '@/utils/boxPricing'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-06-24.dahlia',
})

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const body = await request.json()
        const { stripeSubscriptionId, newItems, deliveryAddOn } = body
        const accessError = await authorizeResource(supabaseAdmin, auth.user!, 'subscriptions', 'stripe_subscription_id', stripeSubscriptionId)
        if (accessError) return accessError

        // 1. Get the current subscription
        const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId)
        const additions = getUpgradeBoxAdditions(subscription.items.data, newItems)
        const delivery = await selectedDelivery(auth.user!.id, additions, body.logistics)
        const deposit = await getSecurityDepositCharge(stripe, additions)

        const itemsToUpdate = buildBoxItemUpdates(subscription.items.data, newItems)
        const prorationDate = Math.floor(Date.now() / 1000)
        const existingDeliveryAddOn = subscription.items.data.find(item => item.price.id === process.env.NEXT_PUBLIC_STRIPE_PRICE_DELIVERY_ADD_ON_RECURRING)

        // 3. Ask Stripe to generate a ghost invoice for this change
        const upcomingInvoice = await stripe.invoices.createPreview({
            customer: subscription.customer as string,
            subscription: stripeSubscriptionId,
            // The new SDK requires these to be nested inside subscription_details
            subscription_details: {
                items: itemsToUpdate,
                proration_behavior: 'create_prorations',
                proration_date: prorationDate,
            }
        })

        // 4. Separate the proration charges from the regular recurring charges
        const isProration = (line: Stripe.InvoiceLineItem) =>
            line.parent?.invoice_item_details?.proration === true ||
            line.parent?.subscription_item_details?.proration === true;

        const prorationItems = upcomingInvoice.lines.data.filter(isProration)
        const recurringItems = upcomingInvoice.lines.data.filter(line => !isProration(line))

        // Add up all the proration line items (This is what they owe TODAY)
        let amountDueToday = prorationItems.reduce((sum, line) => sum + line.amount, 0)

        // Factor in any customer credit balance (e.g. from previous cancellations/downgrades)
        if (upcomingInvoice.starting_balance) {
            amountDueToday += upcomingInvoice.starting_balance;
        }

        // Add up all the recurring line items (This is the clean new monthly rate)
        let nextMonthTotal = recurringItems.reduce((sum, line) => sum + line.amount, 0)

        // 5. Add Delivery Add-On Manually (Not Prorated)
        if (deliveryAddOn && !existingDeliveryAddOn) {
            amountDueToday += 2500; // $25 one-off fee today
            nextMonthTotal += 2500; // $25 recurring going forward
        }

        // Deposits are charged in full today and never become recurring charges.
        amountDueToday += deposit.totalCents + (delivery?.priceCents ?? 0)

        // Return the exact separated amounts (divided by 100 to convert cents to dollars)
        return NextResponse.json({
            success: true,
            prorationDate,
            securityDeposit: (deposit.totalCents / 100).toFixed(2),
            amountDueToday: Math.max(0, amountDueToday / 100).toFixed(2), // Math.max prevents negative numbers if they downgrade
            nextMonthTotal: (nextMonthTotal / 100).toFixed(2),
        })

    } catch (error: any) {
        console.error('Preview Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
