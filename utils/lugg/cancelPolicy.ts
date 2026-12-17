import { formatUsd } from './pricing'
import type { LuggTrip } from './store'

// THE cancellation rule for Lugg trips. The service decides refunds with it, and the cancel
// pop-ups (web and app) show its text, served by /api/lugg/trips, so wording and logic can't drift.

export type CancelPolicy = {
    /** False once the crew is on the way or the trip is no longer booked. */
    canCancelOnline: boolean
    /** True if cancelling right now refunds the customer in full. */
    refundable: boolean
    /** Last moment for a full refund (window start minus the free-cancel hours). */
    refundCutoffAt: string
    /** What the customer paid that is at stake (0 for add-on or unpaid trips). */
    amountCents: number
    /** One or two sentences for the cancel pop-up. */
    text: string
}

type PolicyTrip = Pick<LuggTrip, 'status' | 'phase' | 'windowStart' | 'priceCents' | 'coveredByAddOn' | 'paymentStatus'>

const CANCELLABLE_PHASES = ['scheduled', 'crew_assigned']
export const CREW_ON_THE_WAY_NOTICE = 'Your crew is already on the way, so this can no longer be cancelled online. Please call Fort Lox.'

export function formatCutoff(iso: string, timeZone = 'America/New_York') {
    return new Intl.DateTimeFormat('en-US', {
        timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    }).format(new Date(iso))
}

export function cancelPolicy(
    trip: PolicyTrip,
    { now = new Date(), freeCancelHours = 24, by = 'customer', timeZone = 'America/New_York' }:
        { now?: Date, freeCancelHours?: number, by?: 'customer' | 'staff', timeZone?: string } = {},
): CancelPolicy {
    const refundCutoffAt = new Date(Date.parse(trip.windowStart) - freeCancelHours * 3600000).toISOString()
    const amountCents = trip.coveredByAddOn || trip.paymentStatus !== 'captured' ? 0 : trip.priceCents
    const canCancelOnline = trip.status === 'booked' && (!trip.phase || CANCELLABLE_PHASES.includes(trip.phase))
    const refundable = by === 'staff' || now.getTime() <= Date.parse(refundCutoffAt) || amountCents === 0
    const amount = formatUsd(amountCents)
    const cutoff = formatCutoff(refundCutoffAt, timeZone)

    let text: string
    if (trip.status !== 'booked') text = 'This trip is no longer scheduled, so it cannot be cancelled. Please contact Fort Lox with any questions.'
    else if (!canCancelOnline) text = CREW_ON_THE_WAY_NOTICE
    else if (amountCents === 0) text = 'This trip has no charge, so there is nothing to refund and no fee to cancel.'
    else if (by === 'staff') text = `Staff cancellation: the customer is refunded ${amount} in full.`
    else if (refundable) text = `You'll get a full refund of ${amount}. Free cancellation ends ${cutoff} (${freeCancelHours} hours before your window). After that, the ${amount} is not refunded.`
    else text = `Your window starts in less than ${freeCancelHours} hours (free cancellation ended ${cutoff}), so the ${amount} you paid will not be refunded if you cancel.`

    return { canCancelOnline, refundable, refundCutoffAt, amountCents, text }
}

/**
 * The cancellation line on "Review and pay", before the trip exists. Same rule and cutoff as
 * cancelPolicy() so what the customer is told when booking matches what happens on cancel.
 */
export function bookingCancelNote(
    choice: { windowStart: string, priceCents: number, coveredByAddOn: boolean },
    { now = new Date(), freeCancelHours = 24, timeZone = 'America/New_York' }: { now?: Date, freeCancelHours?: number, timeZone?: string } = {},
): string {
    const policy = cancelPolicy({ status: 'booked', phase: 'scheduled', windowStart: choice.windowStart, priceCents: choice.priceCents, coveredByAddOn: choice.coveredByAddOn, paymentStatus: 'captured' }, { now, freeCancelHours, timeZone })
    if (policy.amountCents === 0) return 'Free to cancel any time before your crew is on the way.'
    if (!policy.refundable) return `This time is less than ${freeCancelHours} hours away, so it can't be refunded if you cancel.`
    return `Free cancellation until ${formatCutoff(policy.refundCutoffAt, timeZone)}. You can't cancel once your crew is on the way.`
}
