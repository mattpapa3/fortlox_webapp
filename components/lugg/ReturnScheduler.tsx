'use client'

import { useState } from 'react'
import { PICKUP_TIME_SLOTS, formatPickupTime, getAppointmentWindowNotice } from '@/utils/pickupTimes'
import { isTimeSlotPast } from '@/utils/time'
import { luggFetch, usd, type QuoteResult } from './luggApi'

const enabled = process.env.NEXT_PUBLIC_FORTLOX_DELIVERY_ENABLED === 'true'
const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const timeLabel = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })
const field = 'w-full min-w-0 rounded-lg border border-[#d9dfda] bg-white p-3 text-sm font-normal disabled:opacity-50'
const blank = { lugg: false, date: '', time: '' }
type Leg = typeof blank & { quote?: QuoteResult }
type Choice = { date: string, time: string, quoteToken?: string, windowId?: string, label: string, fee: number }
export type ReturnSchedule = { receive?: Choice, intake: Choice, pickupName: string }

function shiftDay(date: string, offset: number) {
    return new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0, 10)
}

function choice(leg: Leg, receive: boolean): Choice | undefined {
    if (!leg.date || !leg.time) return
    const day = dayLabel.format(new Date(leg.date))
    if (!leg.lugg) return {
        date: leg.date, time: leg.time, fee: 0,
        label: (receive ? 'Pick Up' : 'Self Drop') + ' · ' + day + ' · ' + formatPickupTime(leg.time),
    }
    const slot = leg.quote?.windows.find(w => w.date === leg.date && w.id === leg.time)
    if (!slot || !leg.quote) return
    return {
        date: slot.date, time: '', quoteToken: leg.quote.quoteToken, windowId: slot.id,
        label: (receive ? 'Lugg Delivery' : 'Lugg Pick Up') + ' · ' + slot.label, fee: leg.quote.priceCents,
    }
}

type Props = {
    boxes: { box_id: string, status: string }[]
    profile: { address?: string, city?: string, state?: string, zip?: string } | null
    names: string[], min: string, max: string
    onBack: () => void, onReview: (schedule: ReturnSchedule) => void
}

export default function ReturnScheduler({ boxes, profile, names, min, max, onBack, onReview }: Props) {
    const stored = boxes.filter(b => b.status === 'In Storage')
    const needsReceive = stored.length > 0
    const [receive, setReceive] = useState<Leg>(blank)
    const [intake, setIntake] = useState<Leg>(blank)
    const [pickupName, setPickupName] = useState('')
    const [address, setAddress] = useState({
        street: profile?.address ?? '', unit: '', city: profile?.city ?? '', state: profile?.state ?? '', zip: profile?.zip ?? '', instructions: '',
    })
    const [busy, setBusy] = useState('')
    const [error, setError] = useState('')
    const lastReceive = max ? shiftDay(max, -1) : ''
    const firstReturn = receive.date ? shiftDay(receive.date, 1) : min
    const dates = (leg: Leg, from: string, through: string) =>
        (leg.quote?.windows ?? []).filter(w => w.date >= from && (!through || w.date <= through))
    const noPickup = !!intake.quote && (!needsReceive || !!receive.date) && !dates(intake, firstReturn, max).length
    const needsAddress = receive.lugg || intake.lugg
    const addressReady = [address.street, address.city, address.state, address.zip].every(value => value.trim())
    const receiveChoice = choice(receive, true)
    const returnChoice = choice(intake, false)
    const available = (leg: Leg, from: string, through: string) => leg.date >= from && (!through || leg.date <= through)
        && (leg.lugg || !isTimeSlotPast(leg.date, leg.time))
    const ready = (!needsReceive || (receiveChoice && available(receive, min, lastReceive) && (receive.lugg || pickupName.trim())))
        && returnChoice && available(intake, firstReturn, max) && !(intake.lugg && noPickup)

    function changeReceive(next: Leg) {
        setReceive(next)
        if (receive.date !== next.date) {
            const from = next.date ? shiftDay(next.date, 1) : min
            const unavailable = next.date && intake.quote && !dates(intake, from, max).length
            if (unavailable || !next.date || intake.date < from) {
                setIntake({ ...intake, lugg: unavailable ? false : intake.lugg, date: '', time: '' })
            }
        }
    }

    async function quote(isReceive: boolean) {
        setError('')
        setBusy(isReceive ? 'receive' : 'return')
        try {
            const result = await luggFetch<QuoteResult>('/api/lugg/quote', {
                method: 'POST', body: JSON.stringify({
                    returnWizard: true, orderType: isReceive ? 'Customer Retrieval' : 'Box Return',
                    boxIds: (isReceive ? stored : boxes).map(b => b.box_id), address,
                }),
            })
            const next = { ...blank, quote: result, lugg: true }
            if (isReceive) changeReceive(next)
            else setIntake({ ...next, lugg: dates(next, firstReturn, max).length > 0 })
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load Lugg times. Please try again.')
        } finally { setBusy('') }
    }

    function phase(isReceive: boolean) {
        const leg = isReceive ? receive : intake
        const set = isReceive ? changeReceive : setIntake
        const from = isReceive ? min : firstReturn
        const through = isReceive ? lastReceive : max
        const windows = dates(leg, from, through)
        const locked = !isReceive && needsReceive && !receive.date
        const title = isReceive ? 'Receive your boxes' : 'Return empty boxes'
        const selected = windows.find(w => w.date === leg.date && w.id === leg.time)
        return <section className="space-y-3 rounded-xl border border-[#d9dfda] bg-[#f5f7f2] p-4">
            <h3 className="font-bold text-[#1d3557]">{isReceive || !needsReceive ? '1' : '2'}. {title}</h3>
            <p className="text-sm text-[#5f665f]">{isReceive ? 'Get your stored boxes back to unpack them.'
                : locked ? 'Choose a receive date first.' : needsReceive ? 'Return all selected boxes at least one calendar day after receiving them.' : 'Choose how to return your empty boxes.'}</p>
            {enabled && <div role="group" aria-label={title} className="flex rounded-lg bg-[#e6eae4] p-1">
                {[true, false].map(lugg => <button key={String(lugg)} type="button" aria-pressed={leg.lugg === lugg}
                    className="flex-1 rounded-md px-2 py-2 text-sm font-bold text-[#1d3557] aria-pressed:bg-white aria-pressed:shadow-sm disabled:opacity-50"
                    disabled={locked || (lugg && !isReceive && noPickup)}
                    onClick={() => { if (lugg !== leg.lugg) { setError(''); set({ ...blank, lugg, quote: leg.quote }) } }}>
                    {lugg ? isReceive ? 'Delivery' : 'Pick Up' : isReceive ? 'Pick Up' : 'Self Drop'}
                </button>)}
            </div>}
            {!isReceive && noPickup && <div role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                {needsReceive ? 'No Lugg pickup is available after your receive date within the return period.' : 'No Lugg pickup is available within the return period.'} Please drop off your empty boxes at Fort Lox.
                <button type="button" className="mt-2 block font-bold underline" onClick={() => quote(false)}>
                    {busy === 'return' ? 'Checking availability…' : 'Check availability again'}
                </button>
            </div>}
            {!locked && <>
                {leg.lugg ? <>
                    <button type="button" disabled={!addressReady} className="w-full rounded-lg bg-[#1d3557] p-3 text-sm font-bold text-white disabled:opacity-50"
                        onClick={() => quote(isReceive)}>{busy === (isReceive ? 'receive' : 'return') ? 'Checking availability…' : leg.quote ? 'Refresh Lugg quote' : 'Get Lugg price and times'}</button>
                    {leg.quote && (windows.length ? <p className="flex justify-between text-sm font-bold text-[#1d3557]">
                        <span>Lugg {isReceive ? 'delivery' : 'pickup'}</span><span>{leg.quote.coveredByAddOn ? 'Included' : usd(leg.quote.priceCents)}</span>
                    </p> : <p className="text-sm text-amber-900">No delivery dates leave time for a return. Please select Pick Up.</p>)}
                </> : <p className="text-sm text-[#5f665f]">Fort Lox Facility · 1331 South Dixie Highway, Unit 5A, Pompano Beach, FL 33060</p>}
                {(!leg.lugg || windows.length > 0) && <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid min-w-0 gap-1 text-sm font-bold">Date
                        {leg.lugg ? <select className={field} value={leg.date} onChange={e => set({ ...leg, date: e.target.value, time: '' })}>
                            <option value="">Choose a date</option>
                            {Array.from(new Set(windows.map(w => w.date))).map(day => <option key={day} value={day}>{dayLabel.format(new Date(day))}</option>)}
                        </select> : <input className={field} type="date" min={from} max={through} value={leg.date} onChange={e => set({ ...leg, date: e.target.value, time: '' })} />}
                    </label>
                    <label className="grid min-w-0 gap-1 text-sm font-bold">Time (Eastern)
                        <select className={field} value={leg.time} disabled={!leg.date} onChange={e => set({ ...leg, time: e.target.value })}>
                            <option value="">Choose a time</option>
                            {leg.lugg ? windows.filter(w => w.date === leg.date).map(w => <option key={w.id} value={w.id}>{timeLabel.format(new Date(w.startAt))} – {timeLabel.format(new Date(w.endAt))}</option>)
                                : PICKUP_TIME_SLOTS.map(t => <option key={t} value={t} disabled={isTimeSlotPast(leg.date, t)}>{formatPickupTime(t)}</option>)}
                        </select>
                    </label>
                </div>}
                {leg.date && (leg.date < from || (through && leg.date > through)) && <p role="alert" className="text-sm text-red-700">Choose a date within the allowed range.</p>}
                <p className="text-xs text-[#5f665f]">{leg.lugg ? selected?.cancelNote : getAppointmentWindowNotice(isReceive ? 'pick up' : 'drop off')}</p>
                {isReceive && !leg.lugg && <label className="grid gap-2 text-sm font-bold">Who will pick up the boxes?
                    <input className={field} list="return-pickup-names" placeholder="Full name on ID" value={pickupName} onChange={e => setPickupName(e.target.value)} />
                    <datalist id="return-pickup-names">{names.map(name => <option key={name} value={name} />)}</datalist>
                </label>}
            </>}
        </section>
    }

    return <fieldset disabled={!!busy} className="min-w-0 space-y-5">
        {(needsAddress || noPickup) && <div className="grid grid-cols-2 gap-3">
            <h3 className="col-span-2 font-bold text-[#1d3557]">Lugg address</h3>
            {(['street', 'unit', 'city', 'state', 'zip', 'instructions'] as const).map(key => <label key={key} className={'grid min-w-0 gap-1 text-sm font-bold ' + (key === 'street' || key === 'instructions' ? 'col-span-2' : '')}>
                {{ street: 'Street address', unit: 'Unit (optional)', city: 'City', state: 'State', zip: 'ZIP code', instructions: 'Instructions (optional)' }[key]}
                <input className={field} value={address[key]} maxLength={{ street:120, unit:40, city:60, state:30, zip:10, instructions:300 }[key]} onChange={e => {
                    setAddress({ ...address, [key]: e.target.value })
                    setError('')
                    if (receive.lugg) setReceive({ ...blank, lugg: true })
                    else setReceive({ ...receive, quote: undefined })
                    if (intake.lugg || receive.lugg) setIntake({ ...blank, lugg: intake.lugg })
                    else setIntake({ ...intake, quote: undefined })
                }} />
            </label>)}
        </div>}
        {needsReceive && phase(true)}
        {phase(false)}
        {max && <p className="text-sm text-[#5f665f]">Return by {dayLabel.format(new Date(max))}.</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex items-center justify-between gap-3">
            <button onClick={onBack} className="font-bold text-[#5f665f]">← Back</button>
            <button disabled={!ready} onClick={() => returnChoice && onReview({ receive: receiveChoice, intake: returnChoice, pickupName })}
                className="rounded-lg bg-[#1d3557] px-5 py-3 font-bold text-white disabled:opacity-50">Review &amp; Confirm →</button>
        </div>
    </fieldset>
}
