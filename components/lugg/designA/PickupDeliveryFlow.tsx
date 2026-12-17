'use client'
/* eslint-disable @next/next/no-img-element -- box photos, logo and proof photos are plain images */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AccountMenu } from '@/components/Navbar'
import { bookingCancelNote } from '@/utils/lugg/cancelPolicy'
import { getBoxImageSrc } from '@/utils/boxImages'
import { BOX_SIZES } from '@/utils/boxSizes'
import { bearing, type Insets, type LatLng } from '@/utils/lugg/mapMath'
import { abandonReturnedCheckout, luggFetch, type CustomerBox, type DemoRole, type LocateResult, type PublicTrip, type QuoteResult } from '../luggApi'
import TileMap, { type MapMarker } from './TileMap'
import { TRIP_STEPS, tripStage } from './stage'
import { addressLine, dayChip, dayText, firstName, minutesUntil, parseAddress, timeOf, usd, vehicleName, windowText } from './format'
import {
    IconApple, IconBack, IconBoxes, IconCal, IconCar, IconCard, IconCheck, IconCheckBig, IconClock, IconClose, IconHome,
    IconInfo, IconLocate, IconPhone, IconPin, IconPlus, IconShare, IconShield, IconStar, IconTruck, MapPinGlyph, TruckGlyph,
} from './icons'
import './designA.css'

// Fort Lox pickup and delivery, design A "Clean": a bottom sheet over a full-screen map on phones,
// a floating card beside the map on desktop. Every screen runs on the real Lugg integration:
// address check and map points (/api/lugg/locate), boxes, quotes and windows, Stripe hold and
// booking, live status and crew position (webhooks + polling), proof photo and rating.
// The crew partner is never named and its tracking link is never used.

const LOGO = '/assets/fortlox-new-logo.png'
const PHONE_DISPLAY = '(754) 302-0185'
const PHONE_TEL = 'tel:+17543020185'
const RATING_TAGS = ['On time', 'Careful with boxes', 'Friendly', 'Easy to book']
const ACTIVE = ['booking', 'booked', 'cancelling']
/** Finished in the last 12 hours and not rated yet. */
const justFinished = (trip: PublicTrip) => trip.status === 'completed' && trip.rating == null && Date.now() - Date.parse(trip.updatedAt) < 12 * 3600000

type Mode = 'pickup' | 'delivery'
type Screen = 'address' | 'boxes' | 'time' | 'pay' | 'track' | 'done'
type SavedAddress = { street: string, city: string, state: string, zip: string }

type Props = {
    demoRole?: DemoRole
    /** The customer's address on file, offered as "Home". */
    savedAddress?: SavedAddress | null
    customerInitial?: string
    /** Where "Back to my boxes" goes. Omit to start a new booking in place. */
    homeHref?: string
    /** Start on pickup or delivery (the dashboard passes the customer's choice). */
    initialMode?: Mode
    /** Extra UI over the screens (the local demo's controls). */
    children?: ReactNode
}

const orderTypeFor = (mode: Mode) => mode === 'pickup' ? 'Fort Lox Retrieval' : 'Customer Retrieval'
const atHome = (box: CustomerBox) => box.status === 'With Customer' && box.canPickUp
const inStorage = (box: CustomerBox) => box.status === 'In Storage' && box.canDeliver


export default function PickupDeliveryFlow({ demoRole = null, savedAddress = null, customerInitial = '', homeHref, initialMode = 'pickup', children }: Props) {
    const [preferredMode, setMode] = useState<Mode>(initialMode)
    const [screen, setScreen] = useState<Screen>('address')
    const [addressText, setAddressText] = useState(savedAddress ? addressLine(savedAddress) : '')
    const [unit, setUnit] = useState('')
    const [note, setNote] = useState('')
    const [showNote, setShowNote] = useState(false)
    const [located, setLocated] = useState<LocateResult | null>(null)
    const [boxes, setBoxes] = useState<CustomerBox[] | null>(null)
    const [selected, setSelected] = useState<string[]>([])
    const [quote, setQuote] = useState<QuoteResult | null>(null)
    const [day, setDay] = useState('')
    const [windowId, setWindowId] = useState('')
    const [pay, setPay] = useState<'wallet' | 'card'>('card')
    const [busy, setBusy] = useState<'locate' | 'quote' | 'book' | 'cancel' | 'rate' | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [trip, setTrip] = useState<PublicTrip | null>(null)
    const [overlay, setOverlay] = useState<'booking' | 'checkout' | 'booked' | null>(null)
    const [confirmCancel, setConfirmCancel] = useState(false)
    const [stars, setStars] = useState(0)
    const [tags, setTags] = useState<string[]>([])
    const [now, setNow] = useState(() => Date.now())
    const [recenter, setRecenter] = useState(0)
    const appRef = useRef<HTMLDivElement>(null)
    const sheetRef = useRef<HTMLElement>(null)

    const canPickup = !!boxes?.some(box => !box.busy && atHome(box))
    const canDeliver = !!boxes?.some(box => !box.busy && inStorage(box))
    const canBook = canPickup || canDeliver
    // Availability limits new bookings only. Keep the direction of an existing trip.
    const mode: Mode = trip || canPickup === canDeliver ? preferredMode : canPickup ? 'pickup' : 'delivery'
    const isPickup = mode === 'pickup'
    const verb = isPickup ? 'pickup' : 'delivery'
    const Verb = isPickup ? 'Pickup' : 'Delivery'
    const api = useCallback(<T,>(path: string, body?: object) => luggFetch<T>(path, body ? { method: 'POST', body: JSON.stringify(body), demoRole } : { demoRole, cache: 'no-store' }), [demoRole])

    // ------------------------------------------------------------------ data
    const loadBoxes = useCallback(async () => {
        try { setBoxes((await api<{ boxes: CustomerBox[] }>('/api/lugg/boxes')).boxes) } catch (err) { setError((err as Error).message) }
    }, [api])

    const locate = useCallback(async (text: string, quiet = false) => {
        const parts = parseAddress(text)
        if (!parts) {
            if (!quiet) setError('Please enter the street, city, state and ZIP, like 2401 NE 14th St, Pompano Beach, FL 33062.')
            return null
        }
        setBusy('locate')
        try {
            const result = await api<LocateResult>('/api/lugg/locate', { orderType: orderTypeFor(mode), address: { ...parts, unit, instructions: note } })
            setLocated(result)
            return result
        } catch (err) {
            if (!quiet) setError((err as Error).message)
            return null
        } finally {
            setBusy(null)
        }
    }, [api, mode, note, unit])

    /** Shows a trip: live tracking while it runs, the done screen once completed. */
    const openTrip = useCallback((loaded: PublicTrip) => {
        setTrip(loaded)
        setMode(loaded.direction === 'to_storage' ? 'pickup' : 'delivery')
        setScreen(loaded.status === 'completed' ? 'done' : 'track')
    }, [])

    // First load: boxes, a trip in progress, a trip link (?trip=), or a return from checkout.
    useEffect(() => {
        const first = setTimeout(async () => {
            const params = new URLSearchParams(window.location.search)
            const returned = params.get('lugg_trip'), result = params.get('lugg_checkout')
            if (returned && result === 'cancelled') await abandonReturnedCheckout(demoRole)
            loadBoxes()
            if (returned && result) {
                if (result === 'cancelled') {
                    setNotice('Payment was not completed. You have not been charged.')
                } else {
                    try { openTrip((await api<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(returned)}`)).trip) } catch (err) { setError((err as Error).message) }
                }
                window.history.replaceState(null, '', window.location.pathname)
                return
            }
            const linked = params.get('trip')
            if (linked) {
                try { openTrip((await api<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(linked)}`)).trip); return } catch (err) { setError((err as Error).message) }
            }
            try {
                const { trips } = await api<{ trips: PublicTrip[] }>('/api/lugg/trips?mine=1')
                const active = trips.find(candidate => ACTIVE.includes(candidate.status))
                    ?? trips.filter(justFinished).sort((a, b) => Date.parse(b.updatedAt!) - Date.parse(a.updatedAt!))[0] // came back after the crew finished: show Done and ask for a rating
                if (active) { openTrip(active); return }
            } catch { /* no trips yet */ }
            if (savedAddress) locate(addressLine(savedAddress), true)
        }, 0)
        return () => clearTimeout(first)
        // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on open
    }, [])

    // Live trip: poll (also asks Lugg directly, rate-limited on the server) and tick the ETA.
    useEffect(() => {
        if (screen !== 'track' || !trip) return
        let stopped = false
        const poll = async () => {
            if (document.hidden) return // background tab: no calls until it is looked at again
            try {
                const next = (await api<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(trip.id)}?sync=1`)).trip
                if (stopped) return
                setTrip(next)
                if (next.status === 'completed') { setScreen('done'); loadBoxes() }
                else if (next.status === 'cancelled' || next.status === 'failed') { stopped = true; clearInterval(timer); loadBoxes() }
            } catch { /* keep the last known state */ }
        }
        const timer = setInterval(poll, 4000)
        const tick = setInterval(() => setNow(Date.now()), 15000)
        return () => { stopped = true; clearInterval(timer); clearInterval(tick) }
    }, [api, loadBoxes, screen, trip?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- re-subscribe per trip, not per update

    // ------------------------------------------------------------------ actions
    const go = (next: Screen) => { setError(null); setConfirmCancel(false); setScreen(next) }

    function switchMode(next: Mode) {
        if (next === mode || !(next === 'pickup' ? canPickup : canDeliver)) return
        setMode(next); setSelected([]); setQuote(null); setWindowId(''); setError(null)
    }

    async function confirmAddress() {
        if (!canBook) return
        setError(null); setNotice(null)
        const result = await locate(addressText)
        if (result) go('boxes')
    }

    const eligible = useMemo(() => (boxes ?? []).filter(isPickup ? atHome : inStorage), [boxes, isPickup])
    const selectable = eligible.filter(box => !box.busy)

    async function getQuote() {
        if (!located || !selected.length) return
        setError(null); setBusy('quote')
        try {
            const result = await api<QuoteResult>('/api/lugg/quote', { orderType: orderTypeFor(mode), boxIds: selected, address: located.address })
            setQuote(result)
            setDay(result.windows[0]?.date ?? '')
            setWindowId(result.windows[0]?.id ?? '')
            go('time')
        } catch (err) { setError((err as Error).message) } finally { setBusy(null) }
    }

    async function book() {
        if (!quote || !windowId) return
        setError(null); setBusy('book'); setOverlay('booking')
        try {
            const started = await api<{ trip: PublicTrip, checkoutUrl: string | null }>('/api/lugg/trips', { quoteToken: quote.quoteToken, windowId })
            if (started.checkoutUrl) { setOverlay('checkout'); window.location.assign(started.checkoutUrl); return }
            setTrip(started.trip)
            if (started.trip.status === 'failed') { setOverlay(null); setError(started.trip.failureReason || 'We could not book that time.'); setBusy(null); return }
            setOverlay('booked')
        } catch (err) {
            setOverlay(null); setError((err as Error).message)
        }
        setBusy(null)
    }

    async function cancelTrip() {
        if (!trip) return
        setBusy('cancel'); setError(null)
        try {
            const result = await api<{ trip: PublicTrip | null, refunded: boolean }>(`/api/lugg/trips/${encodeURIComponent(trip.id)}`, { action: 'cancel' })
            if (result.trip) setTrip(result.trip)
            setNotice(result.refunded ? `Your ${verb} is cancelled. Your refund is on its way.` : `Your ${verb} is cancelled.`)
            setConfirmCancel(false); loadBoxes()
        } catch (err) { setError((err as Error).message) } finally { setBusy(null) }
    }

    async function sendRating() {
        if (!trip || !stars) return
        setBusy('rate'); setError(null)
        try { setTrip((await api<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(trip.id)}`, { action: 'rate', stars, tags })).trip) } catch (err) { setError((err as Error).message) } finally { setBusy(null) }
    }

    function startOver() {
        setTrip(null); setQuote(null); setSelected([]); setWindowId(''); setStars(0); setTags([]); setNotice(null); setError(null); setOverlay(null)
        setBoxes(null); go('address'); loadBoxes()
        if (!located && parseAddress(addressText)) locate(addressText, true)
    }

    async function share() {
        const eta = trip?.crewEta ? ` Arriving around ${timeOf(trip.crewEta)}.` : ''
        const text = `My Fort Lox ${verb} is on the way.${eta}`
        try {
            if (navigator.share) await navigator.share({ title: 'Fort Lox', text })
            else { await navigator.clipboard.writeText(text); setNotice('Trip details copied.') }
        } catch { /* share sheet closed */ }
    }

    // ------------------------------------------------------------------ map
    const customerPoint: LatLng | null = trip?.customerPoint ?? quote?.customerPoint ?? located?.customerPoint ?? null
    const warehousePoint: LatLng | null = trip?.warehousePoint ?? quote?.warehousePoint ?? located?.warehousePoint ?? null
    const stage = trip ? tripStage(trip) : null
    const crew = trip?.crewLocation ?? null
    const showWarehouse = ['time', 'pay'].includes(screen) || (screen === 'track' && stage?.key !== 'arrived' && !(stage?.key === 'enroute' && crew))

    const getInsets = useCallback((): Insets => {
        const app = appRef.current?.getBoundingClientRect(), sheet = sheetRef.current?.getBoundingClientRect()
        if (!app || !sheet) return { top: 110, right: 0, bottom: 0, left: 0 }
        if (window.innerWidth >= 900) return { top: 110, right: 0, bottom: 0, left: sheet.right - app.left }
        return { top: 110, right: 0, bottom: Math.max(0, app.bottom - sheet.top), left: 0 }
    }, [])

    const { fit, markers, singleZoom } = useMemo(() => {
        const markers: MapMarker[] = []
        let fit: LatLng[] = []
        let singleZoom = 16
        if (customerPoint) {
            markers.push({
                id: 'home', at: customerPoint, z: 3,
                node: <div className="pin">{['address', 'boxes'].includes(screen) && <div className="pin-label">{isPickup ? 'Pickup here' : 'Deliver here'}</div>}<MapPinGlyph /></div>,
            })
        }
        if (warehousePoint && showWarehouse) markers.push({ id: 'wh', at: warehousePoint, z: 2, node: <div className="wh"><img src={LOGO} alt="Fort Lox storage" /></div> })
        if (crew && (stage?.key === 'enroute' || stage?.key === 'arrived')) {
            const far = customerPoint && (Math.abs(crew.lat - customerPoint.lat) + Math.abs(crew.lng - customerPoint.lng) > 0.0002)
            const heading = crew.heading ?? (far ? bearing(crew, customerPoint!) : 90)
            markers.push({ id: 'crew', at: crew, z: stage?.key === 'arrived' ? 2 : 4, node: <div className="truck"><div className="pulse" /><TruckGlyph rotate={heading - 90} /></div> })
        }
        if (screen === 'address' || screen === 'boxes') { fit = customerPoint ? [customerPoint] : []; singleZoom = screen === 'address' ? 15 : 15.5 }
        else if (screen === 'track' && stage?.key === 'arrived') { fit = customerPoint ? [customerPoint] : []; singleZoom = 16 }
        else if (screen === 'track' && stage?.key === 'enroute' && crew && customerPoint) fit = [crew, customerPoint]
        else fit = [warehousePoint, customerPoint].filter((point): point is LatLng => !!point)
        return { fit, markers, singleZoom }
    }, [crew, customerPoint, isPickup, screen, showWarehouse, stage?.key, warehousePoint])

    const crewKey = crew ? `${crew.lat.toFixed(4)},${crew.lng.toFixed(4)}` : ''
    const fitKey = `${screen}|${stage?.key ?? ''}|${fit.map(point => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`).join(';')}|${recenter}|${stage?.key === 'enroute' ? crewKey : ''}`

    // ------------------------------------------------------------------ screens
    const windows = quote?.windows ?? []
    const days = [...new Set(windows.map(w => w.date))]
    const dayWindows = windows.filter(w => w.date === day)
    const chosen = windows.find(w => w.id === windowId) ?? null
    const chosenBoxes = (boxes ?? []).filter(box => selected.includes(box.id))
    const priceLabel = quote ? (quote.coveredByAddOn ? 'Included' : usd(quote.priceCents)) : ''
    const vehicle = vehicleName(quote?.product)
    const n = selected.length
    const boxesWord = (count: number) => `${count} ${count === 1 ? 'box' : 'boxes'}`

    const floatTop = (left: ReactNode, right: ReactNode) => <div className="floatbar">{left}{right}</div>
    const backBtn = (to: Screen) => <button className="fbtn" aria-label="Back" onClick={() => go(to)}><IconBack /></button>
    const avatar = <div className="fbtn" style={{ fontWeight: 800, color: 'var(--fl-navy)' }} aria-hidden>{customerInitial}</div>
    const errorBox = error ? <div className="err" role="alert">{error}</div> : null
    const noticeBox = notice ? <div className="info" role="status">{notice}</div> : null

    let top: ReactNode = null, body: ReactNode = null, foot: ReactNode = null, sheetClass = ''
    let page: ReactNode = null

    if (screen === 'address') {
        const parsed = parseAddress(addressText)
        const home = savedAddress ? addressLine(savedAddress) : null
        top = floatTop(<div className="logo-pill"><img src={LOGO} alt="Fort Lox" /></div>,
            <button className="fbtn" aria-label="Center the map on your address" onClick={() => setRecenter(value => value + 1)}><IconLocate /></button>)
        const tabs = (
            <div className="seg2" role="tablist" aria-label="Trip type">
                <button role="tab" disabled={!canPickup} aria-selected={canPickup && isPickup} className={canPickup && isPickup ? 'on' : ''} onClick={() => switchMode('pickup')}>Pickup</button>
                <button role="tab" disabled={!canDeliver} aria-selected={canDeliver && !isPickup} className={canDeliver && !isPickup ? 'on' : ''} onClick={() => switchMode('delivery')}>Delivery</button>
            </div>
        )
        body = !canBook ? <>
            {noticeBox}
            {tabs}
            {errorBox}
            <div className="empty" role="status">
                {boxes === null ? (error
                    ? <button className="linkbtn" onClick={() => { setError(null); loadBoxes() }}>Retry loading boxes</button>
                    : 'Loading your boxes…') : boxes.length === 0
                    ? <>You don&apos;t have any boxes yet. <a className="linkbtn" href="/orders">Buy boxes</a></>
                    : 'No boxes are available for pickup or delivery right now.'}
            </div>
            {homeHref && <a className="cta ghost" href={homeHref}>Back to my boxes</a>}
        </> : <>
            {noticeBox}
            {tabs}
            <div className="h-title">{isPickup ? 'Where should we pick up?' : 'Where should we deliver?'}</div>
            <p className="h-sub">{isPickup ? 'We come to your door and take your boxes to storage.' : 'We bring your boxes from storage to your door.'}</p>
            {errorBox}
            <label className="field">
                <span className="ic"><IconPin /></span>
                <input value={addressText} onChange={event => { setAddressText(event.target.value); setLocated(null) }} placeholder="Street, city, state and ZIP" aria-label="Address" autoComplete="street-address"
                    onKeyDown={event => { if (event.key === 'Enter') confirmAddress() }} onBlur={() => { if (parseAddress(addressText) && !located) locate(addressText, true) }} />
                {addressText && <button aria-label="Clear address" style={{ color: 'var(--muted)', display: 'grid' }} onClick={() => { setAddressText(''); setLocated(null) }}><IconClose /></button>}
            </label>
            {home && (
                <button className="place" onClick={() => { setAddressText(home); locate(home, true) }}>
                    <div className="pi"><IconHome /></div>
                    <div className="pt"><b>Home</b><small>{home}</small></div>
                    {addressText === home && <span className="chk"><IconCheck /></span>}
                </button>
            )}
            {!showNote ? (
                <button className="place" onClick={() => setShowNote(true)}>
                    <div className="pi"><IconPlus /></div>
                    <div className="pt"><b>Add apt, gate code or a note</b><small>{isPickup ? 'Example: boxes are in the garage' : 'Example: gate code 1234, leave at the side door'}</small></div>
                </button>
            ) : <>
                <label className="field small"><input value={unit} onChange={event => setUnit(event.target.value)} placeholder="Apt, suite or unit (optional)" aria-label="Apartment or unit" maxLength={40} /></label>
                <label className="field small"><input value={note} onChange={event => setNote(event.target.value)} placeholder={isPickup ? 'Note for the crew, e.g. boxes are in the garage' : 'Note for the crew, e.g. gate code'} aria-label="Note for the crew" maxLength={300} /></label>
            </>}
        </>
        foot = canBook && <button className="cta" onClick={confirmAddress} disabled={!parsed || busy === 'locate'}>{busy === 'locate' ? <span className="btn-spin" aria-label="Checking address" /> : 'Confirm address'}</button>
    }

    if (screen === 'boxes') {
        const allOn = selectable.length > 0 && selectable.every(box => selected.includes(box.id))
        top = floatTop(backBtn('address'), avatar)
        body = <>
            <div className="h-title">{isPickup ? 'Which boxes are going?' : 'Which boxes should we bring?'}</div>
            <p className="h-sub">{isPickup ? 'We take them to our secure, climate controlled storage.' : 'These are in storage now. Pick the ones you want back.'}</p>
            {errorBox}
            {boxes === null ? <div className="empty">Loading your boxes…</div> : boxes.length === 0 ? (
                <div className="empty">
                    <b>You don&apos;t have any Fort Lox boxes yet.</b>
                    <div style={{ marginTop: 12 }}><a className="button button-primary" href="/orders">Buy boxes</a></div>
                </div>
            ) : eligible.length === 0 ? (
                <div className="empty">{isPickup ? 'You have no boxes at home to send to storage right now.' : 'You have no boxes in storage right now.'} Try {isPickup ? 'Delivery' : 'Pickup'} instead.</div>
            ) : <>
                <div className="rowhead" style={{ marginBottom: 8 }}>
                    <span className="eyebrow" style={{ margin: 0 }}>{isPickup ? 'With you' : 'In storage'} · {eligible.length}</span>
                    {selectable.length > 0 && <button className="linkbtn" onClick={() => setSelected(allOn ? [] : selectable.map(box => box.id))}>{allOn ? 'Clear all' : 'Select all'}</button>}
                </div>
                {eligible.map(box => {
                    const on = selected.includes(box.id)
                    return (
                        <button key={box.id} className={`box-row${on ? ' on' : ''}`} aria-pressed={on} disabled={box.busy}
                            onClick={() => { setQuote(null); setSelected(prev => on ? prev.filter(id => id !== box.id) : [...prev, box.id]) }}>
                            <div className="box-img"><img src={getBoxImageSrc(box.size)} alt="" /></div>
                            <div><b>{box.label}</b><small>{box.busy ? 'Already scheduled' : `${box.size} · ${sizeDims(box.size)}`}</small></div>
                            <span className="tick"><IconCheck /></span>
                        </button>
                    )
                })}
            </>}
        </>
        foot = <>
            <div className="foot-row"><span><b>{boxesWord(n)}</b> selected</span><span /></div>
            <button className="cta" disabled={!n || busy === 'quote'} onClick={getQuote}>{busy === 'quote' ? <span className="btn-spin" aria-label="Getting prices" /> : 'Choose a time'}</button>
        </>
    }

    if (screen === 'time' && quote) {
        sheetClass = 'mid'
        top = floatTop(backBtn('boxes'), quote.driveMinutes ? <div className="eta-pill"><IconClock /><span>About {quote.driveMinutes} min drive</span></div> : <span />)
        body = <>
            <div className="h-title">Pick a time</div>
            <p className="h-sub">Your crew arrives inside the window you pick.</p>
            {errorBox}
            <div className="days" role="tablist" aria-label="Day">
                {days.map(date => {
                    const chip = dayChip(date, new Date(now))
                    return <button key={date} role="tab" aria-selected={date === day} className={`day${date === day ? ' on' : ''}`} onClick={() => { setDay(date); setWindowId(windows.find(w => w.date === date)?.id ?? '') }}><small>{chip.dow}</small><b>{chip.num}</b></button>
                })}
            </div>
            <div className="vehicle"><span>{quote.product === 'lite' ? <IconCar /> : <IconTruck />}</span><div><b>{vehicle}</b> and a Fort Lox crew<small>Picked for your {boxesWord(quote.boxCount)}</small></div></div>
            {dayWindows.map((w, i) => (
                <button key={w.id} className={`win${w.id === windowId ? ' on' : ''}`} onClick={() => setWindowId(w.id)} aria-pressed={w.id === windowId}>
                    <span className="wi"><IconClock /></span>
                    <span className="wt"><b>{windowText(w.startAt, w.endAt)}</b>{w.id === windows[0].id ? <span className="badge">Soonest</span> : <small>{i === 1 ? 'Crew arrives in this window' : `${Math.round((Date.parse(w.endAt) - Date.parse(w.startAt)) / 3600000)} hour window`}</small>}</span>
                    <span className="wp"><b>{priceLabel}</b><small>{quote.coveredByAddOn ? 'Delivery add-on' : 'Total'}</small></span>
                </button>
            ))}
        </>
        foot = chosen ? <button className="cta" onClick={() => go('pay')}>Choose {windowText(chosen.startAt, chosen.endAt)}</button> : null
    }

    if (screen === 'pay' && quote && chosen && located) {
        sheetClass = 'full'
        const addOn = quote.coveredByAddOn
        const cancelNote = bookingCancelNote({ windowStart: chosen.startAt, priceCents: quote.priceCents, coveredByAddOn: addOn }, { now: new Date(now), freeCancelHours: quote.freeCancelHours ?? 24 })
        body = <>
            <div className="back-row">{backBtn('time')}</div>
            <div className="h-title">Review and {addOn ? 'book' : 'pay'}</div>
            <p className="h-sub">Check the details, then book your {verb}.</p>
            {errorBox}
            <div className="summary">
                <div className="srow"><span className="si"><IconCal /></span><div><b>{dayText(chosen.startAt)}</b><small>{windowText(chosen.startAt, chosen.endAt)}</small></div><button className="edit" onClick={() => go('time')}>Edit</button></div>
                <div className="srow"><span className="si"><IconPin /></span><div><b>{located.address.street}{located.address.unit ? `, ${located.address.unit}` : ''}</b><small>{located.address.instructions || `${located.address.city}, ${located.address.state} ${located.address.zip}`}</small></div><button className="edit" onClick={() => go('address')}>Edit</button></div>
                <div className="srow"><span className="si"><IconBoxes /></span><div><b>{boxesWord(n)} {isPickup ? 'to storage' : 'coming home'}</b><small>{chosenBoxes.map(box => box.label).join(', ')}</small></div><button className="edit" onClick={() => go('boxes')}>Edit</button></div>
            </div>
            <div className="price-line"><span>{Verb}, {vehicle.toLowerCase()} and crew</span><span>{addOn ? 'Included' : usd(quote.priceCents)}</span></div>
            <div className="price-line total"><span>Total</span><span>{usd(addOn ? 0 : quote.priceCents)}</span></div>
            {addOn ? (
                <div className="notice"><IconShield /><span>Covered by your delivery add-on. Nothing to pay today.</span></div>
            ) : <>
                <div className="eyebrow">Pay with</div>
                <button className="wallet-btn" onClick={() => { setPay('wallet'); book() }} disabled={busy === 'book'} aria-label="Pay with Apple Pay"><IconApple /><span>Pay</span></button>
                <div className="or">or pay with card</div>
                <button className={`paym${pay === 'card' ? ' on' : ''}`} onClick={() => setPay('card')}>
                    <span className="cardic"><IconCard /></span><div><b>Credit or debit card</b><small>Secure checkout. Card details never touch Fort Lox.</small></div><span className="radio" />
                </button>
                <div className="notice"><IconShield /><span>We hold {usd(quote.priceCents)} on your card now. You are only charged once your crew is confirmed. If we can&apos;t book a crew, the hold is released.</span></div>
            </>}
            <div className="notice"><IconInfo /><span>{cancelNote}</span></div>
        </>
        foot = <button className="cta" onClick={book} disabled={busy === 'book'}>{addOn ? `Book ${verb}` : `Book ${verb} · ${usd(quote.priceCents)}`}</button>
    }

    if (screen === 'track' && trip && stage) {
        const crewFirst = firstName(trip.crewName)
        const mins = minutesUntil(trip.crewEta, now)
        const tripVerb = trip.direction === 'to_storage' ? 'pickup' : 'delivery'
        const TripVerb = trip.direction === 'to_storage' ? 'Pickup' : 'Delivery'
        const win = `${dayText(trip.windowStart)}, ${windowText(trip.windowStart, trip.windowEnd)}`
        let title = '', sub = '', pill: ReactNode = <span />, eta: ReactNode = null
        switch (stage.key) {
            case 'confirming': title = 'Confirming your crew'; sub = 'Payment received. This takes a few seconds.'; break
            case 'booked': title = crewFirst ? `${crewFirst} will handle your ${tripVerb}` : "You're all set"; sub = win
                pill = <div className="eta-pill"><IconCal /><span>{dayText(trip.windowStart).split(',')[0]} · {windowText(trip.windowStart, trip.windowEnd)}</span></div>; break
            case 'collecting': title = `${crewFirst ?? 'Your crew'} is getting your boxes`; sub = 'Picking them up from storage first.'; break
            case 'enroute': title = `${crewFirst ?? 'Your crew'} is on the way`; sub = trip.crewEta ? `Arriving around ${timeOf(trip.crewEta)}` : 'Arriving inside your window'
                eta = mins ? <div className="eta-big"><b>{mins}</b><small>min</small></div> : null
                pill = <div className="eta-pill"><span className="live-dot" /><span>Live{mins ? <> · <b>{mins} min</b> away</> : ''}</span></div>; break
            case 'arrived': title = `${crewFirst ?? 'Your crew'} is here`; sub = trip.direction === 'to_storage' ? 'Your crew is at your door. Have your boxes ready.' : 'Your crew is at your door with your boxes.'
                pill = <div className="eta-pill"><span className="live-dot" /><span>Arrived</span></div>; break
            case 'loaded': title = 'Your boxes are on their way'; sub = 'Heading to secure storage now.'; break
            case 'cancelling': title = 'Cancelling…'; sub = 'One moment.'; break
            case 'ended': title = trip.status === 'cancelled' ? `${TripVerb} cancelled` : "We couldn't book that time"; sub = trip.status === 'failed' ? (trip.failureReason || 'You have not been charged.') : 'Nothing else to do.'; break
        }
        top = floatTop(<button className="fbtn" aria-label="Close" onClick={startOver}><IconClose /></button>, pill)
        const crewKnown = !!crewFirst && !['confirming', 'ended', 'cancelling'].includes(stage.key)
        body = <>
            {noticeBox}
            <div className="track-head"><div><div className="t">{title}</div><div className="s">{sub}</div></div>{eta}</div>
            {stage.idx >= 0 && <>
                <div className="prog" aria-hidden>{[0, 1, 2, 3].map(i => <i key={i} className={i < stage.idx ? 'done' : i === stage.idx ? 'now' : ''} />)}</div>
                <div className="prog-l">{TRIP_STEPS.map((label, i) => <span key={label} className={i === stage.idx ? 'on' : ''}>{label}</span>)}</div>
            </>}
            {errorBox}
            {stage.key !== 'ended' && (
                <div className="crew">
                    {crewKnown ? <div className={`av${['enroute', 'arrived'].includes(stage.key) ? ' live' : ''}`}>{crewFirst![0]}</div> : <div className="av wait"><IconBoxes /></div>}
                    <div>{crewKnown ? <><b>{crewFirst}</b><small>Fort Lox crew · {vehicleName(trip.product, trip.vehicleType)}</small></> : <><b>Your crew</b><small>Name shown when they leave</small></>}</div>
                    <div className="acts">
                        <a className="round" href={PHONE_TEL} aria-label="Call Fort Lox"><IconPhone /></a>
                        <button className="round" aria-label="Share trip" onClick={share}><IconShare /></button>
                    </div>
                </div>
            )}
            <div className="detail-list">
                <div className="dl"><span>{TripVerb}</span><b>{win}</b></div>
                <div className="dl"><span>Boxes</span><b>{boxesWord(trip.boxCount)}</b></div>
                <div className="dl"><span>{trip.coveredByAddOn ? 'Covered by' : trip.paymentStatus === 'refunded' ? 'Refunded' : 'Paid'}</span><b>{trip.coveredByAddOn ? 'Delivery add-on' : trip.paymentStatus === 'captured' || trip.paymentStatus === 'refunded' ? `${usd(trip.priceCents)} · Card` : trip.paymentStatus === 'authorized' || trip.paymentStatus === 'pending' ? `${usd(trip.priceCents)} on hold` : 'Not charged'}</b></div>
            </div>
            {confirmCancel && trip.cancelPolicy ? (
                <div className="confirm" role="alertdialog" aria-label={`Cancel ${tripVerb}`}>
                    <b>Cancel this {tripVerb}?</b>
                    <div style={{ marginTop: 4, color: 'var(--muted)' }}>{trip.cancelPolicy.text}</div>
                    <div className="row">
                        <button className="cta ghost" onClick={() => setConfirmCancel(false)}>Keep it</button>
                        <button className="cta danger" onClick={cancelTrip} disabled={busy === 'cancel' || !trip.cancelPolicy.canCancelOnline}>{busy === 'cancel' ? <span className="btn-spin" /> : 'Yes, cancel'}</button>
                    </div>
                </div>
            ) : stage.key === 'booked' && trip.cancelPolicy?.canCancelOnline ? (
                <p className="cancel-note">Need to change plans? <button onClick={() => setConfirmCancel(true)}>Cancel {tripVerb}</button></p>
            ) : stage.key === 'ended' ? (
                <button className="cta" style={{ marginTop: 16 }} onClick={startOver}>Book a {tripVerb}</button>
            ) : (
                <p className="cancel-note">{stage.key === 'arrived' ? 'Your crew is here.' : stage.key === 'enroute' ? 'Your crew is on the way.' : 'Questions about your trip?'} Need help? Call <a href={PHONE_TEL}>{PHONE_DISPLAY}</a></p>
            )}
        </>
    }

    if (screen === 'done' && trip) {
        const pickup = trip.direction === 'to_storage'
        const crewFirst = firstName(trip.crewName) ?? 'your crew'
        const tripBoxes = (boxes ?? []).filter(box => trip.boxIds.includes(box.id))
        const count = trip.boxCount
        page = (
            <div className="done-page screen-in">
                <div style={{ display: 'flex' }}><button className="fbtn" style={{ boxShadow: 'none', background: 'var(--surface-2)' }} aria-label="Close" onClick={startOver}><IconClose /></button></div>
                <div className="done-hero"><div className="ck"><IconCheck size={26} /></div><div><h2>{pickup ? 'Pickup complete' : 'Delivery complete'}</h2><p>{pickup ? `Your ${count === 1 ? 'box is' : `${count} boxes are`} in storage.` : `Your ${count === 1 ? 'box is' : `${count} boxes are`} home.`}</p></div></div>
                {trip.proofPhotos[0] && (
                    <div className="proof"><img src={trip.proofPhotos[0]} alt="Photo of your boxes taken by your crew" /><div className="cap"><span>Photo from {crewFirst}</span><span>{dayText(trip.updatedAt)} · {timeOf(trip.updatedAt)}</span></div></div>
                )}
                <div className="eyebrow">Your boxes</div>
                <div>{(tripBoxes.length ? tripBoxes : []).map(box => (
                    <div key={box.id} className="inv-row"><div className="box-img"><img src={getBoxImageSrc(box.size)} alt="" /></div><div><b>{box.label}</b><small>{box.size}</small></div><span className="chip"><i />{box.status === 'In Storage' ? 'In storage' : box.status === 'With Customer' ? 'With you' : box.status}</span></div>
                ))}</div>
                {errorBox}
                <div className="rate">
                    {trip.rating ? <>
                        <div className="bigcheck" style={{ width: 56, height: 56, marginBottom: 10 }}><IconCheck size={28} /></div>
                        <h3>Thanks for your rating</h3><p style={{ margin: 0 }}>It helps us keep every {pickup ? 'pickup' : 'delivery'} great.</p>
                    </> : <>
                        <h3>How did {crewFirst} do?</h3><p>Your rating helps us keep every {pickup ? 'pickup' : 'delivery'} great.</p>
                        <div className="stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map(i => <button key={i} role="radio" aria-checked={i === stars} className={i <= stars ? 'on' : ''} aria-label={`${i} star${i === 1 ? '' : 's'}`} onClick={() => setStars(i)}><IconStar /></button>)}</div>
                        {stars > 0 && <>
                            <div className="tags">{RATING_TAGS.map(tag => <button key={tag} className={`tag${tags.includes(tag) ? ' on' : ''}`} aria-pressed={tags.includes(tag)} onClick={() => setTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])}>{tag}</button>)}</div>
                            <button className="cta" onClick={sendRating} disabled={busy === 'rate'}>{busy === 'rate' ? <span className="btn-spin" /> : 'Send rating'}</button>
                        </>}
                    </>}
                </div>
                {homeHref ? <a className="cta ghost" style={{ marginTop: 14, textDecoration: 'none' }} href={homeHref}>Back to my boxes</a>
                    : <button className="cta ghost" style={{ marginTop: 14 }} onClick={startOver}>Back to my boxes</button>}
            </div>
        )
    }

    // A screen whose data went missing (e.g. a reload mid-booking) falls back to the start.
    if (!page && !body) { top = null; body = <div className="empty">Loading…</div> }

    return (
        <div className="fla">
            <header className="webhead">
                <a href={homeHref ?? '/lugg-demo'}><img src={LOGO} alt="Fort Lox" /></a>
                <div className="r">
                    {!demoRole && <AccountMenu />}
                    <a className="pillbtn navy" href={PHONE_TEL}><IconPhone /> {PHONE_DISPLAY}</a>
                </div>
            </header>
            <div className="app" ref={appRef}>
                {page ?? <>
                    <TileMap fit={fit} fitKey={fitKey} getInsets={getInsets} markers={markers} singleZoom={singleZoom} />
                    {top}
                    <section ref={sheetRef} className={`sheet ${sheetClass}`} aria-label={screen}>
                        {sheetClass !== 'full' && <div className="grabber" />}
                        <div key={screen} className="sheet-body screen-in">{body}</div>
                        {foot && <div className="sheet-foot">{foot}</div>}
                    </section>
                </>}
                {overlay && (
                    <div className="overlay" role="status">
                        {overlay === 'booked' && trip ? <div>
                            <div className="bigcheck"><IconCheckBig /></div>
                            <div className="h-title">You&apos;re booked</div>
                            <p className="h-sub">{dayText(trip.windowStart)}, {windowText(trip.windowStart, trip.windowEnd)}.<br />We&apos;ll let you know when your crew is on the way.</p>
                            <button className="cta" style={{ width: 260, margin: '10px auto 0' }} onClick={() => { setOverlay(null); go('track') }}>Track my {verb}</button>
                        </div> : <div>
                            <div className="spinner" />
                            <div className="h-title" style={{ fontSize: 22 }}>{overlay === 'checkout' ? 'Opening secure checkout' : 'Booking your crew'}</div>
                            <p className="h-sub">This takes a few seconds.</p>
                        </div>}
                    </div>
                )}
            </div>
            {children}
        </div>
    )
}

const sizeDims = (size: string) => {
    const found = BOX_SIZES.find(box => box.label === size)
    return found ? `${found.dimensions.replace(/\s*x\s*/g, ' × ')} in` : ''
}
