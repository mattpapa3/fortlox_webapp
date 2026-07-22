import { NextResponse } from 'next/server'
import Stripe from 'stripe'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-06-24.dahlia',
})

export async function POST(request: Request) {
    try {
        const body = await request.json()
        const { stripeSubscriptionId, newItems, deliveryAddOn } = body

        // 1. Get the current subscription
        const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId)

        // 2. Build the array of old items to delete and new items to add
        const itemsToUpdate: any[] = []
        const oldItems = subscription.items.data;
        const newItemsList = [...newItems]; // clone so we can consume it

        oldItems.forEach(oldItem => {
            if (newItemsList.length > 0) {
                // Match this old item with a new item to preserve its credit proration
                const newItem = newItemsList.shift();
                itemsToUpdate.push({
                    id: oldItem.id,
                    price: newItem.priceId,
                    quantity: newItem.quantity
                });
            } else {
                // No new items left to swap with, so we must delete this old item
                itemsToUpdate.push({
                    id: oldItem.id,
                    deleted: true
                });
            }
        });

        // If there are still new items left, they are pure additions
        newItemsList.forEach((newItem: any) => {
            itemsToUpdate.push({
                price: newItem.priceId,
                quantity: newItem.quantity
            });
        });

        // 3. Ask Stripe to generate a ghost invoice for this change
        const upcomingInvoice = await stripe.invoices.createPreview({
            customer: subscription.customer as string,
            subscription: stripeSubscriptionId,
            // The new SDK requires these to be nested inside subscription_details
            subscription_details: {
                items: itemsToUpdate,
                proration_behavior: 'create_prorations',
                proration_date: Math.floor(Date.now() / 1000),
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
        if (deliveryAddOn) {
            amountDueToday += 2500; // $25 one-off fee today
            nextMonthTotal += 2500; // $25 recurring going forward
        }

        // Return the exact separated amounts (divided by 100 to convert cents to dollars)
        return NextResponse.json({
            success: true,
            amountDueToday: Math.max(0, amountDueToday / 100).toFixed(2), // Math.max prevents negative numbers if they downgrade
            nextMonthTotal: (nextMonthTotal / 100).toFixed(2),
        })

    } catch (error: any) {
        console.error('Preview Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}