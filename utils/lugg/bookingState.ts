import type { TripDirection } from './trip'
import type { LuggBooking, LuggCrew, LuggDispatchState } from './types'

// Turns a Lugg booking snapshot (from a webhook or a GET /bookings/{id} poll) into what
// Fort Lox cares about. Webhooks can arrive out of order, so every snapshot gets a
// monotonic progress number and older snapshots are ignored.

const DISPATCH_ORDER: LuggDispatchState[] = [
    'origin_pending', 'origin_driving', 'origin_at', 'origin_done',
    'stop_pending', 'stop_driving', 'stop_at', 'stop_done',
    'destination_pending', 'destination_driving', 'destination_at', 'destination_done',
]

export type TripPhase = 'scheduled' | 'crew_assigned' | 'on_the_way' | 'arrived' | 'in_progress' | 'completed' | 'cancelled'

/** Customer-facing moments that get a Fort Lox notification (at most once each per trip). */
export type TripNotice = 'booked' | 'crew_assigned' | 'on_the_way' | 'completed' | 'cancelled_by_partner' | 'cancelled'
    /** Staff alerts (Fort Lox team), recorded the same way so each is sent once. */
    | 'staff_booked' | 'staff_inbound'
export type StaffNotice = 'staff_booked' | 'staff_inbound'
export type CustomerTripNotice = Exclude<TripNotice, StaffNotice>

export type GeoPoint = { lat: number, lng: number }
export type CrewLocation = GeoPoint & { heading: number | null, recordedAt: string | null }

const validPoint = (lat: unknown, lng: unknown): GeoPoint | null =>
    typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
        ? { lat, lng } : null

/** Lugg sends [longitude, latitude] pairs (GeoJSON order). */
export function pointFromLngLat(value: unknown): GeoPoint | null {
    return Array.isArray(value) && value.length >= 2 ? validPoint(value[1], value[0]) : null
}

/** Reads the crew position whatever shape Lugg uses ([lng, lat], {coordinates}, {latitude, longitude} or {lat, lng}). */
export function crewLocationFrom(crew: LuggCrew | null | undefined): CrewLocation | null {
    const raw = crew?.location
    if (!raw) return null
    const point = Array.isArray(raw) ? pointFromLngLat(raw)
        : pointFromLngLat(raw.coordinates) ?? validPoint(raw.latitude ?? raw.lat, raw.longitude ?? raw.lng)
    if (!point) return null
    const heading = typeof crew?.heading === 'number' && Number.isFinite(crew.heading) ? crew.heading : null
    return { ...point, heading, recordedAt: crew?.location_recorded_at ?? null }
}

export type BookingSummary = {
    luggState: LuggBooking['state']
    dispatchState: LuggDispatchState | null
    cancellationType: string | null
    phase: TripPhase
    progress: number
    crewName: string | null
    crewPhone: string | null
    crewEta: string | null
    crewLocation: CrewLocation | null
    vehicleType: string | null
    finalFareCents: number | null
    proofPhotoUrls: string[]
    /** Order should move to In Transit (crew is driving / has the boxes). */
    orderInTransit: boolean
}

export function dispatchIndex(state: string | null | undefined) {
    const index = DISPATCH_ORDER.indexOf(state as LuggDispatchState)
    return index < 0 ? 0 : index
}

export function summarizeBooking(booking: LuggBooking, direction: TripDirection): BookingSummary {
    const dispatchState = booking.dispatch_state ?? booking.dispatch?.state ?? null
    const index = dispatchIndex(dispatchState)
    const customerStop = direction === 'to_storage' ? 'origin' : 'destination'
    let phase: TripPhase
    let progress: number
    if (booking.state === 'completed') {
        phase = 'completed'; progress = 10_000
    } else if (booking.state === 'cancelled') {
        phase = 'cancelled'; progress = 10_000
    } else if (booking.state === 'dispatched') {
        progress = 1000 + index
        if (dispatchState === `${customerStop}_driving`) phase = 'on_the_way'
        else if (dispatchState === `${customerStop}_at`) phase = 'arrived'
        else if (index === 0) phase = 'crew_assigned'
        else phase = 'in_progress'
    } else {
        phase = 'scheduled'; progress = 0
    }
    const members = booking.crew?.members?.map(member => member.first_name).filter(Boolean) ?? []
    const proof = new Set<string>()
    for (const event of booking.dispatch?.events ?? []) for (const url of event.photo_urls ?? []) proof.add(url)
    return {
        luggState: booking.state,
        dispatchState,
        cancellationType: booking.cancellation_type ?? null,
        phase,
        progress,
        crewName: members.length ? members.join(' & ') : null,
        crewPhone: booking.crew?.phone_number ?? null,
        crewEta: booking.crew?.eta ?? null,
        crewLocation: crewLocationFrom(booking.crew),
        vehicleType: booking.crew?.vehicle_type ?? null,
        finalFareCents: Number.isInteger(booking.fare?.total) ? booking.fare!.total : null,
        proofPhotoUrls: [...proof],
        orderInTransit: booking.state === 'dispatched' && index >= dispatchIndex('origin_driving'),
    }
}

/** Which notice (if any) this phase should trigger. */
export function noticeForPhase(phase: TripPhase): CustomerTripNotice | null {
    if (phase === 'crew_assigned') return 'crew_assigned'
    if (phase === 'on_the_way') return 'on_the_way'
    if (phase === 'completed') return 'completed'
    if (phase === 'cancelled') return 'cancelled_by_partner'
    return null
}
