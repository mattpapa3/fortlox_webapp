import { getEasternClock } from '@/utils/time'
import type { PublicTrip } from '../luggApi'

export type BoardOrder = {
    order_id: string
    type: string
    transport_method: string
    fulfillment_provider?: string | null
    status: string
    scheduled_date: string | null
    scheduled_time: string | null
    updated_at: string
    profiles: { name: string | null, email: string | null } | null
    order_boxes: { box_id: string }[]
    pickup_name?: string | null
    needs_review?: boolean
    review_reason?: string | null
}

export type Provider = 'Lugg' | 'Self-service' | 'Fort Lox'

type BoardEntry = {
    provider: Provider
    date: string
    time: string
    attention: boolean
    active: boolean
    cancelled: boolean
    completedAt: number | null
} & ({ trip: PublicTrip, order?: never } | { order: BoardOrder, trip?: never })

export function boardEntries(orders: BoardOrder[], trips: PublicTrip[]): BoardEntry[] {
    // The live feed only includes recent trips. Keep older linked orders in the history.
    const byId = new Map(orders.map(order => [order.order_id, order]))
    const entries: BoardEntry[] = trips.map(trip => ({
        trip, provider: 'Lugg',
        ...getEasternClock(new Date(trip.windowStart)),
        attention: !!trip.needsReview,
        active: ['pending_payment', 'booking', 'booked', 'cancelling'].includes(trip.status),
        cancelled: trip.status === 'cancelled' || trip.status === 'failed',
        completedAt: trip.status === 'completed'
            ? Date.parse((trip.orderId && byId.get(trip.orderId)?.updated_at) || trip.updatedAt || trip.windowStart)
            : null,
    }))
    for (const trip of trips) if (trip.orderId) byId.delete(trip.orderId)
    for (const order of byId.values()) {
        const cancelled = order.status === 'Cancelled'
        const completed = order.status === 'Completed'
        entries.push({
            order,
            provider: order.fulfillment_provider === 'lugg' ? 'Lugg' : order.transport_method === 'Customer' ? 'Self-service' : 'Fort Lox',
            date: order.scheduled_date ?? '',
            time: order.scheduled_time ?? '',
            attention: !!order.needs_review || order.status === 'Waiting for Approval',
            active: !cancelled && !completed,
            cancelled,
            // Manual completion writes updated_at, including for orders without an appointment.
            completedAt: completed ? Date.parse(order.updated_at || order.scheduled_date || '') : null,
        })
    }
    return entries
}

export function groupEntries(entries: BoardEntry[], now: number) {
    const today = getEasternClock(new Date(now)).date
    const weekAgo = now - 7 * 86400000
    const byAppointment = (a: BoardEntry, b: BoardEntry) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
    return {
        attention: entries.filter(item => item.attention).sort(byAppointment),
        today: entries.filter(item => item.date === today && !item.cancelled).sort(byAppointment),
        upcoming: entries.filter(item => item.active && item.date > today).sort(byAppointment),
        done: entries.filter(item => item.completedAt !== null && item.completedAt >= weekAgo)
            .sort((a, b) => b.completedAt! - a.completedAt!),
        all: [...entries].sort((a, b) => byAppointment(b, a)),
    }
}
