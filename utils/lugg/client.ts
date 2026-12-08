import type { LuggConfig } from './config'
import type { LuggBooking, LuggItem, LuggQuote, LuggSchedule, LuggStop } from './types'

const ACCEPT = 'application/vnd.lugg+json; version=2'

export class LuggApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly type: string | null = null,
        readonly code: string | null = null,
        readonly param: string | null = null,
        readonly requestId: string | null = null,
        readonly retryAfterSeconds: number | null = null,
    ) {
        super(message)
        this.name = 'LuggApiError'
    }
}

/** Plain-language messages a customer can act on. Never leak raw API text. */
export function customerMessageForLuggError(error: unknown): string {
    if (!(error instanceof LuggApiError)) return 'We could not reach our delivery partner. Please try again in a few minutes.'
    if (error.code === 'outside_service_area') return 'That address is outside our delivery area. Please choose self drop-off or pick-up instead.'
    if (error.code === 'product_unavailable') return 'Delivery is not available for this request right now. Please try again later or choose self drop-off or pick-up.'
    if (error.param?.startsWith('arrival_window')) return 'That time was just taken. Please choose another time.'
    if (error.param?.includes('location')) return 'We could not find that address. Please check the street, city, state and ZIP.'
    if (error.status === 429 || error.status >= 500) return 'Our delivery partner is busy right now. Please try again in a few minutes.'
    return 'We could not schedule delivery for this request. Please check the details and try again.'
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export type LuggClient = ReturnType<typeof createLuggClient>

// Partner tokens do not expire on a timer (docs), but we still refresh on any 401 and after 12 hours.
const TOKEN_MAX_AGE_MS = 12 * 60 * 60 * 1000
const tokenCache = new Map<string, { token: string, fetchedAt: number }>()

export function clearLuggTokenCache() {
    tokenCache.clear()
}

export function createLuggClient(config: Pick<LuggConfig, 'apiUrl' | 'clientId' | 'clientSecret'>, fetchImpl: FetchLike = fetch, now = () => Date.now()) {
    const cacheKey = `${config.apiUrl}|${config.clientId}`

    async function parse(response: Response) {
        const text = await response.text()
        if (!text) return null
        try { return JSON.parse(text) } catch { return { message: text } }
    }

    async function token(forceRefresh = false): Promise<string> {
        const cached = tokenCache.get(cacheKey)
        if (!forceRefresh && cached && now() - cached.fetchedAt < TOKEN_MAX_AGE_MS) return cached.token
        const response = await fetchImpl(`${config.apiUrl}/oauth/token`, {
            method: 'POST',
            headers: { Accept: ACCEPT, 'Content-Type': 'application/json' },
            body: JSON.stringify({ grant_type: 'client_credentials', client_id: config.clientId, client_secret: config.clientSecret, scope: 'public org' }),
            signal: AbortSignal.timeout(15000),
        })
        const body = await parse(response)
        if (!response.ok || typeof body?.access_token !== 'string') {
            throw new LuggApiError('Lugg authentication failed', response.status, body?.type ?? 'authentication_error', body?.code ?? null)
        }
        tokenCache.set(cacheKey, { token: body.access_token, fetchedAt: now() })
        return body.access_token
    }

    async function request<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
        const response = await fetchImpl(`${config.apiUrl}${path}`, {
            method,
            headers: { Accept: ACCEPT, 'Content-Type': 'application/json', Authorization: `Bearer ${await token(retried)}` },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(20000),
        })
        if (response.status === 401 && !retried) return request<T>(method, path, body, true)
        const payload = await parse(response)
        if (!response.ok) {
            const retryAfter = Number(response.headers.get('retry-after'))
            throw new LuggApiError(
                typeof payload?.message === 'string' ? payload.message : `Lugg request failed (${response.status})`,
                response.status,
                payload?.type ?? null,
                payload?.code ?? null,
                payload?.param ?? null,
                payload?.request_id ?? null,
                Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
            )
        }
        return payload as T
    }

    return {
        /** Prices every vehicle for the route and recommends one from the item sizes. */
        batchQuote: (stops: LuggStop[], items: LuggItem[]) =>
            request<{ data: LuggQuote[], recommended: string | null }>('POST', '/quotes/batch', { stops, items }),
        schedule: (quoteId: string, ref: 'origin' | 'destination', from?: string, through?: string) =>
            request<LuggSchedule>('POST', '/schedule', { quote_id: quoteId, ref, ...(from ? { from } : {}), ...(through ? { through } : {}) }),
        createBooking: (body: Record<string, unknown>) => request<LuggBooking>('POST', '/bookings', body),
        getBooking: (id: string) => request<LuggBooking>('GET', `/bookings/${encodeURIComponent(id)}`),
        cancelBooking: (id: string, reason: 'vehicle' | 'long_eta' | 'im_not_ready' | 'other' = 'other') =>
            request<LuggBooking>('POST', `/bookings/${encodeURIComponent(id)}/cancel`, { cancel_reason: reason }),
        listWebhooks: () => request<{ data: { id: string, url: string, events: string[], disabled?: boolean }[] }>('GET', '/webhooks'),
        createWebhook: (url: string, events: string[], description: string) =>
            request<{ id: string, url: string, secret: string | null }>('POST', '/webhooks', { url, events, description }),
    }
}
