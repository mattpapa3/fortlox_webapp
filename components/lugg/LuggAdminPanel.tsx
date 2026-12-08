'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatEta, formatWindow, luggFetch, usd, VEHICLE_LABELS, type DemoRole, type PublicTrip } from './luggApi'

type Props = { tripId?: string, orderId?: string, demoRole?: DemoRole, initialTrip?: PublicTrip }

/** Staff view of one Lugg trip: live status, partner cost vs price, review flag and actions. */
export default function LuggAdminPanel({ tripId, orderId, demoRole = null, initialTrip }: Props) {
    const [trip, setTrip] = useState<PublicTrip | null>(initialTrip ?? null)
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const id = tripId ?? trip?.id

    const load = useCallback(async () => {
        try {
            const result = id
                ? await luggFetch<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(id)}?sync=1`, { demoRole })
                : await luggFetch<{ trip: PublicTrip | null }>(`/api/lugg/trips?orderId=${encodeURIComponent(orderId!)}`, { demoRole })
            if (result.trip) setTrip(result.trip)
        } catch (err) {
            setError((err as Error).message)
        }
    }, [id, orderId, demoRole])

    useEffect(() => {
        const first = setTimeout(load, 0)
        const timer = setInterval(load, 6000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [load])

    async function act(action: 'review' | 'cancel' | 'sync') {
        if (!trip) return
        setBusy(action)
        setError(null)
        try {
            const result = await luggFetch<{ trip: PublicTrip }>(`/api/lugg/trips/${trip.id}`, { method: 'POST', demoRole, body: JSON.stringify({ action }) })
            if (result.trip) setTrip(result.trip)
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(null)
        }
    }

    if (!trip) return error ? <div className="text-sm text-[#b91c1c]">{error}</div> : null

    const margin = trip.finalFareCents != null && !trip.coveredByAddOn ? trip.priceCents - trip.finalFareCents : null
    const canCancel = trip.status === 'booked' && (!trip.phase || ['scheduled', 'crew_assigned'].includes(trip.phase))

    return (
        <div className="rounded-lg border border-[#d9dfda] bg-white p-4 space-y-3" data-testid="lugg-admin-panel">
            <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-[#1d3557]">Lugg crew · {trip.direction === 'to_storage' ? 'Pickup to storage' : 'Delivery to customer'}</h3>
                <span className="text-xs font-bold uppercase rounded px-2 py-1 bg-[#eff6ff] text-[#1d3557]">{trip.status}{trip.phase ? ` · ${trip.phase.replace(/_/g, ' ')}` : ''}</span>
            </div>
            {trip.needsReview && (
                <div className="rounded border border-[#fde68a] bg-[#fffbeb] p-3 text-sm text-[#92400e]">
                    <b>Needs review:</b> {trip.reviewReason}
                </div>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-[#5f665f]">Window</dt><dd>{formatWindow(trip.windowStart, trip.windowEnd)}</dd>
                <dt className="text-[#5f665f]">Address</dt><dd>{trip.address.street}{trip.address.unit ? `, ${trip.address.unit}` : ''}, {trip.address.city}</dd>
                <dt className="text-[#5f665f]">Vehicle</dt><dd>{VEHICLE_LABELS[trip.product] ?? trip.product}{trip.vehicleType ? ` (${trip.vehicleType.replace(/_/g, ' ')})` : ''}</dd>
                <dt className="text-[#5f665f]">Customer paid</dt><dd>{trip.coveredByAddOn ? 'Add-on (no charge)' : `${usd(trip.priceCents)} · ${trip.paymentStatus}`}</dd>
                <dt className="text-[#5f665f]">Lugg estimate</dt><dd>{trip.fareLowCents != null ? `${usd(trip.fareLowCents)} – ${usd(trip.fareHighCents!)}` : '—'}</dd>
                <dt className="text-[#5f665f]">Lugg final</dt><dd>{trip.finalFareCents != null ? usd(trip.finalFareCents) : 'after completion'}{margin != null ? ` · margin ${usd(margin)}` : ''}</dd>
                <dt className="text-[#5f665f]">Crew</dt><dd>{trip.crewName ?? '—'}{trip.crewPhone ? ` · ${trip.crewPhone}` : ''}{formatEta(trip.crewEta) ? ` · ETA ${formatEta(trip.crewEta)}` : ''}</dd>
                <dt className="text-[#5f665f]">Lugg booking</dt><dd className="truncate">{trip.confirmationCode ?? '—'} {trip.dispatchState ? `(${trip.dispatchState})` : ''}</dd>
                <dt className="text-[#5f665f]">Messages sent</dt><dd>{trip.noticesSent?.length ? trip.noticesSent.join(', ').replace(/_/g, ' ') : 'none yet'}</dd>
            </dl>
            {(trip.proofPhotoUrls ?? []).length > 0 && (
                <div>
                    <div className="text-sm text-[#5f665f] mb-1">Lugg proof photos</div>
                    <div className="flex gap-2 overflow-x-auto">
                        {(trip.proofPhotoUrls ?? []).map(url => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Proof" className="h-20 w-20 object-cover rounded border border-[#d9dfda]" /></a>
                        ))}
                    </div>
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => act('sync')} disabled={busy !== null || !trip.luggBookingId} className="px-3 py-2 text-sm rounded border border-[#d9dfda] hover:bg-[#f5f7f2] disabled:opacity-50">{busy === 'sync' ? 'Refreshing…' : 'Refresh from Lugg'}</button>
                {trip.needsReview && <button type="button" onClick={() => act('review')} disabled={busy !== null} className="px-3 py-2 text-sm rounded bg-[#15803d] text-white font-bold disabled:opacity-50">{busy === 'review' ? 'Saving…' : 'Mark reviewed'}</button>}
                {canCancel && <button type="button" onClick={() => act('cancel')} disabled={busy !== null} className="px-3 py-2 text-sm rounded bg-[#b91c1c] text-white font-bold disabled:opacity-50">{busy === 'cancel' ? 'Cancelling…' : 'Cancel Lugg job & refund'}</button>}
            </div>
            {error && <div className="text-sm text-[#b91c1c]" role="alert">{error}</div>}
        </div>
    )
}
