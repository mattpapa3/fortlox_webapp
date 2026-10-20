export const BOX_SIZES = [
    { key: 'small', label: 'Small', dimensions: '16 x 12 x 9', countColumn: 'number_of_small_boxes', monthlyPrice: 15, securityDepositCents: 1500 },
    { key: 'medium', label: 'Medium', dimensions: '27 x 18 x 13', countColumn: 'number_of_medium_boxes', monthlyPrice: 20, securityDepositCents: 2500 },
    { key: 'large', label: 'Large', dimensions: '31 x 21 x 14', countColumn: 'number_of_large_boxes', monthlyPrice: 25, securityDepositCents: 3500 },
    { key: 'xlarge', label: 'Extra Large', dimensions: '38 x 22 x 16', countColumn: 'number_of_extra_large_boxes', monthlyPrice: 30, securityDepositCents: 5000 },
] as const

export type BoxSizeKey = typeof BOX_SIZES[number]['key']
export type BoxCounts = Record<BoxSizeKey, number>
type SubscriptionCounts = Partial<Record<typeof BOX_SIZES[number]['countColumn'], number | null>>

export function getSubscriptionBoxCounts(subscription?: SubscriptionCounts | null): BoxCounts {
    return Object.fromEntries(BOX_SIZES.map(size => [size.key, subscription?.[size.countColumn] ?? 0])) as BoxCounts
}

export function countBoxesBySize(boxes: { size: string }[]): BoxCounts {
    return Object.fromEntries(BOX_SIZES.map(size => [size.key, boxes.filter(box => box.size === size.label).length])) as BoxCounts
}

export function totalBoxes(counts: BoxCounts): number {
    return BOX_SIZES.reduce((total, size) => total + counts[size.key], 0)
}

export function monthlyBoxTotal(counts: BoxCounts): number {
    return BOX_SIZES.reduce((total, size) => total + counts[size.key] * size.monthlyPrice, 0)
}

export function securityDepositTotalCents(counts: BoxCounts): number {
    return BOX_SIZES.reduce((total, size) => total + counts[size.key] * size.securityDepositCents, 0)
}

export function remainingSubscriptionCounts(subscription: SubscriptionCounts, boxesReturned: { size: string }[]) {
    const current = getSubscriptionBoxCounts(subscription)
    const returned = countBoxesBySize(boxesReturned)
    return Object.fromEntries(BOX_SIZES.map(size => [size.countColumn, Math.max(0, current[size.key] - returned[size.key])]))
}
