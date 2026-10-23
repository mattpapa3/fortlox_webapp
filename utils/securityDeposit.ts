// Parse decimal USD text without rounding away fractions of a cent.
export function parseDepositUsd(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const amount = value.trim()
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount)) return null
    const [dollars, fraction = ''] = amount.split('.')
    const cents = Number(dollars || '0') * 100 + Number(fraction.padEnd(2, '0'))
    return Number.isSafeInteger(cents) && cents >= 0 ? cents : null
}

export function formatDepositUsd(cents: number | null): string {
    return ((cents ?? 0) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}
