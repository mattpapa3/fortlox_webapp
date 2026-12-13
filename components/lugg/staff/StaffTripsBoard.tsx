'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { dayText, localDate, windowText } from '../designA/format'
import { IconChev } from '../designA/icons'
import { stageLabel, stageTone } from '../designA/stage'
import { luggFetch, type DemoRole, type PublicTrip } from '../luggApi'
import StaffTripDetail, { paymentLabel, tripKind } from './StaffTripDetail'
import { warehouseTimingText } from '@/utils/lugg/warehouseTiming'
import './staff.css'

// Staff board for Fort Lox pickups and deliveries: what needs attention, what happens today,
// what's coming, what's done. Same stages, times and wording as the customer's screens.

type Filter = 'attention' | 'today' | 'upcoming' | 'done' | 'all'
const ACTIVE: PublicTrip['status'][] = ['pending_payment', 'booking', 'booked', 'cancelling']

type Props = {
    demoRole?: DemoRole
    /** Link to the full order for a trip (staff dashboard), or null on the demo. */
    orderHref?: (orderId: string) => string
    /** Tells the parent how many trips need attention (for a tab badge). */
    onAttentionCount?: (count: number) => void
}

export default function StaffTripsBoard({ demoRole = null, orderHref, onAttentionCount }: Props) {
    const [trips, setTrips] = useState<PublicTrip[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [filter, setFilter] = useState<Filter | null>(null)
    const [openId, setOpenId] = useState<string | null>(null)
    const [loadedAt, setLoadedAt] = useState(0)

    const load = useCallback(async () => {
        try {
            const result = await luggFetch<{ trips: PublicTrip[] }>('/api/lugg/trips', { demoRole, cache: 'no-store' })
            setTrips(result.trips); setLoadedAt(Date.now()); setError(null)
        } catch (err) {
            setError((err as Error).message)
        }
    }, [demoRole])

    useEffect(() => {
        const first = setTimeout(load, 0)
        const timer = setInterval(load, 6000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [load])

    const groups = useMemo(() => {
        const all = trips ?? []
        const today = localDate(new Date(loadedAt))
        const weekAgo = loadedAt - 7 * 86400000
        const start = (trip: PublicTrip) => Date.parse(trip.windowStart)
        return {
            attention: all.filter(trip => trip.needsReview).sort((a, b) => start(a) - start(b)),
            today: all.filter(trip => localDate(trip.windowStart) === today && trip.status !== 'cancelled' && trip.status !== 'failed').sort((a, b) => start(a) - start(b)),
            upcoming: all.filter(trip => ACTIVE.includes(trip.status) && localDate(trip.windowStart) > today).sort((a, b) => start(a) - start(b)),
            done: all.filter(trip => trip.status === 'completed' && start(trip) >= weekAgo).sort((a, b) => start(b) - start(a)),
            all: [...all].sort((a, b) => start(b) - start(a)),
        }
    }, [trips, loadedAt])

    useEffect(() => { if (trips) onAttentionCount?.(groups.attention.length) }, [groups.attention.length, onAttentionCount, trips])

    // Open on what needs attention if anything does, otherwise today.
    const shown: Filter = filter ?? (groups.attention.length ? 'attention' : groups.today.length ? 'today' : 'upcoming')
    const list = groups[shown]
    const open = (trips ?? []).find(trip => trip.id === openId) ?? null

    const tiles: { key: Filter, label: string, hint: string }[] = [
        { key: 'attention', label: 'Needs attention', hint: 'Check and mark reviewed' },
        { key: 'today', label: 'Today', hint: 'Pickups and deliveries today' },
        { key: 'upcoming', label: 'Upcoming', hint: 'Booked for later days' },
        { key: 'done', label: 'Done this week', hint: 'Completed in the last 7 days' },
    ]

    return (
        <div className="fls">
            <div className="fls-top">
                <div>
                    <h2>Pickups &amp; deliveries</h2>
                    <p className="muted">Booked by customers on the website and app. Updates every few seconds.</p>
                </div>
                <button className={`fls-pill${shown === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>All trips ({groups.all.length})</button>
            </div>

            <div className="fls-tiles" role="tablist" aria-label="Trip filters">
                {tiles.map(tile => (
                    <button key={tile.key} role="tab" aria-selected={shown === tile.key} className={`fls-tile${shown === tile.key ? ' on' : ''}${tile.key === 'attention' && groups.attention.length ? ' alert' : ''}`} onClick={() => setFilter(tile.key)}>
                        <b>{trips ? groups[tile.key].length : '–'}</b>
                        <span>{tile.label}</span>
                        <small>{tile.hint}</small>
                    </button>
                ))}
            </div>

            {error && <p className="fls-error" role="alert">{error}</p>}

            <div className="fls-list" role="list">
                {trips && list.length === 0 && <div className="fls-empty">{shown === 'attention' ? 'Nothing needs attention. Nice.' : 'No trips here.'}</div>}
                {list.map(trip => {
                    const tone = stageTone(trip)
                    const names = trip.boxes?.map(box => box.label).join(', ')
                    return (
                        <button key={trip.id} role="listitem" className={`fls-row${trip.id === openId ? ' on' : ''}`} onClick={() => setOpenId(trip.id === openId ? null : trip.id)}>
                            <span className="when"><b>{dayText(trip.windowStart)}</b><span>{windowText(trip.windowStart, trip.windowEnd)}</span></span>
                            <span className="who">
                                <b>{trip.customer?.name ?? 'Customer'}</b>
                                <span>{trip.address.street}, {trip.address.city}</span>
                            </span>
                            <span className="what">
                                <span className={`fls-kind ${trip.direction === 'to_storage' ? 'pickup' : 'delivery'}`}>{tripKind(trip)}</span>
                                <span className="muted">{trip.boxCount} box{trip.boxCount === 1 ? '' : 'es'}{names ? ` · ${names}` : ''}</span>
                                {trip.status === 'booked' && <span className="fls-when">{warehouseTimingText(trip)}</span>}
                            </span>
                            <span className="state">
                                <span className={`fls-badge ${tone}`}>{tone === 'live' && <i className="dot" />}{stageLabel(trip)}</span>
                                <span className="pay">{paymentLabel(trip)}</span>
                            </span>
                            <IconChev size={16} />
                            {trip.needsReview && <span className="flag">{trip.reviewReason}</span>}
                        </button>
                    )
                })}
            </div>

            {open && (
                <div className="fls-drawer" role="dialog" aria-label="Trip details">
                    <div className="fls-scrim" onClick={() => setOpenId(null)} />
                    <div className="fls-panel">
                        <StaffTripDetail
                            trip={open} demoRole={demoRole} onClose={() => setOpenId(null)}
                            orderHref={open.orderId && orderHref ? orderHref(open.orderId) : null}
                            onChange={updated => setTrips(current => current?.map(trip => trip.id === updated.id ? updated : trip) ?? null)}
                        />
                    </div>
                </div>
            )}
        </div>
    )
}
