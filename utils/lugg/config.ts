// Server-only configuration for the Lugg integration. Every business rule that
// Andreas/Matt may want to tune (markup, minimum, working hours, warehouse) is an
// environment variable with a safe default so it can change without a deploy of code.

export type WorkingHours = {
    timeZone: string
    /** ISO weekdays: 1 = Monday ... 7 = Sunday */
    days: number[]
    /** Minutes after local midnight; a window must start at or after this. */
    startMinute: number
    /** Minutes after local midnight; a window must end at or before this. */
    endMinute: number
}

export type LuggConfig = {
    apiUrl: string
    clientId: string
    clientSecret: string
    webhookSecret: string
    warehouseAddress: string
    warehouseInstructions: string
    /** Lugg needs a contact phone on every booking; used when the customer's is missing or refused. */
    contactPhone: string
    markupPercent: number
    minimumCents: number
    freeCancelHours: number
    hours: WorkingHours
    isSandbox: boolean
    /** Sandbox-only: ask Lugg to simulate a crew (test_specifications.mode = auto). */
    simulateCrew: boolean
    quoteSigningSecret: string
}

type Env = Record<string, string | undefined>

const DEFAULT_WAREHOUSE = '1331 S. Dixie Hwy, Unit 5-A, Pompano Beach, FL 33060'

function numberFrom(value: string | undefined, fallback: number, { min = -Infinity, max = Infinity } = {}) {
    if (value === undefined || value.trim() === '') return fallback
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
        throw new Error(`Invalid Lugg setting: "${value}" must be a number between ${min} and ${max}.`)
    }
    return parsed
}

function minuteOfDay(value: string | undefined, fallback: number) {
    if (!value) return fallback
    const match = value.match(/^(\d{1,2}):(\d{2})$/)
    if (!match || Number(match[1]) > 24 || Number(match[2]) > 59) throw new Error(`Invalid Lugg working-hours time "${value}", expected HH:MM.`)
    return Number(match[1]) * 60 + Number(match[2])
}

export function parseWorkingDays(value: string | undefined): number[] {
    if (!value) return [1, 2, 3, 4, 5]
    const days = value.split(',').map(day => Number(day.trim()))
    if (!days.length || days.some(day => !Number.isInteger(day) || day < 1 || day > 7)) {
        throw new Error(`Invalid LUGG_WORKING_DAYS "${value}", expected ISO weekdays like 1,2,3,4,5.`)
    }
    return [...new Set(days)].sort()
}

export function isSandboxUrl(url: string) {
    try {
        return new URL(url).hostname === 'api-sandbox.lugg.com'
    } catch {
        return false
    }
}

/**
 * True once the Lugg migration is applied (orders.fulfillment_provider exists). Stays true even if
 * delivery is switched off later, so existing Lugg orders keep their protections.
 */
export function isLuggSchemaReady(env: Env = process.env) {
    return env.LUGG_MIGRATION_APPLIED === 'true' || isDeliveryEnabled(env)
}

/** True when Fort Lox delivery/pickup (powered by Lugg) is switched on. Off = today's behaviour. */
export function isDeliveryEnabled(env: Env = process.env) {
    return env.FORTLOX_DELIVERY_ENABLED === 'true'
}

/**
 * Local demo mode swaps the live Supabase database for a file-backed store and a fake
 * signed-in user. It can never turn on in a production build, on Vercel, or with
 * production Lugg or Stripe keys.
 */
export function isDemoMode(env: Env = process.env) {
    if (env.LUGG_DEMO_MODE !== 'true') return false
    if (env.NODE_ENV === 'production' || env.VERCEL || env.VERCEL_ENV) return false
    if (!isSandboxUrl(env.LUGG_API_URL || '')) return false
    if (env.STRIPE_SECRET_KEY && !env.STRIPE_SECRET_KEY.startsWith('sk_test_')) return false
    return true
}

export function getLuggConfig(env: Env = process.env): LuggConfig {
    const apiUrl = (env.LUGG_API_URL || 'https://api-sandbox.lugg.com').replace(/\/+$/, '')
    const clientId = env.LUGG_CLIENT_ID || ''
    const clientSecret = env.LUGG_CLIENT_SECRET || ''
    if (!clientId || !clientSecret) throw new Error('Lugg is not configured: set LUGG_CLIENT_ID and LUGG_CLIENT_SECRET.')
    const parsed = new URL(apiUrl)
    if (parsed.protocol !== 'https:' || !/(^|\.)lugg\.com$/.test(parsed.hostname)) {
        throw new Error('LUGG_API_URL must be an https://*.lugg.com address.')
    }
    const isSandbox = isSandboxUrl(apiUrl)
    const startMinute = minuteOfDay(env.LUGG_WORKING_HOURS_START, 9 * 60)
    const endMinute = minuteOfDay(env.LUGG_WORKING_HOURS_END, 17 * 60)
    if (endMinute <= startMinute) throw new Error('LUGG_WORKING_HOURS_END must be after LUGG_WORKING_HOURS_START.')
    const quoteSigningSecret = env.LUGG_QUOTE_SIGNING_SECRET || (isSandbox ? `sandbox-derived:${clientSecret}` : '')
    if (!quoteSigningSecret) throw new Error('Set LUGG_QUOTE_SIGNING_SECRET for production Lugg quotes.')
    return {
        apiUrl,
        clientId,
        clientSecret,
        webhookSecret: env.LUGG_WEBHOOK_SECRET || '',
        warehouseAddress: env.LUGG_WAREHOUSE_ADDRESS || DEFAULT_WAREHOUSE,
        contactPhone: env.LUGG_CONTACT_PHONE || '+17543020185',
        warehouseInstructions: env.LUGG_WAREHOUSE_INSTRUCTIONS || 'Fort Lox Storage, Unit 5-A. Call the customer contact on arrival.',
        markupPercent: numberFrom(env.LUGG_MARKUP_PERCENT, 20, { min: 0, max: 500 }),
        minimumCents: Math.round(numberFrom(env.LUGG_MINIMUM_PRICE_CENTS, 2500, { min: 0, max: 1_000_000 })),
        freeCancelHours: numberFrom(env.LUGG_FREE_CANCEL_HOURS, 24, { min: 0, max: 24 * 30 }),
        hours: {
            timeZone: env.LUGG_WORKING_TIMEZONE || 'America/New_York',
            days: parseWorkingDays(env.LUGG_WORKING_DAYS),
            startMinute,
            endMinute,
        },
        isSandbox,
        // A simulated crew is only possible in the sandbox; Lugg rejects it in production (422).
        simulateCrew: isSandbox && env.LUGG_SIMULATE_CREW !== 'false',
        quoteSigningSecret,
    }
}
