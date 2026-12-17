'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatEta, formatWindow, luggFetch, usd, VEHICLE_LABELS, type DemoRole, type PublicTrip } from './luggApi'

type Props = {
    tripId?: string
    orderId?: string
    demoRole?: DemoRole
    compact?: boolean
    /** Link to the live tracking screen for this trip (the dashboard passes /dashboard/trip?trip=...). */
    trackHref?: (tripId: string) => string
    onChange?: (trip: PublicTrip) => void
}

const STEPS: { key: string, label: string }[] = [
    { key: 'booked', label: 'Booked' },
    { key: 'crew_assigned', label: 'Crew assigned' },
    { key: 'on_the_way', label: 'On the way' },
    { key: 'done', label: 'Done' },
]

function stepIndex(trip: PublicTrip) {
    if (trip.status === 'completed' || trip.phase === 'completed') return 3
    if (trip.phase === 'on_the_way' || trip.phase === 'arrived' || trip.phase === 'in_progress') return 2
    if (trip.phase === 'crew_assigned') return 1
    return 0
}

const ACTIVE = ['pending_payment', 'booking', 'booked', 'cancelling']

export default function LuggTripStatus({ tripId, orderId, demoRole = null, compact = false, trackHref, onChange }: Props) {
    const [trip, setTrip] = useState<PublicTrip | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [cancelling, setCancelling] = useState(false)
    const [confirmingCancel, setConfirmingCancel] = useState(false)
    // Kept in a ref so a parent passing an inline callback does not restart polling every render.
    const onChangeRef = useRef(onChange)
    useEffect(() => { onChangeRef.current = onChange }, [onChange])

    const load = useCallback(async () => {
        try {
            const result = tripId
                ? await luggFetch<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(tripId)}?sync=1`, { demoRole })
                : await luggFetch<{ trip: PublicTrip | null }>(`/api/lugg/trips?orderId=${encodeURIComponent(orderId!)}`, { demoRole })
            if (result.trip) { setTrip(result.trip); onChangeRef.current?.(result.trip) }
            setError(null)
        } catch (err) {
            setError((err as Error).message)
        }
    }, [tripId, orderId, demoRole])

    useEffect(() => {
        const first = setTimeout(load, 0)
        // Poll while the trip is moving. Webhooks update the server; polling also pulls from Lugg (?sync=1).
        const timer = setInterval(() => { if (!trip || ACTIVE.includes(trip.status)) load() }, 5000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [load, trip?.status]) // eslint-disable-line react-hooks/exhaustive-deps

    async function cancel() {
        if (!trip) return
        setConfirmingCancel(false)
        setCancelling(true)
        try {
            const result = await luggFetch<{ trip: PublicTrip, refunded: boolean }>(`/api/lugg/trips/${trip.id}`, { method: 'POST', demoRole, body: JSON.stringify({ action: 'cancel' }) })
            setTrip(result.trip)
            onChangeRef.current?.(result.trip)
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setCancelling(false)
        }
    }

    if (!trip) return error ? <div className="text-sm text-[#b91c1c]">{error}</div> : <div className="text-sm text-[#5f665f]">Loading delivery status…</div>

    const what = trip.direction === 'to_storage' ? 'Pickup' : 'Delivery'
    const current = stepIndex(trip)
    const canCancel = trip.status === 'booked' && (!trip.phase || ['scheduled', 'crew_assigned'].includes(trip.phase))
    const eta = formatEta(trip.crewEta)

    if (trip.status === 'pending_payment' || trip.status === 'booking') {
        return <div className="rounded border border-[#d9dfda] bg-[#f5f7f2] p-3 text-sm" data-testid="lugg-status">Confirming your {what.toLowerCase()} with a crew…</div>
    }
    if (trip.status === 'failed') {
        return <div className="rounded border border-[#fecaca] bg-[#fef2f2] p-3 text-sm text-[#b91c1c]" data-testid="lugg-status">{trip.failureReason || 'We could not book this trip.'} {trip.paymentStatus === 'released' ? 'Your card was not charged.' : ''}</div>
    }
    if (trip.status === 'cancelling') {
        return <div className="rounded border border-[#d9dfda] bg-[#f5f7f2] p-3 text-sm" data-testid="lugg-status">Cancelling your {what.toLowerCase()}…</div>
    }
    if (trip.status === 'cancelled') {
        return <div className="rounded border border-[#d9dfda] bg-[#f5f7f2] p-3 text-sm" data-testid="lugg-status">{what} cancelled.{trip.paymentStatus === 'refunded' ? ' The trip fee was refunded.' : ''}{trip.phase === 'cancelled' && trip.failureReason !== 'Cancelled by Fort Lox' ? ' The Fort Lox team will contact you to reschedule.' : ''}</div>
    }

    return (
        <div className={`rounded border border-[#d9dfda] bg-white ${compact ? 'p-3' : 'p-4'} space-y-3`} data-testid="lugg-status">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <div className="font-bold text-[#111111]">{what} · {formatWindow(trip.windowStart, trip.windowEnd)}</div>
                    <div className="text-xs text-[#5f665f]">
                        {trip.boxCount} box{trip.boxCount === 1 ? '' : 'es'} · {VEHICLE_LABELS[trip.product] ?? trip.product}
                        {trip.confirmationCode ? ` · Confirmation ${trip.confirmationCode}` : ''}
                        {!trip.coveredByAddOn ? ` · ${usd(trip.priceCents)}` : ' · Covered by add-on'}
                    </div>
                </div>
                {trackHref && (trip.status === 'booked' || trip.status === 'completed') && (
                    <a href={trackHref(trip.id)} className="shrink-0 text-sm font-bold text-[#1b58a6] hover:underline">{trip.status === 'completed' ? 'View trip ›' : 'Track live ›'}</a>
                )}
                {canCancel && !compact && (
                    <button type="button" onClick={() => setConfirmingCancel(true)} disabled={cancelling || confirmingCancel} className="text-sm font-bold text-[#b91c1c] hover:underline disabled:opacity-60">{cancelling ? 'Cancelling…' : 'Cancel'}</button>
                )}
            </div>
            {confirmingCancel && (
                <div className="rounded border border-[#fde68a] bg-[#fffbeb] p-3 text-sm" data-testid="lugg-cancel-policy">
                    <p className="text-[#111111]">{trip.cancelPolicy?.text ?? 'Checking the refund rule…'}</p>
                    <div className="mt-2 flex gap-3">
                        <button type="button" onClick={cancel} disabled={!trip.cancelPolicy} className="font-bold text-[#b91c1c] hover:underline disabled:opacity-60">Yes, cancel</button>
                        <button type="button" onClick={() => setConfirmingCancel(false)} className="font-bold text-[#1d3557] hover:underline">Keep it</button>
                    </div>
                </div>
            )}
            <ol className="grid grid-cols-4 gap-1" aria-label="Trip progress">
                {STEPS.map((step, index) => (
                    <li key={step.key} className="text-center">
                        <div className={`h-1.5 rounded ${index <= current ? 'bg-[#2563eb]' : 'bg-[#e5e7eb]'}`} />
                        <div className={`mt-1 text-[11px] ${index === current ? 'font-bold text-[#1d3557]' : 'text-[#5f665f]'}`}>{step.label}</div>
                    </li>
                ))}
            </ol>
            {(trip.crewName || eta) && trip.status !== 'completed' && (
                <div className="text-sm text-[#111111]">
                    {trip.crewName ? <>Crew: <b>{trip.crewName}</b></> : null}
                    {eta ? <> · Arriving around <b>{eta}</b></> : null}
                </div>
            )}
            {trip.status === 'completed' && trip.proofPhotos.length > 0 && !compact && (
                <div className="flex gap-2 overflow-x-auto">
                    {trip.proofPhotos.slice(0, 4).map(url => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Completion photo" className="h-20 w-20 object-cover rounded border border-[#d9dfda]" /></a>
                    ))}
                </div>
            )}
            {error && <div className="text-sm text-[#b91c1c]" role="alert">{error}</div>}
        </div>
    )
}
