const Stripe = require('stripe');
const fs = require('fs');
require('dotenv').config({ path: '.env.local' });

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-06-24.dahlia',
});

async function main() {
    // Get the latest active subscription
    const subs = await stripe.subscriptions.list({ limit: 1 });
    if (!subs.data.length) {
        fs.writeFileSync('stripe_debug_output.json', JSON.stringify({ error: "No subscriptions found" }));
        return;
    }
    const subscription = subs.data[0];
    
    // Simulate what the user did: adding 2 large boxes
    const prices = await stripe.prices.list({ limit: 10, active: true });
    // just pick any price that represents an upgrade (e.g. $120)
    let newPrice = prices.data.find(p => p.unit_amount === 6000) || prices.data[0]; 
    
    const itemsToUpdate = [];
    const oldItems = subscription.items.data;
    
    // mimic the route exactly
    const newItemsList = [ { priceId: newPrice.id, quantity: 2 } ]; // 2 large boxes
    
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
    
    newItemsList.forEach(newItem => {
        itemsToUpdate.push({
            price: newItem.priceId,
            quantity: newItem.quantity
        });
    });

    try {
        const upcomingInvoice = await stripe.invoices.createPreview({
            customer: subscription.customer,
            subscription: subscription.id,
            subscription_details: {
                items: itemsToUpdate,
                proration_behavior: 'create_prorations',
                proration_date: Math.floor(Date.now() / 1000),
            }
        });

        // Write the whole upcomingInvoice object to a JSON file
        fs.writeFileSync('stripe_debug_output.json', JSON.stringify(upcomingInvoice, null, 2));
    } catch (e) {
        fs.writeFileSync('stripe_debug_output.json', JSON.stringify({ error: e.message }));
    }
}

main().catch(console.error);
