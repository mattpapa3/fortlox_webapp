'use client'

import { useState, useEffect } from 'react'
import { isTimeSlotPast } from '@/utils/time'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/Navbar'
import { BOX_SIZES, getSubscriptionBoxCounts, monthlyBoxTotal, securityDepositTotalCents, totalBoxes } from '@/utils/boxSizes'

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
    const [deliveryAddOn, setDeliveryAddOn] = useState(false)
    const [transportMethod, setTransportMethod] = useState<'Fort Lox' | 'Customer'>('Fort Lox')

    // Date & Address State
    const [scheduledDate, setScheduledDate] = useState('')
    const [scheduledTime, setScheduledTime] = useState('')
    const [street, setStreet] = useState('')
    const [city, setCity] = useState('')
    const [state, setState] = useState('')
    const [zip, setZip] = useState('')
    const [pickupNames, setPickupNames] = useState<string[]>([])
    const [pickupName, setPickupName] = useState('')

    const [bookedSlots, setBookedSlots] = useState<{ date: string, time: string }[]>([])

    const PRICE_DELIVERY_ADDON = 25
    const boxCounts = { small: smallBoxes, medium: mediumBoxes, large: largeBoxes, xlarge: xlargeBoxes }
    const boxSetters = { small: setSmallBoxes, medium: setMediumBoxes, large: setLargeBoxes, xlarge: setXlargeBoxes }
    const boxOptions = BOX_SIZES.map(size => ({ ...size, quantity: boxCounts[size.key], setQuantity: boxSetters[size.key] }))
    const hasBoxes = totalBoxes(boxCounts) > 0
    const canCheckout = hasBoxes || (Boolean(currentSubscription) && deliveryAddOn)
    const currentTotal = monthlyBoxTotal(boxCounts) + (deliveryAddOn ? PRICE_DELIVERY_ADDON : 0)
    const securityDeposit = securityDepositTotalCents(boxCounts) / 100
    const totalDue = currentTotal + securityDeposit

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
                router.push('/dashboard?upgrade=success')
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

        const fetchBookedSlots = async () => {
            const todayStr = new Date().toISOString().split('T')[0];
            const { data } = await supabase
                .from('orders')
                .select('scheduled_date, scheduled_time')
                .gte('scheduled_date', todayStr)
                .in('status', ['Waiting for Approval', 'Scheduled', 'Ready', 'In Transit'])

            if (data) {
                setBookedSlots(data.map(d => ({ date: d.scheduled_date, time: d.scheduled_time })))
            }
        }

        fetchUserData()
        fetchBookedSlots()
    }, [supabase])

    const handleCheckout = async (e: React.FormEvent) => {
        e.preventDefault()

        const todayStr = new Date().toISOString().split('T')[0];
        const nowStr = new Date().toTimeString().slice(0, 5);
        if (hasBoxes && scheduledDate === todayStr && scheduledTime < nowStr) {
            return alert("You cannot select a time in the past.");
        }

        if (!user) {
            router.push('/login?redirect=/orders')
            return
        }

        const existing = getSubscriptionBoxCounts(currentSubscription)
        const totals = { small: existing.small + smallBoxes, medium: existing.medium + mediumBoxes, large: existing.large + largeBoxes, xlarge: existing.xlarge + xlargeBoxes }
        if (!canCheckout || totalBoxes(totals) === 0) {
            return alert('Select at least one box, or add delivery to your existing plan.')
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
            logistics: { transportMethod, scheduledDate, scheduledTime, street, city, state, zip, signatureRequired: true, pickupName },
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
                        logistics: {
                            transportMethod,
                            scheduledDate,
                            scheduledTime,
                            street: transportMethod === 'Fort Lox' ? street : null,
                            city: transportMethod === 'Fort Lox' ? city : null,
                            state: transportMethod === 'Fort Lox' ? state : null,
                            zip: transportMethod === 'Fort Lox' ? zip : null,
                            signatureRequired: true,
                            pickupName: transportMethod === 'Customer' ? pickupName : null
                        },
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
                                            <img src="/assets/New_Box.png" alt={size.label + ' storage box'} />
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

                            {/* Delivery Add-On Row */}
                            {!currentSubscription?.delivery_add_on && (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', border: deliveryAddOn ? '2px solid var(--blue-700)' : '1px solid var(--line)', borderRadius: '8px', backgroundColor: deliveryAddOn ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s' }} onClick={() => setDeliveryAddOn(!deliveryAddOn)}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                                        <div style={{ width: '80px', height: '80px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#e2e8f0', borderRadius: '8px', fontSize: '2rem' }}>🚚</div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                            <h3 style={{ fontSize: '1.4rem', color: 'var(--ink)', margin: 0, fontWeight: 900 }}>Free Delivery & Pick Ups</h3>
                                            <span style={{ color: 'var(--muted)', fontSize: '1rem' }}>Never pay a delivery fee again</span>
                                            <span style={{ color: 'var(--blue-700)', fontWeight: 800, fontSize: '1.1rem' }}>$25 / month</span>
                                        </div>
                                    </div>
                                    <div style={{ paddingRight: '20px' }}>
                                        <input type="checkbox" checked={deliveryAddOn} onChange={() => setDeliveryAddOn(!deliveryAddOn)} style={{ transform: 'scale(1.5)', accentColor: 'var(--blue-700)', cursor: 'pointer' }} onClick={(e) => e.stopPropagation()} />
                                    </div>
                                </div>
                            )}
                        </div>

                        <form id="checkout-form" onSubmit={handleCheckout} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '1.1rem', fontWeight: 900, color: 'var(--blue-900)', marginBottom: '12px' }}>How would you like to receive your boxes?</label>
                                <div style={{ display: 'flex', gap: '16px' }}>
                                    <button
                                        type="button"
                                        onClick={() => setTransportMethod('Fort Lox')}
                                        className={transportMethod === 'Fort Lox' ? 'button button-primary' : 'button button-secondary'}
                                        style={{ flex: 1, padding: '16px', fontSize: '1.1rem' }}
                                    >
                                        Fort Lox Delivery
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setTransportMethod('Customer')}
                                        className={transportMethod === 'Customer' ? 'button button-primary' : 'button button-secondary'}
                                        style={{ flex: 1, padding: '16px', fontSize: '1.1rem' }}
                                    >
                                        Self Pick Up
                                    </button>
                                </div>
                                {transportMethod === 'Customer' && (
                                    <div style={{ marginTop: '16px', backgroundColor: 'var(--soft)', padding: '16px', borderRadius: '8px', border: '1px solid var(--line)' }}>
                                        <div style={{ fontWeight: 900, color: 'var(--blue-900)', fontSize: '1rem', marginBottom: '4px' }}>Fort Lox Facility</div>
                                        <div style={{ color: 'var(--blue-900)', fontSize: '0.9rem' }}>1331 South Dixie Highway, Unit 5A</div>
                                        <div style={{ color: 'var(--blue-900)', fontSize: '0.9rem' }}>Pompano Beach, FL 33060</div>
                                    </div>
                                )}
                            </div>

                            {transportMethod === 'Fort Lox' && (
                                <div style={{ backgroundColor: 'var(--soft)', padding: '24px', borderRadius: '8px', border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    <h4 style={{ margin: 0, fontWeight: 900, color: 'var(--blue-900)', fontSize: '1.1rem' }}>Delivery Address</h4>
                                    <input type="text" required={hasBoxes} placeholder="Street Address" value={street} onChange={(e) => setStreet(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                    <div style={{ display: 'flex', gap: '16px' }}>
                                        <input type="text" required={hasBoxes} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} style={{ flex: 2, padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                        <div style={{ display: 'flex', gap: '16px', flex: 3 }}>
                                            <input type="text" required={hasBoxes} placeholder="State" value={state} onChange={(e) => setState(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                            <input type="text" required={hasBoxes} placeholder="Zip" value={zip} onChange={(e) => setZip(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {transportMethod === 'Customer' && (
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
                            )}

                            <div style={{ display: 'flex', gap: '16px' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '1rem', fontWeight: 900, color: 'var(--blue-900)', marginBottom: '8px' }}>{transportMethod === 'Fort Lox' ? 'Delivery Date' : 'Pick Up Date'}</label>
                                    <input type="date" min={new Date().toISOString().split('T')[0]} required={hasBoxes} value={scheduledDate} onChange={(e) => { setScheduledDate(e.target.value); setScheduledTime(''); }} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1.1rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '1rem', fontWeight: 900, color: 'var(--blue-900)', marginBottom: '8px' }}>Time</label>
                                    <select required={hasBoxes} disabled={!scheduledDate} value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1.1rem', outline: 'none', boxSizing: 'border-box', backgroundColor: scheduledDate ? '#fff' : 'var(--soft)', cursor: scheduledDate ? 'pointer' : 'not-allowed', color: scheduledDate ? 'inherit' : '#9ca3af', appearance: 'auto' }}>
                                        <option value="" disabled>Select Time Window</option>
                                        <option value="08:00" disabled={bookedSlots.some(s => s.date === scheduledDate && s.time?.startsWith('08:00')) || isTimeSlotPast(scheduledDate, '08:00')}>Morning (8-11 AM) {bookedSlots.some(s => s.date === scheduledDate && s.time?.startsWith('08:00')) ? '(Booked)' : ''}</option>
                                        <option value="11:00" disabled={bookedSlots.some(s => s.date === scheduledDate && s.time?.startsWith('11:00')) || isTimeSlotPast(scheduledDate, '11:00')}>Afternoon (11 AM-2 PM) {bookedSlots.some(s => s.date === scheduledDate && s.time?.startsWith('11:00')) ? '(Booked)' : ''}</option>
                                        <option value="14:00" disabled={bookedSlots.some(s => s.date === scheduledDate && s.time?.startsWith('14:00')) || isTimeSlotPast(scheduledDate, '14:00')}>Evening (2-5 PM) {bookedSlots.some(s => s.date === scheduledDate && s.time?.startsWith('14:00')) ? '(Booked)' : ''}</option>
                                    </select>
                                    {scheduledDate && bookedSlots.filter(s => s.date === scheduledDate).length >= 3 && (
                                        <span style={{ color: '#eab308', fontSize: '0.85rem', fontWeight: 700, marginTop: '8px', display: 'block' }}>All time slots are booked for this date.</span>
                                    )}
                                </div>
                            </div>
                            {transportMethod === 'Fort Lox' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '8px' }}>
                                    <span style={{ color: 'var(--ink)', fontSize: '0.9rem', fontWeight: 600, backgroundColor: '#f0f4f8', padding: '10px', borderRadius: '6px', borderLeft: '4px solid var(--blue-700)' }}>
                                        Signature will be required upon delivery, or else Fort Lox will not complete the delivery.
                                    </span>
                                </div>
                            )}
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
                            {deliveryAddOn && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '1.1rem' }}>
                                    <span>Delivery Add-on</span>
                                    <span>${PRICE_DELIVERY_ADDON}.00</span>
                                </div>
                            )}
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
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', paddingTop: '20px', borderTop: '1px solid var(--line)' }}>
                                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--ink)' }}>Total Due</span>
                                <span style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--blue-700)' }}>${totalDue.toFixed(2)}</span>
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
