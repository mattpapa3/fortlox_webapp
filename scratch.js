require('dotenv').config({ path: '.env.local' });
const Stripe = require('stripe');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-06-24.dahlia',
});

async function main() {
    // get latest subscription
    const subs = await stripe.subscriptions.list({ limit: 1, status: 'active' });
    if (!subs.data.length) {
        console.log("No subscriptions found.");
        return;
    }
    const sub = subs.data[0];
    
    console.log("Sub:", sub.id);
    console.log("Current Items:", sub.items.data.map(i => i.price.id));

    // assuming the user wants to upgrade
    // let's fetch prices to find a different one
    const prices = await stripe.prices.list({ limit: 5, active: true });
    let newPrice = prices.data.find(p => p.id !== sub.items.data[0].price.id && p.unit_amount === 9000);
    if (!newPrice) newPrice = prices.data.find(p => p.id !== sub.items.data[0].price.id);

    console.log("Upgrading to price:", newPrice.id, "amount:", newPrice.unit_amount);

    const itemsToUpdate = [];
    sub.items.data.forEach(item => {
        itemsToUpdate.push({ id: item.id, deleted: true });
    });
    itemsToUpdate.push({ price: newPrice.id, quantity: 1 });

    const upcomingInvoice = await stripe.invoices.createPreview({
        customer: sub.customer,
        subscription: sub.id,
        subscription_details: {
            items: itemsToUpdate,
            proration_date: Math.floor(Date.now() / 1000),
        }
    });

    upcomingInvoice.lines.data.forEach(line => {
        console.log("--- LINE ITEM ---");
        console.log("Amount:", line.amount);
        console.log("Description:", line.description);
        console.log("Parent type:", line.parent?.type);
        console.log("Parent details:", JSON.stringify(line.parent, null, 2));
    });
}

main().catch(console.error);
