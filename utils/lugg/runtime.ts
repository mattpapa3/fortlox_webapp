import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { authenticateRequest, isAdmin } from '../requestAuthorization'
import { createLuggClient } from './client'
import { getLuggConfig, isDeliveryEnabled, isDemoMode, type LuggConfig } from './config'
import { cancelPolicy } from './cancelPolicy'
import { createDemoStore, DEMO_ADMIN_ID, DEMO_CUSTOMER_ID, type DemoStore } from './demoStore'
import { createProductionNotifier, createRecordingNotifier } from './notifier'
import { createStripeGateway } from './payments'
import { createLuggService, TripError, type LuggService } from './service'
import { createSupabaseLuggStore } from './supabaseStore'
import { adminTrip, publicTrip, type LuggStore, type LuggTrip } from './store'

// Wires the Lugg service for API routes: production (Supabase + real auth) or the local
// demo (file store + demo user). Demo wiring is impossible in production; see isDemoMode().

export type LuggRuntime = {
    mode: 'production' | 'demo'
    service: LuggService
    store: LuggStore
    demoStore: DemoStore | null
    config: ReturnType<typeof getLuggConfig>
}

type Globals = typeof globalThis & { __fortloxLuggDemoStore?: DemoStore }

// Next compiles each route separately; one shared store keeps the file writes serialized.
function demoStoreSingleton() {
    const globals = globalThis as Globals
    globals.__fortloxLuggDemoStore ??= createDemoStore()
    return globals.__fortloxLuggDemoStore
}

let supabaseAdmin: SupabaseClient | null = null
function adminDb() {
    supabaseAdmin ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    return supabaseAdmin
}

export function luggAvailable() {
    return isDemoMode() || isDeliveryEnabled()
}

export function getLuggRuntime(): LuggRuntime {
    const config = getLuggConfig()
    const lugg = createLuggClient(config)
    const payments = createStripeGateway()
    if (isDemoMode()) {
        const demoStore = demoStoreSingleton()
        const notifier = createRecordingNotifier(message => demoStore.recordMessage(message))
        return { mode: 'demo', demoStore, store: demoStore, config, service: createLuggService({ store: demoStore, lugg, payments, notifier, config, environment: 'local-demo' }) }
    }
    const db = adminDb()
    const store = createSupabaseLuggStore(db)
    return { mode: 'production', demoStore: null, store, config, service: createLuggService({ store, lugg, payments, notifier: createProductionNotifier(db), config }) }
}

export type Caller = { userId: string, isAdmin: boolean }

export async function authenticateCaller(request: Request, runtime: LuggRuntime, adminOnly = false): Promise<{ caller: Caller | null, error: NextResponse | null }> {
    if (runtime.mode === 'demo') {
        const admin = request.headers.get('x-lugg-demo-role') === 'admin'
        if (adminOnly && !admin) return { caller: null, error: NextResponse.json({ error: 'Only admins can perform this action.' }, { status: 403 }) }
        return { caller: { userId: admin ? DEMO_ADMIN_ID : DEMO_CUSTOMER_ID, isAdmin: admin }, error: null }
    }
    const db = adminDb()
    const auth = await authenticateRequest(request, db, adminOnly)
    if (auth.error) return { caller: null, error: auth.error }
    return { caller: { userId: auth.user!.id, isAdmin: adminOnly || await isAdmin(db, auth.user!) }, error: null }
}

/** The customer a request acts for: themselves, or (admins) the customer they name. */
export function customerIdFor(caller: Caller, requested: unknown) {
    if (typeof requested === 'string' && requested && requested !== caller.userId) {
        if (!caller.isAdmin) throw new TripError('You do not have permission to act for this customer.', 403)
        return requested
    }
    if (caller.isAdmin && caller.userId === DEMO_ADMIN_ID) return DEMO_CUSTOMER_ID
    return caller.userId
}

export function notAvailable() {
    return NextResponse.json({ error: 'Fort Lox delivery is not available.' }, { status: 404 })
}

export function errorResponse(error: unknown) {
    if (error instanceof TripError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[lugg] route error', error instanceof Error ? { name: error.name, message: error.message } : error)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
}

/** Builds return URLs on our own site only (never from client input), keeping the mobile deep-link flow. */
export function siteUrl(path: string) {
    const base = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '')
    return `${base}${path}`
}

/** Trip as the caller may see it, plus the live cancel rule (same function the service refunds by). */
export function tripForCaller(trip: LuggTrip, caller: Caller, config: LuggConfig = getLuggConfig()) {
    const policy = cancelPolicy(trip, {
        freeCancelHours: config.freeCancelHours, by: caller.isAdmin ? 'staff' : 'customer', timeZone: config.hours.timeZone,
    })
    return { ...(caller.isAdmin ? adminTrip(trip) : publicTrip(trip)), cancelPolicy: policy }
}
