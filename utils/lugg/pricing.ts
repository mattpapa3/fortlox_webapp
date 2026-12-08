import type { LuggFare } from './types'

export type PriceRule = { markupPercent: number, minimumCents: number }

/** Lugg returns one fare (fixed price) or two ([low, high]) for jobs priced by labor time. */
export function fareRange(fareEstimate: LuggFare[] | undefined | null) {
    const totals = (fareEstimate ?? []).map(fare => fare?.total).filter((total): total is number => Number.isInteger(total) && total >= 0)
    if (!totals.length) throw new Error('Lugg quote has no fare estimate')
    return { lowCents: Math.min(...totals), highCents: Math.max(...totals) }
}

/**
 * What Fort Lox charges the customer for one Lugg trip: the top of Lugg's estimate plus the
 * markup, rounded up to the next whole dollar, never below the minimum. Using the high end
 * means a job that runs long does not lose money.
 */
export function customerPriceCents(fareEstimate: LuggFare[] | undefined | null, rule: PriceRule) {
    const { highCents } = fareRange(fareEstimate)
    const marked = Math.ceil(highCents * (1 + rule.markupPercent / 100))
    const roundedToDollar = Math.ceil(marked / 100) * 100
    return Math.max(roundedToDollar, rule.minimumCents)
}

export function formatUsd(cents: number) {
    return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}
