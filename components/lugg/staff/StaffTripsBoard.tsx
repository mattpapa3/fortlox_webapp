'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { dayText, windowText } from '../designA/format'
import { getOrderDisplayTitle } from '@/utils/adminOrderTitle'
import { formatPickupTime } from '@/utils/pickupTimes'
import { boardEntries, groupEntries, type BoardOrder, type Provider } from './boardEntries'
import { IconChev } from '../designA/icons'
import { stageLabel, stageTone } from '../designA/stage'
import { luggFetch, type DemoRole, type PublicTrip } from '../luggApi'
import StaffTripDetail, { paymentLabel, tripKind } from './StaffTripDetail'
import { warehouseTimingText } from '@/utils/lugg/warehouseTiming'
import './staff.css'

// Staff board for Fort Lox pickups and deliveries: what needs attention, what happens today,
// what's coming, what's done. Same stages, times and wording as the customer's screens.

type Filter = 'attention' | 'today' | 'upcoming' | 'done' | 'all'
const NO_ORDERS: BoardOrder[] = []

type Props = {
    orders?: BoardOrder[]
    luggEnabled?: boolean
    demoRole?: DemoRole
    /** Link to the full order for a trip (staff dashboard), or null on the demo. */
    orderHref?: (orderId: string) => string
    /** Tells the parent how many trips need attention (for a tab badge). */
    onAttentionCount?: (count: number) => void
}

export default function StaffTripsBoard({ orders = NO_ORDERS, luggEnabled = true, demoRole = null, orderHref, onAttentionCount }: Props) {
    const [trips, setTrips] = useState<PublicTrip[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [filter, setFilter] = useState<Filter | null>(null)
    const [openId, setOpenId] = useState<string | null>(null)
    const [provider, setProvider] = useState<Provider | 'All'>('All')
    const [now, setNow] = useState(() => Date.now())

    const load = useCallback(async () => {
        try {
            const result = await luggFetch<{ trips: PublicTrip[] }>('/api/lugg/trips', { demoRole, cache: 'no-store' })
            setTrips(result.trips); setError(null)
        } catch (err) {
            setError((err as Error).message)
        }
    }, [demoRole])

    useEffect(() => {
        const first = luggEnabled ? setTimeout(load, 0) : undefined
        const timer = setInterval(() => {
            setNow(Date.now())
            if (luggEnabled) void load()
        }, luggEnabled ? 6000 : 60000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [load, luggEnabled])

    const entries = useMemo(() => boardEntries(orders, trips ?? []), [orders, trips])
    const groups = useMemo(() => groupEntries(
        provider === 'All' ? entries : entries.filter(item => item.provider === provider), now
    ), [entries, provider, now])
    const ready = !luggEnabled || !!trips || !!error || orders.length > 0

    useEffect(() => { onAttentionCount?.(entries.filter(item => item.attention).length) }, [entries, onAttentionCount])

    // Open on what needs attention if anything does, otherwise today.
    const shown: Filter = filter ?? (groups.attention.length ? 'attention' : groups.today.length ? 'today' : groups.upcoming.length ? 'upcoming' : 'all')
    const list = groups[shown]
    const open = (trips ?? []).find(trip => trip.id === openId) ?? null

    const tiles: { key: Filter, label: string, hint: string }[] = [
        { key: 'attention', label: 'Needs attention', hint: 'Awaiting approval or review' },
        { key: 'today', label: 'Today', hint: 'Today’s appointments' },
        { key: 'upcoming', label: 'Upcoming', hint: 'Scheduled for later days' },
        { key: 'done', label: 'Done this week', hint: 'Completed in the last 7 days' },
    ]

    return (
        <div className="fls">
            <div className="fls-top">
                <div>
                    <h2>Logistics</h2>
                    <p className="muted">{demoRole ? 'Local demo trips' : 'Pickups, drop-offs, deliveries and returns'}</p>
                </div>
                <div className="fls-controls">
                    {!demoRole && <select className="fls-pill" aria-label="Fulfillment method" value={provider}
                        onChange={event => { setProvider(event.target.value as Provider | 'All'); setFilter('all') }}>
                        <option value="All">All</option>
                        <option>Customer</option>
                        <option>Lugg</option>
                    </select>}
                </div>
            </div>

            <div className="fls-tiles" role="tablist" aria-label="Trip filters">
                {tiles.map(tile => (
                    <button key={tile.key} role="tab" aria-selected={shown === tile.key} className={`fls-tile${shown === tile.key ? ' on' : ''}${tile.key === 'attention' && groups.attention.length ? ' alert' : ''}`} onClick={() => setFilter(tile.key)}>
                        <b>{ready ? groups[tile.key].length : '–'}</b>
                        <span>{tile.label}</span>
                        <small>{tile.hint}</small>
                    </button>
                ))}
            </div>

            {error && <p className="fls-error" role="alert">{error}</p>}

            <div className="fls-list" role="list">
                {ready && list.length === 0 && <div className="fls-empty">{shown === 'attention' ? 'Nothing needs attention.' : 'No trips here.'}</div>}
                {list.map(({ order, trip, provider }) => {
                    if (order) {
                        const count = order.order_boxes?.length ?? 0
                        const inbound = order.type === 'Fort Lox Retrieval' || order.type === 'Box Return'
                        const tone = order.status === 'Completed' ? 'done' : order.status === 'Cancelled' ? 'muted' : order.status === 'In Transit' ? 'live' : 'wait'
                        return (
                            <div role="listitem" key={order.order_id}>
                                <Link className="fls-row" href={orderHref?.(order.order_id) ?? `/dashboard/order/${order.order_id}`} prefetch={false}>
                                    <span className="when"><b>{order.scheduled_date ? dayText(order.scheduled_date + 'T12:00:00Z') : 'Unscheduled'}</b>
                                        <span>{formatPickupTime(order.scheduled_time ?? '')}</span></span>
                                    <span className="who"><b>{order.profiles?.name || 'Customer'}</b>
                                        <span>{order.pickup_name || order.profiles?.email}</span></span>
                                    <span className="what">
                                        <span className={`fls-kind ${inbound ? 'pickup' : 'delivery'}`}>{getOrderDisplayTitle(order.type, order.transport_method)}</span>
                                        <span className="muted">{count} box{count === 1 ? '' : 'es'} · {provider}</span>
                                    </span>
                                    <span className="state"><span className={`fls-badge ${tone}`}>{order.status}</span></span>
                                    <IconChev size={16} />
                                    {order.needs_review && <span className="flag">{order.review_reason || 'Needs review'}</span>}
                                </Link>
                            </div>
                        )
                    }
                    const tone = stageTone(trip)
                    const names = trip.boxes?.map(box => box.label).join(', ')
                    const content = (
                        <>
                            <span className="when"><b>{dayText(trip.windowStart)}</b><span>{windowText(trip.windowStart, trip.windowEnd)}</span></span>
                            <span className="who">
                                <b>{trip.customer?.name ?? 'Customer'}</b>
                                <span>{trip.address.street}, {trip.address.city}</span>
                            </span>
                            <span className="what">
                                <span className={`fls-kind ${trip.direction === 'to_storage' ? 'pickup' : 'delivery'}`}>{trip.orderType === 'Box Return' ? 'Box Return' : tripKind(trip)}</span>
                                <span className="muted">{trip.boxCount} box{trip.boxCount === 1 ? '' : 'es'} · Lugg{names ? ` · ${names}` : ''}</span>
                                {trip.status === 'booked' && <span className="fls-when">{warehouseTimingText(trip)}</span>}
                            </span>
                            <span className="state">
                                <span className={`fls-badge ${tone}`}>{tone === 'live' && <i className="dot" />}{stageLabel(trip)}</span>
                                <span className="pay">{paymentLabel(trip)}</span>
                            </span>
                            <IconChev size={16} />
                            {trip.needsReview && <span className="flag">{trip.reviewReason}</span>}
                        </>
                    )
                    return (
                        <div role="listitem" key={trip.id}>
                            {trip.orderId && orderHref
                                ? <Link className="fls-row" href={orderHref(trip.orderId)} prefetch={false}>{content}</Link>
                                : <button className={`fls-row${trip.id === openId ? ' on' : ''}`} onClick={() => setOpenId(trip.id)}>{content}</button>}
                        </div>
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
