'use client'
import { PICKUP_TIME_SLOTS, getAppointmentWindowNotice, formatPickupTime as formatTime } from '@/utils/pickupTimes'

import { useState, useEffect } from 'react'
import { getBoxImageSrc } from '@/utils/boxImages'
import { getEasternClock, isTimeSlotPast } from '@/utils/time'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/Navbar'
import schedulingStyles from '@/components/MobileScheduling.module.css'
import { BOX_SIZES, getSubscriptionBoxCounts, monthlyBoxTotal, securityDepositTotalCents, totalBoxes } from '@/utils/boxSizes'
import { luggFetch, usd, type QuoteResult } from '@/components/lugg/luggApi'

const deliveryEnabled = process.env.NEXT_PUBLIC_FORTLOX_DELIVERY_ENABLED === 'true'
const deliveryDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const deliveryTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

export default function OrdersPage() {
    const router = useRouter()
    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    const [previewData, setPreviewData] = useState<{ amountDueToday: string, nextMonthTotal: string, securityDeposit: string } | null>(null)
    const [isProcessing, setIsProcessing] = useState(false)
    const [upgradePayload, setUpgradePayload] = useState<any>(null) // Stores the cart data while they look at the modal

    // Auth & DB State
    const [user, setUser] = useState<any>(null)
    const [currentSubscription, setCurrentSubscription] = useState<any>(null)
    const [loadingAuth, setLoadingAuth] = useState(true)

    // Order State
    const [smallBoxes, setSmallBoxes] = useState(0)
    const [mediumBoxes, setMediumBoxes] = useState(0)
    const [largeBoxes, setLargeBoxes] = useState(0)
    const [xlargeBoxes, setXlargeBoxes] = useState(0)
    const deliveryAddOn = false
    const [transportMethod, setTransportMethod] = useState<'Lugg' | 'Customer'>(deliveryEnabled ? 'Lugg' : 'Customer') // delivery first
    const delivery = transportMethod === 'Lugg'
    const [unit, setUnit] = useState('')
    const [instructions, setInstructions] = useState('')
    const [estimate, setEstimate] = useState<{ key: string, quote: QuoteResult } | null>(null)
    const [deliveryDate, setDeliveryDate] = useState('')
    const [windowId, setWindowId] = useState('')
    const [quoting, setQuoting] = useState(false)
    const [quoteError, setQuoteError] = useState('')

    // Date & Address State
    const [scheduledDate, setScheduledDate] = useState('')
    const [scheduledTime, setScheduledTime] = useState('')
    const [street, setStreet] = useState('')
    const [city, setCity] = useState('')
    const [state, setState] = useState('')
    const [zip, setZip] = useState('')
    const [pickupNames, setPickupNames] = useState<string[]>([])
    const [pickupName, setPickupName] = useState('')

    const boxCounts = { small: smallBoxes, medium: mediumBoxes, large: largeBoxes, xlarge: xlargeBoxes }
    const boxSetters = { small: setSmallBoxes, medium: setMediumBoxes, large: setLargeBoxes, xlarge: setXlargeBoxes }
    const boxOptions = BOX_SIZES.map(size => ({ ...size, quantity: boxCounts[size.key], setQuantity: boxSetters[size.key] }))
    const hasBoxes = totalBoxes(boxCounts) > 0
    const address = { street, city, state, zip, unit, instructions }
    const quoteKey = JSON.stringify({ counts: boxCounts, address })
    const quote = delivery && estimate?.key === quoteKey ? estimate.quote : null
    const deliveryDates = Array.from(new Set(quote?.windows.map(slot => slot.date)))
    const deliveryWindows = quote?.windows.filter(slot => slot.date === deliveryDate) ?? []
    const selectedWindow = deliveryWindows.find(slot => slot.id === windowId)
    const canCheckout = hasBoxes && (!delivery || !!selectedWindow)
    const currentTotal = monthlyBoxTotal(boxCounts)
    const securityDeposit = securityDepositTotalCents(boxCounts) / 100
    const totalDue = currentTotal + securityDeposit + (quote?.priceCents ?? 0) / 100

    async function getDeliveryQuote() {
        if (!user) return router.push('/login?redirect=/orders')
        setQuoting(true)
        setEstimate(null)
        setQuoteError('')
        setDeliveryDate('')
        setWindowId('')
        try {
            const result = await luggFetch<QuoteResult>('/api/lugg/quote', {
                method: 'POST', body: JSON.stringify({ orderType: 'New Box', counts: boxCounts, address }),
            })
            setEstimate({ key: quoteKey, quote: result })
        } catch (error) {
            setQuoteError(error instanceof Error ? error.message : 'Unable to get delivery times.')
        } finally {
            setQuoting(false)
        }
    }

    const confirmAndPayUpgrade = async () => {
        setIsProcessing(true)
        try {
            const response = await fetch('/api/upgrade', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(upgradePayload),
            })
            const data = await response.json()
            if (!response.ok || !data.success) throw new Error(data.error || "Unable to update your plan.")
            if (data.success) {
                router.push('/dashboard?upgrade=success' + (data.tripId ? '&lugg_trip=' + encodeURIComponent(data.tripId) : ''))
            }
        } catch (error) {
            console.error("Upgrade failed", error)
            alert(error instanceof Error ? error.message : "Unable to update your plan.")
        } finally {
            setIsProcessing(false)
        }
    }

    useEffect(() => {
        const fetchUserData = async () => {
            const { data: { session } } = await supabase.auth.getSession()

            if (session?.user) {
                setUser(session.user)

                // Fetch their current active subscription if they have one
                const { data: sub } = await supabase
                    .from('subscriptions')
                    .select('*')
                    .eq('user_id', session.user.id)
                    .eq('status', 'Active')
                    .single()

                if (sub) setCurrentSubscription(sub)

                // Fetch their profile for address autofill
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('address, city, state, zip, pickup_names')
                    .eq('user_id', session.user.id)
                    .single()

                if (profile) {
                    if (profile.address) setStreet(profile.address)
                    if (profile.city) setCity(profile.city)
                    if (profile.state) setState(profile.state)
                    if (profile.zip) setZip(profile.zip)
                    if (profile.pickup_names) setPickupNames(profile.pickup_names)
                }
            }
            setLoadingAuth(false)
        }

        fetchUserData()
    }, [supabase])

    const handleCheckout = async (e: React.FormEvent) => {
        e.preventDefault()

        if (isProcessing) return
        if (delivery && !selectedWindow) return alert('Get a delivery quote and choose a time first.')
        if (!delivery && hasBoxes && isTimeSlotPast(scheduledDate, scheduledTime)) {
            return alert("You cannot select a time in the past.");
        }

        if (!user) {
            router.push('/login?redirect=/orders')
            return
        }

        const existing = getSubscriptionBoxCounts(currentSubscription)
        const totals = { small: existing.small + smallBoxes, medium: existing.medium + mediumBoxes, large: existing.large + largeBoxes, xlarge: existing.xlarge + xlargeBoxes }
        if (!canCheckout || totalBoxes(totals) === 0) {
            return alert('Select at least one box.')
        }
        const prices = {
            small: process.env.NEXT_PUBLIC_STRIPE_PRICE_SMALL_BOX,
            medium: process.env.NEXT_PUBLIC_STRIPE_PRICE_MEDIUM_BOX,
            large: process.env.NEXT_PUBLIC_STRIPE_PRICE_LARGE_BOX,
            xlarge: process.env.NEXT_PUBLIC_STRIPE_PRICE_XLARGE_BOX,
        }
        const checkoutItems = BOX_SIZES.filter(size => totals[size.key] > 0).map(size => ({ priceId: prices[size.key], quantity: totals[size.key] }))
        if (checkoutItems.some(item => !item.priceId)) return alert('A selected box size is not configured for checkout yet.')

        const payload = {
            userId: user.id,
            stripeSubscriptionId: currentSubscription?.stripe_subscription_id,
            newItems: checkoutItems,
            smallBoxesAdded: smallBoxes,
            mediumBoxesAdded: mediumBoxes,
            largeBoxesAdded: largeBoxes,
            xlargeBoxesAdded: xlargeBoxes,
            logistics: delivery
                ? { transportMethod, ...address, quoteToken: quote?.quoteToken, windowId }
                : { transportMethod, scheduledDate, scheduledTime, signatureRequired: true, pickupName },
            deliveryAddOn
        }

        setIsProcessing(true)
        try {
            if (currentSubscription?.stripe_subscription_id) {
                // EXISTING CUSTOMER: Send to our new Upgrade Route
                setUpgradePayload(payload) // Save the cart data
                const response = await fetch('/api/preview-upgrade', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        stripeSubscriptionId: currentSubscription.stripe_subscription_id,
                        newItems: checkoutItems,
                        logistics: payload.logistics,
                        deliveryAddOn
                    }),
                })

                const data = await response.json()
                if (!response.ok || !data.success) throw new Error(data.error || "Unable to preview this update.")
                if (data.success) {
                    setUpgradePayload({ ...payload, prorationDate: data.prorationDate })
                    setPreviewData({ amountDueToday: data.amountDueToday, nextMonthTotal: data.nextMonthTotal, securityDeposit: data.securityDeposit })
                }
                setIsProcessing(false)

            }
            else {
                const response = await fetch('/api/checkout', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: user.id,
                        items: checkoutItems,
                        logistics: payload.logistics,
                        smallBoxes,
                        mediumBoxes,
                        largeBoxes,
                        xlargeBoxes,
                        deliveryAddOn
                    }),
                })

                const data = await response.json()

                if (!response.ok || !data.url) throw new Error(data.error || "Unable to start checkout.")

                // Redirect the user to the Stripe Checkout page!
                if (data.url) {
                    window.location.href = data.url
                }
            }
        }
        catch (error) {
            console.error("Checkout failed", error)
            alert(error instanceof Error ? error.message : "Checkout failed. Please try again.")
        } finally {
            setIsProcessing(false)
        }
    }

    if (loadingAuth) {
        return (
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--soft)' }}>
                Loading...
            </div>
        )
    }

    return (
        <div style={{ backgroundColor: 'var(--soft)', minHeight: '100vh', padding: '100px 24px 60px' }}>
            <Navbar />
            <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'flex', gap: '40px', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-start' }}>

                {/* Left Column */}
                <div style={{ flex: '1 1 600px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '30px' }}>

                    {user && currentSubscription && (
                        <div style={{ backgroundColor: 'var(--soft-blue)', border: '1px solid var(--blue-600)', borderRadius: '8px', padding: '24px' }}>
                            <h2 style={{ fontSize: '1.2rem', color: 'var(--blue-900)', marginBottom: '8px', fontWeight: 900, marginTop: 0 }}>Your Current Storage Plan</h2>
                            <p style={{ color: 'var(--muted)', margin: 0 }}>
                                Your plan includes {BOX_SIZES.map(size => getSubscriptionBoxCounts(currentSubscription)[size.key] + ' ' + size.label.toLowerCase()).join(', ')} boxes. Add more boxes below.

                            </p>
                        </div>
                    )}

                    <div className="order-builder" style={{ backgroundColor: '#ffffff', border: '1px solid var(--line)', borderRadius: '8px', boxShadow: 'var(--shadow)' }}>
                        <h2 style={{ fontSize: '2.5rem', color: 'var(--blue-900)', marginBottom: '30px', fontWeight: 900, textAlign: 'center', marginTop: 0 }}>Build Your Order</h2>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '40px' }}>
                            <div className="order-box-grid" role="group" aria-label="Choose box quantities">
                                {boxOptions.map(size => (
                                    <article key={size.key} className={'order-box-option' + (size.quantity > 0 ? ' is-selected' : '')}>
                                        <div className="order-box-option-header">
                                            <img src={getBoxImageSrc(size.label)} alt={size.label + ' storage box'} />
                                            <div>
                                                <h3>{size.label} Box</h3>
                                                <p className="order-box-dimensions">{size.dimensions} in</p>
                                                <p className="order-box-price">&#36;{size.monthlyPrice}<span> / month each</span></p>
                                                <p className="order-box-dimensions">+ &#36;{size.securityDepositCents / 100} one-time deposit per box</p>
                                            </div>
                                        </div>
                                        <div className="order-box-option-footer">
                                            <span>Quantity</span>
                                            <div className="box-quantity-controls">
                                                <button type="button" aria-label={'Remove one ' + size.label.toLowerCase() + ' box'} disabled={size.quantity === 0 || isProcessing} onClick={() => size.setQuantity(quantity => Math.max(0, quantity - 1))}>-</button>
                                                <output aria-label={size.label + ' box quantity'} aria-live="polite">{size.quantity}</output>
                                                <button type="button" aria-label={'Add one ' + size.label.toLowerCase() + ' box'} disabled={isProcessing} onClick={() => size.setQuantity(quantity => quantity + 1)}>+</button>
                                            </div>
                                        </div>
                                    </article>
                                ))}
                            </div>

                        </div>

                        <form id="checkout-form" onSubmit={handleCheckout} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                            {deliveryEnabled && (
                                <div className="flex gap-1 rounded-xl bg-[#f1f3f6] p-1" role="group" aria-label="How to receive your boxes">
                                    {(['Lugg', 'Customer'] as const).map(method => (
                                        <button key={method} type="button" aria-pressed={transportMethod === method}
                                            disabled={isProcessing} onClick={() => setTransportMethod(method)}
                                            className="flex-1 cursor-pointer rounded-lg py-3 font-bold text-[#5f665f] aria-pressed:bg-white aria-pressed:text-[#1d3557] aria-pressed:shadow-sm">
                                            {method === 'Lugg' ? 'Delivery' : 'Pick Up'}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {delivery ? (
                                <fieldset disabled={isProcessing || quoting} className="grid min-w-0 gap-4">
                                    <h4 className="text-lg font-black text-[#1d3557]">Delivery address</h4>
                                    <div className="grid grid-cols-2 gap-3 [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-[#d9dfda] [&_input]:p-3 [&_label]:grid [&_label]:gap-1">
                                        <label className="col-span-2">Street address<input autoComplete="address-line1" required maxLength={120} value={street} onChange={e => setStreet(e.target.value)} /></label>
                                        <label>Unit (optional)<input autoComplete="address-line2" maxLength={40} value={unit} onChange={e => setUnit(e.target.value)} /></label>
                                        <label>City<input autoComplete="address-level2" required maxLength={60} value={city} onChange={e => setCity(e.target.value)} /></label>
                                        <label>State<input autoComplete="address-level1" required maxLength={30} value={state} onChange={e => setState(e.target.value)} /></label>
                                        <label>ZIP code<input autoComplete="postal-code" required maxLength={10} value={zip} onChange={e => setZip(e.target.value)} /></label>
                                        <label className="col-span-2">Delivery instructions (optional)<input maxLength={300} value={instructions} placeholder="Parking or entrance directions" onChange={e => setInstructions(e.target.value)} /></label>
                                    </div>
                                    <button className="button button-secondary disabled:opacity-50" type="button"
                                        disabled={!hasBoxes || !street.trim() || !city.trim() || !state.trim() || !zip.trim()}
                                        onClick={getDeliveryQuote}>{quoting ? 'Checking availability…' : quote ? 'Refresh delivery quote' : 'Get delivery price and times'}</button>
                                    {quoteError && <p role="alert" className="text-sm text-red-700">{quoteError}</p>}
                                    {quote && <>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <label className="grid min-w-0 gap-2 font-bold">Delivery date
                                                <select className="w-full min-w-0 rounded-lg border border-[#d9dfda] bg-white p-3 font-normal" required value={deliveryDate}
                                                    onChange={e => { setDeliveryDate(e.target.value); setWindowId('') }}>
                                                    <option value="">Choose a date</option>
                                                    {deliveryDates.map(date => <option key={date} value={date}>{deliveryDay.format(new Date(date))}</option>)}
                                                </select>
                                            </label>
                                            <label className="grid min-w-0 gap-2 font-bold">Delivery time (Eastern)
                                                <select className="w-full min-w-0 rounded-lg border border-[#d9dfda] bg-white p-3 font-normal disabled:opacity-50" required disabled={!deliveryDate}
                                                    value={windowId} onChange={e => setWindowId(e.target.value)}>
                                                    <option value="">Choose a time</option>
                                                    {deliveryWindows.map(slot => <option key={slot.id} value={slot.id}>
                                                        {deliveryTime.format(new Date(slot.startAt))} – {deliveryTime.format(new Date(slot.endAt))}
                                                    </option>)}
                                                </select>
                                            </label>
                                        </div>
                                        <p className="text-sm text-[#5f665f]">Your delivery is confirmed after payment and crew acceptance. {selectedWindow?.cancelNote}</p>
                                    </>}
                                </fieldset>
                            ) : <>
                                <div>
                                    <h4 className="text-lg font-black text-[#1d3557]">Pick Up Address</h4>
                                    <div style={{ marginTop: '16px', backgroundColor: 'var(--soft)', padding: '16px', borderRadius: '8px', border: '1px solid var(--line)' }}>
                                        <div style={{ fontWeight: 900, color: 'var(--blue-900)', fontSize: '1rem', marginBottom: '4px' }}>Fort Lox Facility</div>
                                        <div style={{ color: 'var(--blue-900)', fontSize: '0.9rem' }}>1331 South Dixie Highway, Unit 5A</div>
                                        <div style={{ color: 'var(--blue-900)', fontSize: '0.9rem' }}>Pompano Beach, FL 33060</div>
                                    </div>
                                </div>
                                <div style={{ backgroundColor: 'var(--soft)', padding: '24px', borderRadius: '8px', border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    <h4 style={{ margin: 0, fontWeight: 900, color: 'var(--blue-900)', fontSize: '1.1rem' }}>Who will be picking the boxes up?</h4>
                                    {pickupNames.length > 0 && (
                                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                            {pickupNames.map(name => (
                                                <button
                                                    key={name}
                                                    type="button"
                                                    onClick={() => setPickupName(name)}
                                                    style={{
                                                        padding: '8px 16px',
                                                        borderRadius: '24px',
                                                        border: pickupName === name ? '2px solid var(--blue-900)' : '1px solid var(--line)',
                                                        backgroundColor: pickupName === name ? 'var(--blue-50)' : '#fff',
                                                        color: pickupName === name ? 'var(--blue-900)' : 'inherit',
                                                        cursor: 'pointer',
                                                        fontWeight: pickupName === name ? 600 : 400
                                                    }}
                                                >
                                                    {name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    <input type="text" required={hasBoxes} placeholder="Enter name" value={pickupName} onChange={(e) => setPickupName(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#666', fontStyle: 'italic' }}>*This person will be required to show their ID upon pick up. Please put their full name.</p>
                                </div>
                            <div className={schedulingStyles.dateTimeRow} style={{ display: 'flex', gap: '16px' }}>
                                <div style={{ flex: 1 }}>
                                    <label htmlFor="order-pickup-date" style={{ display: 'block', fontSize: '1rem', fontWeight: 900, color: 'var(--blue-900)', marginBottom: '8px' }}>Pick Up Date</label>
                                    <input id="order-pickup-date" type="date" min={getEasternClock().date} required={hasBoxes} value={scheduledDate} onChange={(e) => { setScheduledDate(e.target.value); setScheduledTime(''); }} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1.1rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label htmlFor="order-pickup-time" style={{ display: 'block', fontSize: '1rem', fontWeight: 900, color: 'var(--blue-900)', marginBottom: '8px' }}>Time *</label>
                                    <select id="order-pickup-time" aria-describedby="appointment-scheduledTime-notice" required={hasBoxes} disabled={!scheduledDate} value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1.1rem', outline: 'none', boxSizing: 'border-box', backgroundColor: scheduledDate ? '#fff' : 'var(--soft)', cursor: scheduledDate ? 'pointer' : 'not-allowed', color: scheduledDate ? 'inherit' : '#9ca3af', appearance: 'auto' }}>
                                        <option value="" disabled>Select Time *</option>
                                        {PICKUP_TIME_SLOTS.map(time => (
                                            <option key={time} value={time} disabled={isTimeSlotPast(scheduledDate, time)}>{formatTime(time)}</option>
                                        ))}
                                    </select>
                                    <p className={schedulingStyles.notice} id="appointment-scheduledTime-notice" style={{ margin: '8px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--muted, #5f665f)' }}>{getAppointmentWindowNotice('pick up')}</p>

                                </div>
                            </div>
                            </>}
                        </form>
                    </div>
                </div>

                {/* Right Column: Order Summary */}
                <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ backgroundColor: '#ffffff', padding: '32px', border: '1px solid var(--line)', borderRadius: '8px', boxShadow: 'var(--shadow)', position: 'sticky', top: '120px' }}>
                        <h3 style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--blue-900)', margin: '0 0 24px', paddingBottom: '20px', borderBottom: '1px solid var(--line)', marginTop: 0 }}>Order Summary</h3>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '32px' }}>
                            {boxOptions.map(size => (
                                <div key={size.key} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', color: 'var(--muted)', fontSize: '1rem' }}>
                                    <span>{size.label} Boxes ({size.quantity})</span>
                                    <span>&#36;{(size.quantity * size.monthlyPrice).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>

                        {/* Pricing Totals */}
                        <div style={{ display: 'flex', flexDirection: 'column', marginBottom: '32px', paddingTop: '24px', borderTop: '1px solid var(--line)' }}>

                            {/* Final Total */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--ink)' }}>Monthly Total</span>
                                <span style={{ fontSize: '2.2rem', fontWeight: 900, color: 'var(--blue-700)' }}>${currentTotal}.00</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: '16px', color: 'var(--muted)' }}>
                                <span>Security Deposit (one-time)</span>
                                <span>${securityDeposit.toFixed(2)}</span>
                            </div>
                            {delivery && <div aria-live="polite" className="mt-4 flex justify-between gap-3 text-[#1d3557]">
                                <span>Lugg Delivery (one-time)</span>
                                <strong>{quote ? quote.coveredByAddOn ? 'Included' : usd(quote.priceCents) : 'Awaiting quote'}</strong>
                            </div>}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', paddingTop: '20px', borderTop: '1px solid var(--line)' }}>
                                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--ink)' }}>{currentSubscription ? 'Before proration' : 'Total Due'}</span>
                                <span style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--blue-700)' }}>{delivery && !quote ? '—' : usd(Math.round(totalDue * 100))}</span>
                            </div>
                            {currentSubscription && <p style={{ fontSize: '0.85rem', color: 'var(--muted)', margin: '12px 0 0' }}>Your plan update confirmation will show the exact total after prorating this month's subscription charges. The deposit is charged in full.</p>}
                        </div>

                        <button
                            type="submit"
                            form="checkout-form"
                            disabled={!canCheckout || isProcessing}
                            className={canCheckout ? 'button button-primary button-large' : 'button button-secondary button-large'}
                            style={{ width: '100%', opacity: !canCheckout || isProcessing ? 0.6 : 1, cursor: !canCheckout || isProcessing ? 'not-allowed' : 'pointer', fontSize: '1.1rem' }}
                        >
                            {isProcessing ? 'Processing...' : 'Continue to Checkout'}
                        </button>
                    </div>
                </div>
            </div>
            {previewData && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 1000, backdropFilter: 'blur(4px)' }}>
                    <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '450px', width: '100%', padding: '32px', boxShadow: 'var(--shadow)', border: '1px solid var(--line)' }}>
                        <h2 style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--blue-900)', margin: '0 0 16px 0' }}>Confirm Plan Update</h2>
                        <p style={{ color: 'var(--muted)', fontSize: '1rem', lineHeight: '1.5', margin: '0 0 24px 0' }}>
                            Your total includes prorated subscription charges and a one-time security deposit for the boxes you are adding.
                        </p>

                        <div style={{ backgroundColor: 'var(--soft)', padding: '20px', borderRadius: '8px', border: '1px solid var(--line)', marginBottom: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '0.95rem', color: 'var(--muted)' }}>
                                <span>Included Security Deposit:</span>
                                <span>${previewData.securityDeposit}</span>
                            </div>
                            {quote && <div className="flex justify-between gap-3"><span>Lugg Delivery (one-time)</span><span>{quote.coveredByAddOn ? 'Included' : usd(quote.priceCents)}</span></div>}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '1.1rem' }}>
                                <span style={{ fontWeight: 800, color: 'var(--ink)' }}>Due Today:</span>
                                <span style={{ fontWeight: 900, color: 'var(--blue-700)', fontSize: '1.2rem' }}>${previewData.amountDueToday}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.95rem', color: 'var(--muted)', borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                                <span>New Monthly Rate:</span>
                                <span>${previewData.nextMonthTotal} / mo</span>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '16px' }}>
                            <button
                                onClick={() => setPreviewData(null)}
                                disabled={isProcessing}
                                className="button button-secondary"
                                style={{ flex: 1, padding: '14px', fontSize: '1rem' }}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={confirmAndPayUpgrade}
                                disabled={isProcessing}
                                className="button button-primary"
                                style={{ flex: 1, padding: '14px', fontSize: '1rem' }}
                            >
                                {isProcessing ? 'Processing...' : 'Confirm & Pay'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
