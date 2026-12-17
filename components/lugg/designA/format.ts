// Display helpers for the design A screens. All times are Fort Lox local time (Eastern).
import type { TripAddress } from '@/utils/lugg/trip'

const TZ = 'America/New_York'
const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...options })

/** "9:00 AM" */
export const timeOf = (iso: string) => fmt({ hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

/** "9:00 to 10:00 AM" (drops the first AM/PM when both match, as in the design). */
export function windowText(startIso: string, endIso: string) {
    const a = timeOf(startIso), b = timeOf(endIso)
    return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`
}

/** "Tue, Dec 8" */
export const dayText = (iso: string) => fmt({ weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso))

/** Local calendar date "2026-12-08". */
export function localDate(iso: string | Date) {
    const parts = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(typeof iso === 'string' ? new Date(iso) : iso)
    const get = (type: string) => parts.find(part => part.type === type)?.value
    return `${get('year')}-${get('month')}-${get('day')}`
}

/** Day chip: "Today" or "Tue", and the day of the month. */
export function dayChip(date: string, now = new Date()) {
    const noon = new Date(`${date}T12:00:00Z`)
    return {
        dow: date === localDate(now) ? 'Today' : new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(noon),
        num: noon.getUTCDate(),
    }
}

export const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

export const VEHICLE_NAMES: Record<string, string> = {
    lite: 'Car', pickup: 'Pickup truck', van: 'Cargo van', xl: 'Large van', box: 'Box truck', box_plus: 'Large box truck',
    car: 'Car', pickup_truck: 'Pickup truck', sprinter_van: 'Cargo van', box_truck: 'Box truck',
}
export const vehicleName = (product?: string | null, vehicleType?: string | null) =>
    (vehicleType && VEHICLE_NAMES[vehicleType]) || (product && VEHICLE_NAMES[product]) || 'Vehicle'

export const firstName = (name: string | null | undefined) => (name ?? '').split(/\s*&\s*|\s+/)[0] || null

export const addressLine = (address: Pick<TripAddress, 'street' | 'city' | 'state' | 'zip'>) => `${address.street}, ${address.city}, ${address.state} ${address.zip}`

/** "2401 NE 14th St, Pompano Beach, FL 33062" -> parts, or null if it doesn't look like a full address. */
export function parseAddress(text: string): Pick<TripAddress, 'street' | 'city' | 'state' | 'zip'> | null {
    const match = text.trim().match(/^(.+?),\s*([^,]+?),\s*([A-Za-z]{2})\.?\s*,?\s*(\d{5}(?:-\d{4})?)$/)
    if (!match) return null
    return { street: match[1].trim(), city: match[2].trim(), state: match[3].toUpperCase(), zip: match[4] }
}

/** Whole minutes from now until an ISO time (at least 1), or null. */
export function minutesUntil(iso: string | null | undefined, now = Date.now()) {
    if (!iso) return null
    const ms = Date.parse(iso) - now
    if (!Number.isFinite(ms)) return null
    return Math.max(1, Math.ceil(ms / 60000))
}
