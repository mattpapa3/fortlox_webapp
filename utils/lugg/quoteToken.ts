import { createHmac, timingSafeEqual } from 'node:crypto'
import type { GeoPoint } from './bookingState'
import type { OfferedWindow } from './schedule'
import type { LuggOrderType, TripAddress } from './trip'

// The browser holds a signed copy of the quote between "see price" and "pay", so the server
// never trusts a price, product or time window sent back by the client.

export type QuoteClaims = {
    v: 1
    userId: string
    orderType: LuggOrderType
    boxIds: string[]
    /** New boxes do not exist until their subscription invoice has been paid. */
    newBoxes?: { id: string, sizes: string[] }
    /** Only the account wizard may book these paired trips. */
    returnTripId?: string
    address: TripAddress
    quoteId: string
    product: string
    fareLowCents: number
    fareHighCents: number
    priceCents: number
    coveredByAddOn: boolean
    arrivalRef: 'origin' | 'destination'
    windows: Pick<OfferedWindow, 'id' | 'startAt' | 'endAt'>[]
    /** Map points and drive time from the same Lugg quote (optional: older tokens lack it). */
    map?: { customerPoint: GeoPoint | null, warehousePoint: GeoPoint | null, driveMinutes: number | null }
    expiresAt: number
}

const QUOTE_LIFETIME_MS = 30 * 60 * 1000

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url')

export function signQuote(claims: Omit<QuoteClaims, 'v' | 'expiresAt'>, secret: string, now = Date.now()): string {
    if (!secret) throw new Error('Quote signing secret missing')
    const body = Buffer.from(JSON.stringify({ ...claims, boxIds: [...claims.boxIds].sort(), v: 1, expiresAt: now + QUOTE_LIFETIME_MS })).toString('base64url')
    return `${body}.${sign(body, secret)}`
}

export class QuoteTokenError extends Error {}

export function verifyQuote(token: unknown, secret: string, now = Date.now()): QuoteClaims {
    // Allow two weeks of windows and IDs for up to 40 new boxes.
    if (typeof token !== 'string' || token.length > 65536) throw new QuoteTokenError('This price has expired. Please get a new quote.')
    const [body, signature, extra] = token.split('.')
    if (!body || !signature || extra !== undefined) throw new QuoteTokenError('This price has expired. Please get a new quote.')
    const expected = Buffer.from(sign(body, secret))
    const given = Buffer.from(signature)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new QuoteTokenError('This price could not be verified. Please get a new quote.')
    let claims: QuoteClaims
    try {
        claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    } catch {
        throw new QuoteTokenError('This price could not be verified. Please get a new quote.')
    }
    if (claims.v !== 1 || typeof claims.expiresAt !== 'number') throw new QuoteTokenError('This price could not be verified. Please get a new quote.')
    if (claims.expiresAt < now) throw new QuoteTokenError('This price has expired. Please get a new quote.')
    return claims
}
