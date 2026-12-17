'use client'

import { useMemo, useState } from 'react'
import { luggFetch, usd, VEHICLE_LABELS, type DemoRole, type PublicTrip, type QuoteResult } from './luggApi'

type Props = {
    orderType: 'Fort Lox Retrieval' | 'Customer Retrieval'
    boxIds: string[]
    userId?: string
    initialAddress?: { street?: string, city?: string, state?: string, zip?: string }
    demoRole?: DemoRole
    /** Called when the trip is booked without checkout (delivery add-on). */
    onBooked?: (trip: PublicTrip) => void
}

const input = 'w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none'

export default function LuggTripPlanner({ orderType, boxIds, userId, initialAddress, demoRole = null, onBooked }: Props) {
    const [street, setStreet] = useState(initialAddress?.street ?? '')
    const [unit, setUnit] = useState('')
    const [city, setCity] = useState(initialAddress?.city ?? '')
    const [state, setState] = useState(initialAddress?.state ?? 'FL')
    const [zip, setZip] = useState(initialAddress?.zip ?? '')
    const [instructions, setInstructions] = useState('')
    const [quote, setQuote] = useState<QuoteResult | null>(null)
    const [windowId, setWindowId] = useState('')
    const [busy, setBusy] = useState<'quote' | 'book' | null>(null)
    const [error, setError] = useState<string | null>(null)

    const isPickup = orderType === 'Fort Lox Retrieval'
    const days = useMemo(() => {
        const grouped = new Map<string, QuoteResult['windows']>()
        for (const window of quote?.windows ?? []) grouped.set(window.date, [...(grouped.get(window.date) ?? []), window])
        return [...grouped.entries()]
    }, [quote])

    const resetQuote = () => { setQuote(null); setWindowId('') }

    async function getQuote() {
        setError(null)
        if (!boxIds.length) return setError('Please select at least one box.')
        if (!street || !city || !state || !zip) return setError('Please fill out your address.')
        setBusy('quote')
        try {
            const result = await luggFetch<QuoteResult>('/api/lugg/quote', {
                method: 'POST', demoRole,
                body: JSON.stringify({ userId, orderType, boxIds, address: { street, unit, city, state, zip, instructions } }),
            })
            setQuote(result)
            setWindowId('')
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(null)
        }
    }

    async function book() {
        if (!quote || !windowId) return setError('Please choose a time.')
        setError(null)
        setBusy('book')
        try {
            const result = await luggFetch<{ trip: PublicTrip, checkoutUrl: string | null }>('/api/lugg/trips', {
                method: 'POST', demoRole, body: JSON.stringify({ userId, quoteToken: quote.quoteToken, windowId }),
            })
            if (result.checkoutUrl) {
                window.location.href = result.checkoutUrl
                return
            }
            if (result.trip.status === 'failed') {
                setError(result.trip.failureReason || 'We could not book that time. Please choose another.')
                resetQuote()
            } else {
                onBooked?.(result.trip)
            }
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setBusy(null)
        }
    }

    return (
        <div className="space-y-4" data-testid="lugg-trip-planner">
            <div className="space-y-3">
                <label className="block text-[#111111] font-bold">{isPickup ? 'Where should we pick up your boxes?' : 'Where should we deliver your boxes?'}</label>
                <input className={input} placeholder="Street address" value={street} onChange={e => { setStreet(e.target.value); resetQuote() }} aria-label="Street address" />
                <input className={input} placeholder="Apartment, suite or unit (optional)" value={unit} onChange={e => { setUnit(e.target.value); resetQuote() }} aria-label="Unit" />
                <div className="flex gap-3">
                    <input className={`${input} w-1/2`} placeholder="City" value={city} onChange={e => { setCity(e.target.value); resetQuote() }} aria-label="City" />
                    <input className={`${input} w-1/4`} placeholder="State" value={state} onChange={e => { setState(e.target.value); resetQuote() }} aria-label="State" />
                    <input className={`${input} w-1/4`} placeholder="ZIP" inputMode="numeric" value={zip} onChange={e => { setZip(e.target.value); resetQuote() }} aria-label="ZIP" />
                </div>
                <input className={input} placeholder="Notes for the crew: gate code, parking, floor (optional)" value={instructions} onChange={e => { setInstructions(e.target.value); resetQuote() }} aria-label="Crew notes" />
            </div>

            {!quote && (
                <button type="button" onClick={getQuote} disabled={busy !== null} className="w-full bg-[#1d3557] hover:bg-[#2563eb] text-white font-bold py-3 rounded transition disabled:opacity-60">
                    {busy === 'quote' ? 'Checking price and times…' : 'See price and available times'}
                </button>
            )}

            {quote && (
                <div className="space-y-4 border-t border-[#d9dfda] pt-4">
                    <div className="flex items-baseline justify-between bg-[#f5f7f2] border border-[#d9dfda] rounded p-3">
                        <div>
                            <div className="font-bold text-[#111111]">{isPickup ? 'Pickup' : 'Delivery'} of {quote.boxCount} box{quote.boxCount === 1 ? '' : 'es'}</div>
                            <div className="text-sm text-[#5f665f]">{VEHICLE_LABELS[quote.product] ?? 'Vehicle'} · Mon to Fri, 9am to 5pm</div>
                        </div>
                        <div className="text-right">
                            {quote.coveredByAddOn
                                ? <div className="font-bold text-[#15803d]">Included in your delivery add-on</div>
                                : <div className="text-2xl font-bold text-[#1d3557]" data-testid="lugg-price">{usd(quote.priceCents)}</div>}
                        </div>
                    </div>

                    <div>
                        <label className="block text-[#111111] font-bold mb-2">Choose a {isPickup ? 'pickup' : 'delivery'} window</label>
                        <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
                            {days.map(([date, windows]) => (
                                <div key={date}>
                                    <div className="text-xs font-bold uppercase tracking-wide text-[#5f665f] mb-1">{windows[0].label.split(', ').slice(0, 2).join(', ')}</div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {windows.map(window => (
                                            <button key={window.id} type="button" onClick={() => setWindowId(window.id)}
                                                className={`text-sm p-2 rounded border transition ${windowId === window.id ? 'border-[#2563eb] bg-[#eff6ff] font-bold text-[#1d3557]' : 'border-[#d9dfda] bg-white hover:border-[#2563eb]'}`}>
                                                {window.label.split(', ').slice(-1)[0]}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                        <p className="text-xs text-[#5f665f] mt-2">The crew arrives during the window you pick. {quote.coveredByAddOn ? '' : 'Your card is only charged once a crew is confirmed; if we can\'t confirm your time, the hold is released.'}</p>
                    </div>

                    <div className="flex gap-3">
                        <button type="button" onClick={resetQuote} className="px-4 py-3 rounded border border-[#d9dfda] font-bold text-[#111111] hover:bg-[#f5f7f2]">Change address</button>
                        <button type="button" onClick={book} disabled={!windowId || busy !== null} className="flex-1 bg-[#2563eb] hover:bg-[#1d3557] text-white font-bold py-3 rounded transition disabled:opacity-60" data-testid="lugg-book">
                            {busy === 'book' ? 'Booking…' : quote.coveredByAddOn ? 'Book now' : `Pay ${usd(quote.priceCents)} and book`}
                        </button>
                    </div>
                </div>
            )}

            {error && <div className="p-3 rounded bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-sm" role="alert">{error}</div>}
        </div>
    )
}
