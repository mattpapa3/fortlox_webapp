'use client'
/* eslint-disable @next/next/no-img-element -- proof photos come through our own photo proxy */

import { useCallback, useMemo, useState } from 'react'
import TileMap, { type MapLine, type MapMarker } from '../designA/TileMap'
import { MapPinGlyph, TruckGlyph, IconPhone, IconClose } from '../designA/icons'
import { dayText, timeOf, usd, vehicleName, windowText } from '../designA/format'
import { TRIP_STEPS, stageLabel, stageTone, tripStage } from '../designA/stage'
import { luggFetch, type DemoRole, type PublicTrip } from '../luggApi'
import { warehouseTimingText } from '@/utils/lugg/warehouseTiming'
import type { Insets, LatLng } from '@/utils/lugg/mapMath'
import '../designA/designA.css'
import './staff.css'

const LOGO = '/assets/fortlox-new-logo.png'
const NO_INSETS: Insets = { top: 24, right: 24, bottom: 24, left: 24 }

export const tripKind = (trip: Pick<PublicTrip, 'direction'>) => trip.direction === 'to_storage' ? 'Pickup' : 'Delivery'

export function paymentLabel(trip: PublicTrip) {
    if (trip.coveredByAddOn) return 'Add-on'
    const price = usd(trip.priceCents)
    switch (trip.paymentStatus) {
        case 'pending': return 'Awaiting payment'
        case 'authorized': return `Card held ${price}`
        case 'captured': return `Paid ${price}`
        case 'released': return 'Hold released'
        case 'refunded': return `Refunded ${price}`
        case 'capture_failed': return 'Charge failed'
        default: return price
    }
}

const NOTICE_NAMES: Record<string, string> = {
    booked: 'Booking confirmed', crew_assigned: 'Crew assigned', on_the_way: 'Crew on the way', arrived: 'Crew arrived',
    completed: 'Trip done', cancelled: 'Cancelled', reminder: 'Reminder',
}

type Props = {
    trip: PublicTrip
    demoRole?: DemoRole
    /** Called with the updated trip after an action (mark reviewed, cancel, refresh). */
    onChange?: (trip: PublicTrip) => void
    onClose?: () => void
    /** Link to the full order (staff dashboard). */
    orderHref?: string | null
}

/** Staff view of one trip, in the same design and words as the customer's tracking screen. */
export default function StaffTripDetail({ trip, demoRole = null, onChange, onClose, orderHref }: Props) {
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [confirmCancel, setConfirmCancel] = useState(false)
    const stage = tripStage(trip)
    const tone = stageTone(trip)
    const live = stage.key === 'enroute' || stage.key === 'arrived'
    const crew = trip.crewLocation
    const canCancel = trip.status === 'booked' && (!trip.phase || ['scheduled', 'crew_assigned'].includes(trip.phase))
    const margin = trip.finalFareCents != null && !trip.coveredByAddOn ? trip.priceCents - trip.finalFareCents : null
    const customerNotices = (trip.noticesSent ?? []).filter(notice => !notice.startsWith('staff_'))
    const staffNotices = (trip.noticesSent ?? []).filter(notice => notice.startsWith('staff_'))

    const act = useCallback(async (action: 'review' | 'cancel' | 'sync') => {
        setBusy(action); setError(null)
        try {
            const result = await luggFetch<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(trip.id)}`, { method: 'POST', demoRole, body: JSON.stringify({ action }) })
            if (result.trip) onChange?.({ ...trip, ...result.trip, customer: trip.customer, boxes: trip.boxes })
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(null)
        }
    }, [demoRole, onChange, trip])

    const map = useMemo(() => {
        const markers: MapMarker[] = []
        const lines: MapLine[] = []
        const home = trip.customerPoint, wh = trip.warehousePoint
        if (home) markers.push({ id: 'home', at: home, z: 3, node: <div className="pin"><MapPinGlyph /></div> })
        if (wh) markers.push({ id: 'wh', at: wh, z: 2, node: <div className="wh"><img src={LOGO} alt="Fort Lox storage" /></div> })
        if (home && wh) lines.push({ id: 'route', points: [live && crew ? crew : wh, home], color: '#233f8b', width: 5, casing: '#ffffff' })
        if (crew && live) markers.push({ id: 'crew', at: crew, z: 4, node: <div className="truck"><div className="pulse" /><TruckGlyph rotate={(crew.heading ?? 90) - 90} /></div> })
        const fit = [live && crew ? crew : wh, home].filter((point): point is LatLng => !!point)
        return { markers, lines, fit }
    }, [crew, live, trip.customerPoint, trip.warehousePoint])
    const fitKey = `${trip.id}|${stage.key}|${crew ? `${crew.lat.toFixed(4)},${crew.lng.toFixed(4)}` : ''}`

    return (
        <div className="fls-detail">
            <header className="fls-dhead">
                <div>
                    <div className="fls-kicker">{tripKind(trip)} · {trip.boxCount} box{trip.boxCount === 1 ? '' : 'es'}</div>
                    <h3>{dayText(trip.windowStart)}, {windowText(trip.windowStart, trip.windowEnd)}</h3>
                </div>
                <span className={`fls-badge ${tone}`}>{tone === 'live' && <i className="dot" />}{stageLabel(trip)}</span>
                {onClose && <button className="fls-x" onClick={onClose} aria-label="Close"><IconClose size={18} /></button>}
            </header>

            {trip.needsReview && (
                <div className="fls-attn" role="alert">
                    <div><b>Needs attention.</b> {trip.reviewReason}</div>
                    <button className="fls-btn ok" onClick={() => act('review')} disabled={busy !== null}>{busy === 'review' ? 'Saving…' : 'Mark reviewed'}</button>
                </div>
            )}

            {(trip.customerPoint || trip.warehousePoint) && (
                <div className="fla fla-embed">
                    <TileMap fit={map.fit} fitKey={fitKey} getInsets={() => NO_INSETS} markers={map.markers} lines={map.lines} singleZoom={14} />
                </div>
            )}

            {stage.idx >= 0 && (
                <div className="fla fla-inline">
                    <div className="prog">{TRIP_STEPS.map((label, i) => <i key={label} className={i < stage.idx || stage.key === 'done' ? 'done' : i === stage.idx ? 'now' : ''} />)}</div>
                    <div className="prog-l">{TRIP_STEPS.map((label, i) => <span key={label} className={i === stage.idx ? 'on' : ''}>{label}</span>)}</div>
                </div>
            )}

            <div className="fls-grid">
                <section>
                    <h4>Customer</h4>
                    {trip.customer?.name && <p className="strong">{trip.customer.name}</p>}
                    <p>{trip.address.street}{trip.address.unit ? `, ${trip.address.unit}` : ''}<br />{trip.address.city}, {trip.address.state} {trip.address.zip}</p>
                    {trip.customer?.phone && <p><a href={`tel:${trip.customer.phone}`} className="fls-link"><IconPhone size={15} /> {trip.customer.phone}</a></p>}
                    {trip.customer?.email && <p className="muted">{trip.customer.email}</p>}
                </section>
                <section>
                    <h4>Boxes</h4>
                    {trip.boxes?.length
                        ? <ul>{trip.boxes.map(box => <li key={box.id}><span className="strong">{box.label}</span>{box.size ? <span className="muted"> · {box.size}</span> : null}</li>)}</ul>
                        : <p>{trip.boxCount} box{trip.boxCount === 1 ? '' : 'es'}</p>}
                    {trip.status === 'booked' || trip.status === 'booking'
                        ? <p className="fls-when">{warehouseTimingText(trip)}</p>
                        : <p className="muted">{trip.direction === 'to_storage' ? 'Coming to storage' : 'Leaving storage'}</p>}
                </section>
                <section>
                    <h4>Crew</h4>
                    <p className="strong">{trip.crewName ?? 'Not assigned yet'}</p>
                    <p>{vehicleName(trip.product, trip.vehicleType)}</p>
                    {trip.crewPhone && <p><a href={`tel:${trip.crewPhone}`} className="fls-link"><IconPhone size={15} /> {trip.crewPhone}</a></p>}
                    {trip.crewEta && trip.status === 'booked' && <p>Arrives about {timeOf(trip.crewEta)}</p>}
                    {trip.confirmationCode && <p className="muted">Partner ref {trip.confirmationCode}</p>}
                </section>
                <section>
                    <h4>Money</h4>
                    <p className="strong">{paymentLabel(trip)}</p>
                    {trip.fareLowCents != null && <p>Partner estimate {usd(trip.fareLowCents)} to {usd(trip.fareHighCents!)}</p>}
                    <p>Partner final {trip.finalFareCents != null ? usd(trip.finalFareCents) : 'after the trip'}</p>
                    {margin != null && <p className={margin < 0 ? 'bad' : 'good'}>Margin {usd(margin)}</p>}
                </section>
            </div>

            {(trip.proofPhotos.length > 0 || trip.rating) && (
                <div className="fls-grid">
                    {trip.proofPhotos.length > 0 && (
                        <section className="wide">
                            <h4>Proof photos</h4>
                            <div className="fls-photos">{trip.proofPhotos.map(url => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Proof from the crew" /></a>)}</div>
                        </section>
                    )}
                    {trip.rating != null && (
                        <section>
                            <h4>Customer rating</h4>
                            <p className="stars" aria-label={`${trip.rating} of 5 stars`}>{'★'.repeat(trip.rating)}<span>{'★'.repeat(5 - trip.rating)}</span></p>
                            {trip.ratingTags.length > 0 && <p className="muted">{trip.ratingTags.join(' · ')}</p>}
                        </section>
                    )}
                </div>
            )}

            <section className="fls-notices">
                <h4>Messages</h4>
                <p>{customerNotices.length ? customerNotices.map(notice => NOTICE_NAMES[notice] ?? notice.replace(/_/g, ' ')).join(' · ') : 'None yet'}</p>
                {staffNotices.length > 0 && <p className="muted">Team alerted: {staffNotices.map(notice => notice === 'staff_booked' ? 'new booking' : 'crew heading to storage').join(' · ')}</p>}
            </section>

            <div className="fls-actions">
                <button className="fls-btn" onClick={() => act('sync')} disabled={busy !== null || !trip.luggBookingId}>{busy === 'sync' ? 'Refreshing…' : 'Refresh status'}</button>
                {orderHref && <a className="fls-btn" href={orderHref}>Open order</a>}
                {canCancel && !confirmCancel && <button className="fls-btn danger" onClick={() => setConfirmCancel(true)} disabled={busy !== null}>Cancel trip and refund</button>}
                {canCancel && confirmCancel && <>
                    <button className="fls-btn danger" onClick={() => { setConfirmCancel(false); void act('cancel') }} disabled={busy !== null}>
                        {busy === 'cancel' ? 'Cancelling…' : trip.coveredByAddOn || trip.paymentStatus !== 'captured' ? 'Yes, cancel the trip' : `Yes, cancel and refund ${usd(trip.priceCents)}`}
                    </button>
                    <button className="fls-btn" onClick={() => setConfirmCancel(false)}>Keep trip</button>
                </>}
            </div>
            {error && <p className="fls-error" role="alert">{error}</p>}
        </div>
    )
}
