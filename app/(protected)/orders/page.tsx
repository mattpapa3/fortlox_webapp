'use client'

import { useState, useEffect } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/Navbar'

export default function OrdersPage() {
    const router = useRouter()
    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    const [previewData, setPreviewData] = useState<{ amountDueToday: string, nextMonthTotal: string } | null>(null)
    const [isProcessing, setIsProcessing] = useState(false)
    const [upgradePayload, setUpgradePayload] = useState<any>(null) // Stores the cart data while they look at the modal

    // Auth & DB State
    const [user, setUser] = useState<any>(null)
    const [currentSubscription, setCurrentSubscription] = useState<any>(null)
    const [loadingAuth, setLoadingAuth] = useState(true)

    // Order State
    const [smallBoxes, setSmallBoxes] = useState(0)
    const [largeBoxes, setLargeBoxes] = useState(0)
    const [transportMethod, setTransportMethod] = useState<'Fort Lox' | 'Customer'>('Fort Lox')

    // Date & Address State
    const [scheduledDate, setScheduledDate] = useState('')
    const [scheduledTime, setScheduledTime] = useState('')
    const [street, setStreet] = useState('')
    const [city, setCity] = useState('')
    const [state, setState] = useState('')
    const [zip, setZip] = useState('')

    const PRICE_SMALL_BOX = 20
    const PRICE_LARGE_BOX = 30

    // Bundle Pricing Mapping
    const BUNDLES = {
        small: { 3: 54, 6: 96, 12: 180 },
        large: { 3: 75, 6: 150, 12: 275 }
    }

    const isMixed = smallBoxes > 0 && largeBoxes > 0
    let activeBundleName = null
    let currentTotal = 0
    const subtotal = (smallBoxes * PRICE_SMALL_BOX) + (largeBoxes * PRICE_LARGE_BOX)

    if (!isMixed && smallBoxes > 0 && BUNDLES.small[smallBoxes as keyof typeof BUNDLES.small]) {
        activeBundleName = `${smallBoxes} Small Box Bundle`
        currentTotal = BUNDLES.small[smallBoxes as keyof typeof BUNDLES.small]
    } else if (!isMixed && largeBoxes > 0 && BUNDLES.large[largeBoxes as keyof typeof BUNDLES.large]) {
        activeBundleName = `${largeBoxes} Large Box Bundle`
        currentTotal = BUNDLES.large[largeBoxes as keyof typeof BUNDLES.large]
    } else {
        currentTotal = subtotal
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
            if (data.success) {
                router.push('/dashboard?upgrade=success')
            }
        } catch (error) {
            console.error("Upgrade failed", error)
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
            }
            setLoadingAuth(false)
        }

        fetchUserData()
    }, [supabase])

    const calculateTotal = () => {
        return (smallBoxes * PRICE_SMALL_BOX) + (largeBoxes * PRICE_LARGE_BOX)
    }

    const handleCheckout = async (e: React.FormEvent) => {
        e.preventDefault()

        const todayStr = new Date().toISOString().split('T')[0];
        const nowStr = new Date().toTimeString().slice(0, 5);
        if (scheduledDate === todayStr && scheduledTime < nowStr) {
            return alert("You cannot select a time in the past.");
        }

        if (!user) {
            router.push('/login?redirect=/orders')
            return
        }

        // 1. Calculate the GRAND TOTAL (Existing Boxes + New Cart Boxes)
        const existingSmall = currentSubscription?.number_of_small_boxes || 0
        const existingLarge = currentSubscription?.number_of_large_boxes || 0

        const grandTotalSmall = existingSmall + smallBoxes
        const grandTotalLarge = existingLarge + largeBoxes

        // 2. Check if the Grand Total breaks the bundle rule
        const isGrandTotalMixed = grandTotalSmall > 0 && grandTotalLarge > 0

        // Determine which Stripe Price IDs to send based on your bundle logic
        let checkoutItems = []

        if (activeBundleName && !isGrandTotalMixed) {
            if (activeBundleName === '3 Small Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_3_SMALL, quantity: 1 })
            else if (activeBundleName === '6 Small Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_6_SMALL, quantity: 1 })
            else if (activeBundleName === '12 Small Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_12_SMALL, quantity: 1 })
            else if (activeBundleName === '3 Large Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_3_LARGE, quantity: 1 })
            else if (activeBundleName === '6 Large Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_6_LARGE, quantity: 1 })
            else if (activeBundleName === '12 Large Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_12_LARGE, quantity: 1 })
        } else {
            // If it's custom, send the custom Price IDs multiplied by quantities
            if (grandTotalSmall > 0) checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_SMALL_BOX, quantity: grandTotalSmall })
            if (grandTotalLarge > 0) checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_LARGE_BOX, quantity: grandTotalLarge })
        }
        const payload = {
            userId: user.id,
            stripeSubscriptionId: currentSubscription?.stripe_subscription_id,
            newItems: checkoutItems,
            smallBoxesAdded: smallBoxes,
            largeBoxesAdded: largeBoxes,
            logistics: { transportMethod, scheduledDate, scheduledTime, street, city, state, zip }
        }

        try {
            if (currentSubscription?.stripe_subscription_id) {
                // EXISTING CUSTOMER: Send to our new Upgrade Route
                setUpgradePayload(payload) // Save the cart data
                const response = await fetch('/api/preview-upgrade', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        stripeSubscriptionId: currentSubscription.stripe_subscription_id,
                        newItems: checkoutItems
                    }),
                })

                const data = await response.json()
                if (data.success) {
                    setPreviewData({ amountDueToday: data.amountDueToday, nextMonthTotal: data.nextMonthTotal })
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
                        },
                        smallBoxes,
                        largeBoxes
                    }),
                })

                const data = await response.json()

                // Redirect the user to the Stripe Checkout page!
                if (data.url) {
                    window.location.href = data.url
                }
            }
        }
        catch (error) {
            console.error("Checkout failed", error)
        }
    }

    // Quick Select Handler
    const applyBundle = (size: 'small' | 'large', qty: number) => {
        if (size === 'small') {
            setSmallBoxes(qty)
            setLargeBoxes(0) // Forces the "exclusive to one size" rule
        } else {
            setLargeBoxes(qty)
            setSmallBoxes(0)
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
                <div style={{ flex: '1 1 600px', display: 'flex', flexDirection: 'column', gap: '30px' }}>

                    {user && currentSubscription && (
                        <div style={{ backgroundColor: 'var(--soft-blue)', border: '1px solid var(--blue-600)', borderRadius: '8px', padding: '24px' }}>
                            <h2 style={{ fontSize: '1.2rem', color: 'var(--green-900)', marginBottom: '8px', fontWeight: 900, marginTop: 0 }}>Your Current Storage Plan</h2>
                            <p style={{ color: 'var(--muted)', margin: 0 }}>
                                You currently have <strong style={{ color: 'var(--green-700)' }}>{currentSubscription.number_of_small_boxes} Small Boxes</strong> and <strong style={{ color: 'var(--green-700)' }}>{currentSubscription.number_of_large_boxes} Large Boxes</strong> in storage. Use the menu below to add more boxes to your monthly plan.
                            </p>
                        </div>
                    )}

                    <div style={{ backgroundColor: '#ffffff', padding: '40px', border: '1px solid var(--line)', borderRadius: '8px', boxShadow: 'var(--shadow)' }}>
                        <h2 style={{ fontSize: '2.5rem', color: 'var(--green-900)', marginBottom: '30px', fontWeight: 900, textAlign: 'center', marginTop: 0 }}>Build Your Order</h2>

                        {/* Quick Select Bundle Buttons */}
                        <div style={{ marginBottom: '40px' }}>
                            <label style={{ display: 'block', fontSize: '1.2rem', fontWeight: 900, color: 'var(--green-900)', marginBottom: '16px' }}>Quick Select Bundles</label>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
                                {/* Small Bundles */}
                                <button
                                    type="button"
                                    onClick={() => applyBundle('small', 3)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '3 Small Box Bundle' ? '2px solid var(--green-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '3 Small Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Basic%20Bins.jpeg" alt="3 Small" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>3 Small</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('small', 6)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '6 Small Box Bundle' ? '2px solid var(--green-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '6 Small Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Most%20Popular.jpeg" alt="6 Small" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>6 Small</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('small', 12)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '12 Small Box Bundle' ? '2px solid var(--green-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '12 Small Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Best%20Value.jpeg" alt="12 Small" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>12 Small</span>
                                </button>

                                {/* Large Bundles */}
                                <button
                                    type="button"
                                    onClick={() => applyBundle('large', 3)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '3 Large Box Bundle' ? '2px solid var(--green-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '3 Large Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Basic%20Bins%20Large.jpeg" alt="3 Large" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>3 Large</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('large', 6)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '6 Large Box Bundle' ? '2px solid var(--green-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '6 Large Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Most%20Popular%20Large.jpeg" alt="6 Large" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>6 Large</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('large', 12)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '12 Large Box Bundle' ? '2px solid var(--green-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '12 Large Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Best%20Value%20Large.jpeg" alt="12 Large" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>12 Large</span>
                                </button>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '40px' }}>
                            {/* Small Box Row */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', backgroundColor: '#ffffff' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                                    <img
                                        src="/assets/Images/24 x 20 x 12 box.png"
                                        alt="Small Box"
                                        style={{ width: '80px', height: '80px', objectFit: 'contain' }}
                                    />
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <h3 style={{ fontSize: '1.4rem', color: 'var(--ink)', margin: 0, fontWeight: 900 }}>Small Box</h3>
                                        <span style={{ color: 'var(--muted)', fontSize: '1rem' }}>24" x 20" x 12"</span>
                                        <span style={{ color: 'var(--green-700)', fontWeight: 800, fontSize: '1.1rem' }}>${PRICE_SMALL_BOX} / month</span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                                    <button type="button" onClick={() => setSmallBoxes(Math.max(0, smallBoxes - 1))} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--green-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>-</button>
                                    <span style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--ink)' }}>{smallBoxes}</span>
                                    <button type="button" onClick={() => setSmallBoxes(smallBoxes + 1)} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--green-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>+</button>
                                </div>
                            </div>

                            {/* Large Box Row */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', backgroundColor: '#ffffff' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                                    <img
                                        src="/assets/Images/36 x 24 x 16 box.png"
                                        alt="Large Box"
                                        style={{ width: '80px', height: '80px', objectFit: 'contain' }}
                                    />
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <h3 style={{ fontSize: '1.4rem', color: 'var(--ink)', margin: 0, fontWeight: 900 }}>Large Box</h3>
                                        <span style={{ color: 'var(--muted)', fontSize: '1rem' }}>36" x 24" x 16"</span>
                                        <span style={{ color: 'var(--green-700)', fontWeight: 800, fontSize: '1.1rem' }}>${PRICE_LARGE_BOX} / month</span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                                    <button type="button" onClick={() => setLargeBoxes(Math.max(0, largeBoxes - 1))} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--green-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>-</button>
                                    <span style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--ink)' }}>{largeBoxes}</span>
                                    <button type="button" onClick={() => setLargeBoxes(largeBoxes + 1)} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--green-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>+</button>
                                </div>
                            </div>
                        </div>

                        <form id="checkout-form" onSubmit={handleCheckout} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '1.1rem', fontWeight: 900, color: 'var(--green-900)', marginBottom: '12px' }}>How are do you want to receive your boxes?</label>
                                <div style={{ display: 'flex', gap: '16px' }}>
                                    <button
                                        type="button"
                                        onClick={() => setTransportMethod('Fort Lox')}
                                        className={transportMethod === 'Fort Lox' ? 'button button-primary' : 'button button-secondary'}
                                        style={{ flex: 1, padding: '16px', fontSize: '1.1rem' }}
                                    >
                                        Fort Lox
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setTransportMethod('Customer')}
                                        className={transportMethod === 'Customer' ? 'button button-primary' : 'button button-secondary'}
                                        style={{ flex: 1, padding: '16px', fontSize: '1.1rem' }}
                                    >
                                        Pick Up
                                    </button>
                                </div>
                            </div>

                            {transportMethod === 'Fort Lox' && (
                                <div style={{ backgroundColor: 'var(--soft)', padding: '24px', borderRadius: '8px', border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    <h4 style={{ margin: 0, fontWeight: 900, color: 'var(--green-900)', fontSize: '1.1rem' }}>Delivery Address</h4>
                                    <input type="text" required placeholder="Street Address" value={street} onChange={(e) => setStreet(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                    <div style={{ display: 'flex', gap: '16px' }}>
                                        <input type="text" required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} style={{ flex: 2, padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                        <div style={{ display: 'flex', gap: '16px', flex: 3 }}>
                                            <input type="text" required placeholder="State" value={state} onChange={(e) => setState(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                            <input type="text" required placeholder="Zip" value={zip} onChange={(e) => setZip(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1rem', outline: 'none', boxSizing: 'border-box' }} />
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '16px' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '1rem', fontWeight: 900, color: 'var(--green-900)', marginBottom: '8px' }}>{transportMethod === 'Fort Lox' ? 'Delivery Date' : 'Pick Up Date'}</label>
                                    <input type="date" min={new Date().toISOString().split('T')[0]} required value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1.1rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '1rem', fontWeight: 900, color: 'var(--green-900)', marginBottom: '8px' }}>Time</label>
                                    <input type="time" required min={scheduledDate === new Date().toISOString().split('T')[0] ? new Date().toTimeString().slice(0, 5) : undefined} value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} style={{ width: '100%', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '1.1rem', outline: 'none', boxSizing: 'border-box' }} />
                                </div>
                            </div>
                        </form>
                    </div>
                </div>

                {/* Right Column: Order Summary */}
                <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ backgroundColor: '#ffffff', padding: '32px', border: '1px solid var(--line)', borderRadius: '8px', boxShadow: 'var(--shadow)', position: 'sticky', top: '120px' }}>
                        <h3 style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--green-900)', margin: '0 0 24px', paddingBottom: '20px', borderBottom: '1px solid var(--line)', marginTop: 0 }}>Order Summary</h3>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '32px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '1.1rem' }}>
                                <span>Small Boxes ({smallBoxes})</span>
                                <span>${smallBoxes * PRICE_SMALL_BOX}.00</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '1.1rem' }}>
                                <span>Large Boxes ({largeBoxes})</span>
                                <span>${largeBoxes * PRICE_LARGE_BOX}.00</span>
                            </div>
                        </div>

                        {/* Dynamic Bundle Notification Banner */}
                        {activeBundleName && (
                            <div style={{
                                backgroundColor: 'var(--soft-blue)',
                                color: 'var(--green-700)',
                                fontWeight: 800,
                                padding: '12px',
                                borderRadius: '6px',
                                marginBottom: '24px',
                                fontSize: '0.95rem',
                                textAlign: 'center',
                                border: '1px solid var(--green-500)'
                            }}>
                                🎉 {activeBundleName} Applied!
                            </div>
                        )}

                        {/* Pricing Totals */}
                        <div style={{ display: 'flex', flexDirection: 'column', marginBottom: '32px', paddingTop: '24px', borderTop: '1px solid var(--line)' }}>

                            {/* Show Strike-through Original Price if Bundle is Active */}
                            {activeBundleName && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', color: 'var(--muted)' }}>
                                    <span style={{ fontSize: '1rem', fontWeight: 800 }}>Regular Price</span>
                                    <span style={{ fontSize: '1rem', fontWeight: 800, textDecoration: 'line-through' }}>${subtotal}.00</span>
                                </div>
                            )}

                            {/* Final Total */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--ink)' }}>Monthly Total</span>
                                <span style={{ fontSize: '2.2rem', fontWeight: 900, color: 'var(--green-700)' }}>${currentTotal}.00</span>
                            </div>
                        </div>

                        <button
                            type="submit"
                            form="checkout-form"
                            disabled={smallBoxes === 0 && largeBoxes === 0}
                            className={smallBoxes === 0 && largeBoxes === 0 ? 'button button-secondary button-large' : 'button button-primary button-large'}
                            style={{ width: '100%', opacity: smallBoxes === 0 && largeBoxes === 0 ? 0.6 : 1, cursor: smallBoxes === 0 && largeBoxes === 0 ? 'not-allowed' : 'pointer', fontSize: '1.1rem' }}
                        >
                            {'Continue to Checkout'}
                        </button>
                    </div>
                </div>
            </div>
            {previewData && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 1000, backdropFilter: 'blur(4px)' }}>
                    <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '450px', width: '100%', padding: '32px', boxShadow: 'var(--shadow)', border: '1px solid var(--line)' }}>
                        <h2 style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--green-900)', margin: '0 0 16px 0' }}>Confirm Plan Update</h2>
                        <p style={{ color: 'var(--muted)', fontSize: '1rem', lineHeight: '1.5', margin: '0 0 24px 0' }}>
                            Because you are updating your plan halfway through the month, Stripe has calculated the exact prorated difference.
                        </p>

                        <div style={{ backgroundColor: 'var(--soft)', padding: '20px', borderRadius: '8px', border: '1px solid var(--line)', marginBottom: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '1.1rem' }}>
                                <span style={{ fontWeight: 800, color: 'var(--ink)' }}>Due Today:</span>
                                <span style={{ fontWeight: 900, color: 'var(--green-700)', fontSize: '1.2rem' }}>${previewData.amountDueToday}</span>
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