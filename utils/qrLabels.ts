// Pre-printed box labels FX-00001 … FX-00500. The sticker's QR holds only the scan URL for its code.

export const LABEL_COUNT = 500

// Printed stickers last for years, so their URL must never depend on where the app happens to run
// (locally NEXT_PUBLIC_SITE_URL is localhost). Override only to print test labels.
export const LABEL_BASE_URL = (process.env.NEXT_PUBLIC_LABEL_BASE_URL || 'https://fortloxstorage.com').replace(/\/+$/, '')

export function labelCode(n: number) {
    return 'FX-' + String(n).padStart(5, '0')
}

export function labelUrl(code: string) {
    return `${LABEL_BASE_URL}/l/${code}`
}

// Accepts what a person types or a scanner reads: "FX-00012", "fx12", "12", or a full label URL.
export function parseLabelCode(input: string): string | null {
    const text = input.trim()
    const fromUrl = text.match(/\/l\/([^/?#\s]+)/i)?.[1] ?? text
    const digits = fromUrl.match(/^(?:FX-?)?0*(\d{1,5})$/i)?.[1]
    if (!digits) return null
    const n = Number(digits)
    return n >= 1 && n <= 99999 ? labelCode(n) : null
}

export type LabelAddress = { street: string | null; city: string | null; state: string | null; zip: string | null }

export type LabelDetails = {
    code: string
    linkedAt: string | null
    box: null | {
        id: string
        name: string
        size: string | null
        status: string | null
        slot: string | null
        notes: string | null
    }
    customer: null | {
        id: string
        firstName: string
        lastName: string
        email: string | null
        phone: string | null
    }
    shipping: (LabelAddress & { source: 'order' | 'profile' }) | null
    billing: LabelAddress | null
}

export function formatAddress(a: LabelAddress | null) {
    if (!a) return ''
    const clean = (v: string | null) => v?.trim() || null
    a = { street: clean(a.street), city: clean(a.city), state: clean(a.state), zip: clean(a.zip) }
    const cityLine = [a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
    return [a.street, cityLine].filter(Boolean).join('\n')
}
