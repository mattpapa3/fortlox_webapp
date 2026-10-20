import type Stripe from 'stripe'
import { BOX_SIZES, securityDepositTotalCents, type BoxCounts } from './boxSizes'

export function validateBoxCounts(counts: BoxCounts) {
    for (const size of BOX_SIZES) {
        if (!Number.isSafeInteger(counts[size.key]) || counts[size.key] < 0) {
            throw new Error(`${size.label} box quantity must be a nonnegative integer.`)
        }
    }
}

function getBoxPriceIds() {
    return {
        small: process.env.NEXT_PUBLIC_STRIPE_PRICE_SMALL_BOX,
        medium: process.env.NEXT_PUBLIC_STRIPE_PRICE_MEDIUM_BOX,
        large: process.env.NEXT_PUBLIC_STRIPE_PRICE_LARGE_BOX,
        xlarge: process.env.NEXT_PUBLIC_STRIPE_PRICE_XLARGE_BOX,
    }
}

export function getBoxPriceItems(counts: BoxCounts) {
    validateBoxCounts(counts)
    const prices = getBoxPriceIds()
    return BOX_SIZES.filter(size => counts[size.key] > 0).map(size => {
        const priceId = prices[size.key]
        if (!priceId) throw new Error(`Stripe price is not configured for ${size.label} boxes.`)
        return { priceId, quantity: counts[size.key] }
    })
}

// Derive deposits from the increase in recurring box quantities, never from a
// client-supplied deposit amount or the customer's existing inventory.
export function getUpgradeBoxAdditions(
    existing: { price: { id: string }; quantity?: number }[],
    desired: { priceId: string; quantity: number }[],
): BoxCounts {
    const prices = getBoxPriceIds()
    if (!Array.isArray(desired) || desired.some(item => !BOX_SIZES.some(size => prices[size.key] === item.priceId))) {
        throw new Error('Invalid box prices in plan update.')
    }
    const additions = {} as BoxCounts
    for (const size of BOX_SIZES) {
        const matches = desired.filter(item => item.priceId === prices[size.key])
        if (matches.length > 1) throw new Error('Duplicate box size in plan update.')
        const quantity = matches[0]?.quantity ?? 0
        if (!Number.isSafeInteger(quantity) || quantity < 0) throw new Error('Invalid box quantity in plan update.')
        const current = existing.filter(item => item.price.id === prices[size.key]).reduce((sum, item) => sum + (item.quantity ?? 0), 0)
        additions[size.key] = quantity - current
    }
    validateBoxCounts(additions)
    return additions
}

export async function getSecurityDepositCharge(stripe: Stripe, counts: BoxCounts) {
    validateBoxCounts(counts)
    const prices = {
        small: process.env.NEXT_PUBLIC_STRIPE_PRICE_SMALL_BOX_SECURITY_DEPOSIT,
        medium: process.env.NEXT_PUBLIC_STRIPE_PRICE_MEDIUM_BOX_SECURITY_DEPOSIT,
        large: process.env.NEXT_PUBLIC_STRIPE_PRICE_LARGE_BOX_SECURITY_DEPOSIT,
        xlarge: process.env.NEXT_PUBLIC_STRIPE_PRICE_XLARGE_BOX_SECURITY_DEPOSIT,
    }
    const items = await Promise.all(BOX_SIZES.filter(size => counts[size.key] > 0).map(async size => {
        const priceId = prices[size.key]
        if (!priceId) throw new Error(`Stripe security deposit price is not configured for ${size.label} boxes.`)
        const price = await stripe.prices.retrieve(priceId)
        if (!price.active || price.type !== 'one_time' || price.currency !== 'usd' || price.billing_scheme !== 'per_unit' || price.unit_amount !== size.securityDepositCents) {
            throw new Error(`Stripe security deposit price for ${size.label} must be an active one-time USD price of $${(size.securityDepositCents / 100).toFixed(2)} per box.`)
        }
        return {
            price: priceId,
            quantity: counts[size.key],
            discounts: [],
            metadata: { type: 'security_deposit', box_size: size.label },
        }
    }))
    const totalCents = securityDepositTotalCents(counts)
    if (!Number.isSafeInteger(totalCents)) throw new Error('Security deposit total is too large.')
    return { items, totalCents }
}

// Match by price rather than position, and leave the delivery add-on intact.
export function buildBoxItemUpdates(
    existing: { id: string; price: { id: string } }[],
    desired: { priceId: string; quantity: number }[],
): Stripe.SubscriptionUpdateParams.Item[] {
    const remaining = [...desired]
    const updates: Stripe.SubscriptionUpdateParams.Item[] = []
    for (const item of existing) {
        if (item.price.id === process.env.NEXT_PUBLIC_STRIPE_PRICE_DELIVERY_ADD_ON_RECURRING) continue
        const index = remaining.findIndex(next => next.priceId === item.price.id)
        if (index === -1) {
            updates.push({ id: item.id, deleted: true })
        } else {
            const [next] = remaining.splice(index, 1)
            updates.push({ id: item.id, price: next.priceId, quantity: next.quantity })
        }
    }
    remaining.forEach(item => updates.push({ price: item.priceId, quantity: item.quantity }))
    return updates
}
