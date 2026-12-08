'use client'

// Browser helper for the /api/lugg routes. In the local demo the role header picks the
// demo customer or demo admin; the server ignores it outside demo mode.

export type DemoRole = 'customer' | 'admin' | null

export type OfferedWindow = { id: string, startAt: string, endAt: string, label: string, date: string }

export type QuoteResult = {
    quoteToken: string
    priceCents: number
    coveredByAddOn: boolean
    product: string
    boxCount: number
    windows: OfferedWindow[]
}

import type { CancelPolicy } from '@/utils/lugg/cancelPolicy'

export type PublicTrip = {
    id: string
    orderId: string | null
    orderType: string
    direction: 'to_storage' | 'to_customer'
    boxCount: number
    address: { street: string, city: string, state: string, zip: string, unit?: string }
    product: string
    priceCents: number
    coveredByAddOn: boolean
    windowStart: string
    windowEnd: string
    status: 'pending_payment' | 'booking' | 'booked' | 'cancelling' | 'completed' | 'cancelled' | 'failed'
    /** Live cancel rule from the server (utils/lugg/cancelPolicy.ts). */
    cancelPolicy?: CancelPolicy
    failureReason: string | null
    paymentStatus: string
    confirmationCode: string | null
    phase: 'scheduled' | 'crew_assigned' | 'on_the_way' | 'arrived' | 'in_progress' | 'completed' | 'cancelled' | null
    crewName: string | null
    crewPhone: string | null
    crewEta: string | null
    vehicleType: string | null
    proofPhotoUrls: string[]
    updatedAt: string
    // admin-only
    userId?: string
    fareLowCents?: number
    fareHighCents?: number
    finalFareCents?: number | null
    luggBookingId?: string | null
    dispatchState?: string | null
    needsReview?: boolean
    reviewReason?: string | null
    noticesSent?: string[]
}

export async function luggFetch<T>(path: string, init: RequestInit & { demoRole?: DemoRole } = {}): Promise<T> {
    const { demoRole, headers, ...rest } = init
    const response = await fetch(path, {
        ...rest,
        headers: { 'Content-Type': 'application/json', ...(demoRole ? { 'x-lugg-demo-role': demoRole } : {}), ...headers },
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(body.error || 'Something went wrong. Please try again.')
    return body as T
}

export const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

export const VEHICLE_LABELS: Record<string, string> = {
    lite: 'Car', pickup: 'Pickup truck', van: 'Cargo van', xl: 'Large van', box: 'Box truck', box_plus: 'Large box truck',
}

export function formatEta(iso: string | null) {
    if (!iso) return null
    return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

export function formatWindow(startAt: string, endAt: string) {
    const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(startAt))
    const time = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)).replace(':00', '')
    return `${day}, ${time(startAt)} – ${time(endAt)}`
}

/** After Stripe sends the customer back via "cancel", expire that checkout so the boxes free up right away. */
export async function abandonReturnedCheckout(demoRole?: DemoRole) {
    const params = new URLSearchParams(window.location.search)
    const tripId = params.get('lugg_trip')
    if (!tripId || params.get('lugg_checkout') !== 'cancelled') return
    try {
        await luggFetch(`/api/lugg/trips/${encodeURIComponent(tripId)}`, { method: 'POST', body: JSON.stringify({ action: 'abandon' }), demoRole })
    } catch {
        // Best effort; the reconcile job expires it anyway.
    }
}
