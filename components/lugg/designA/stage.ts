import type { PublicTrip } from '../luggApi'

// One rule for "where is this trip", shared by the customer screens and the staff board, so both
// always say the same thing (Booked → On the way → Arrived → Done).

export const TRIP_STEPS = ['Booked', 'On the way', 'Arrived', 'Done'] as const

export type StageKey = 'confirming' | 'cancelling' | 'ended' | 'done' | 'enroute' | 'arrived' | 'loaded' | 'collecting' | 'booked'

/** Where the trip is, as the four steps the customer sees (idx into TRIP_STEPS, -1 when it ended without a trip). */
export function tripStage(trip: Pick<PublicTrip, 'status' | 'phase' | 'direction'>): { key: StageKey, idx: number } {
    if (trip.status === 'pending_payment' || trip.status === 'booking') return { key: 'confirming', idx: 0 }
    if (trip.status === 'cancelling') return { key: 'cancelling', idx: 0 }
    if (trip.status === 'cancelled' || trip.status === 'failed') return { key: 'ended', idx: -1 }
    if (trip.status === 'completed') return { key: 'done', idx: 3 }
    if (trip.phase === 'on_the_way') return { key: 'enroute', idx: 1 }
    if (trip.phase === 'arrived') return { key: 'arrived', idx: 2 }
    if (trip.phase === 'in_progress') return trip.direction === 'to_storage' ? { key: 'loaded', idx: 2 } : { key: 'collecting', idx: 0 }
    return { key: 'booked', idx: 0 }
}

/** Short status for a badge, in the customer's words. */
export function stageLabel(trip: Pick<PublicTrip, 'status' | 'phase' | 'direction'>): string {
    switch (tripStage(trip).key) {
        case 'confirming': return trip.status === 'pending_payment' ? 'Waiting for payment' : 'Confirming crew'
        case 'cancelling': return 'Cancelling'
        case 'ended': return trip.status === 'failed' ? 'Not booked' : 'Cancelled'
        case 'done': return 'Done'
        case 'enroute': return 'On the way'
        case 'arrived': return 'Arrived'
        case 'loaded': return 'Loaded, heading to storage'
        case 'collecting': return 'Collecting boxes at storage'
        default: return 'Booked'
    }
}

/** Badge colour family for a stage. */
export function stageTone(trip: Pick<PublicTrip, 'status' | 'phase' | 'direction'>): 'live' | 'done' | 'muted' | 'wait' {
    const key = tripStage(trip).key
    if (key === 'enroute' || key === 'arrived' || key === 'loaded' || key === 'collecting') return 'live'
    if (key === 'done') return 'done'
    if (key === 'ended') return 'muted'
    return 'wait'
}
