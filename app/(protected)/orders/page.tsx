'use client'

import { useState, useEffect } from 'react'
import { isTimeSlotPast } from '@/utils/time'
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

    const PRICE_SMALL_BOX = 20
    const PRICE_LARGE_BOX = 30
    const PRICE_DELIVERY_ADDON = 25

    // Bundle Pricing Mapping
    const BUNDLES = {
        small: { 3: 54, 6: 96, 12: 180 },
        large: { 3: 75, 6: 150, 12: 275 }
    }

    const isMixed = smallBoxes > 0 && largeBoxes > 0
    const hasBoxes = smallBoxes > 0 || largeBoxes > 0
    let activeBundleName = null
    let currentTotal = 0
    const subtotal = (smallBoxes * PRICE_SMALL_BOX) + (largeBoxes * PRICE_LARGE_BOX) + (deliveryAddOn ? PRICE_DELIVERY_ADDON : 0)

    if (!isMixed && smallBoxes > 0 && BUNDLES.small[smallBoxes as keyof typeof BUNDLES.small]) {
        activeBundleName = `${smallBoxes} Box Bundle`
        currentTotal = BUNDLES.small[smallBoxes as keyof typeof BUNDLES.small] + (deliveryAddOn ? PRICE_DELIVERY_ADDON : 0)
    }
    // else if (!isMixed && largeBoxes > 0 && BUNDLES.large[largeBoxes as keyof typeof BUNDLES.large]) {
    //     activeBundleName = `${largeBoxes} Large Box Bundle`
    //     currentTotal = BUNDLES.large[largeBoxes as keyof typeof BUNDLES.large] + (deliveryAddOn ? PRICE_DELIVERY_ADDON : 0)
    // } 
    else {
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

    const calculateTotal = () => {
        return (smallBoxes * PRICE_SMALL_BOX) + (largeBoxes * PRICE_LARGE_BOX) + (deliveryAddOn ? PRICE_DELIVERY_ADDON : 0)
    }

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

        // 1. Calculate the GRAND TOTAL (Existing Boxes + New Cart Boxes)
        const existingSmall = currentSubscription?.number_of_small_boxes || 0
        const existingLarge = currentSubscription?.number_of_large_boxes || 0

        const grandTotalSmall = existingSmall + smallBoxes
        const grandTotalLarge = existingLarge + largeBoxes

        if (grandTotalSmall === 0 && grandTotalLarge === 0) {
            return alert('You must select at least one box to checkout. You cannot purchase the delivery add-on by itself for a new subscription.');
        }

        // 2. Check if the Grand Total breaks the bundle rule
        const isGrandTotalMixed = grandTotalSmall > 0 && grandTotalLarge > 0

        // Determine which Stripe Price IDs to send based on your bundle logic
        let checkoutItems = []

        // Determine what the new bundle state is for the Grand Total
        let grandTotalBundleName = null;
        if (!isGrandTotalMixed && grandTotalSmall > 0 && BUNDLES.small[grandTotalSmall as keyof typeof BUNDLES.small]) {
            grandTotalBundleName = `${grandTotalSmall} Box Bundle`;
        }
        // else if (!isGrandTotalMixed && grandTotalLarge > 0 && BUNDLES.large[grandTotalLarge as keyof typeof BUNDLES.large]) {
        //     grandTotalBundleName = `${grandTotalLarge} Large Box Bundle`;
        // }

        if (grandTotalBundleName) {
            if (grandTotalBundleName === '3 Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_3_SMALL, quantity: 1 })
            else if (grandTotalBundleName === '6 Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_6_SMALL, quantity: 1 })
            else if (grandTotalBundleName === '12 Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_12_SMALL, quantity: 1 })
            // else if (grandTotalBundleName === '3 Large Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_3_LARGE, quantity: 1 })
            // else if (grandTotalBundleName === '6 Large Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_6_LARGE, quantity: 1 })
            // else if (grandTotalBundleName === '12 Large Box Bundle') checkoutItems.push({ priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_BUNDLE_12_LARGE, quantity: 1 })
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
            logistics: { transportMethod, scheduledDate, scheduledTime, street, city, state, zip, signatureRequired: true, pickupName },
            deliveryAddOn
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
                        newItems: checkoutItems,
                        deliveryAddOn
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
                            signatureRequired: true,
                            pickupName: transportMethod === 'Customer' ? pickupName : null
                        },
                        smallBoxes,
                        largeBoxes,
                        deliveryAddOn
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
                            <h2 style={{ fontSize: '1.2rem', color: 'var(--blue-900)', marginBottom: '8px', fontWeight: 900, marginTop: 0 }}>Your Current Storage Plan</h2>
                            <p style={{ color: 'var(--muted)', margin: 0 }}>
                                You currently have <strong style={{ color: 'var(--blue-700)' }}>{currentSubscription.number_of_small_boxes} Boxes</strong>
                                {/* and <strong style={{ color: 'var(--blue-700)' }}>{currentSubscription.number_of_large_boxes} Large Boxes</strong> */} in storage. Use the menu below to add more boxes to your monthly plan.
                            </p>
                        </div>
                    )}

                    <div style={{ backgroundColor: '#ffffff', padding: '40px', border: '1px solid var(--line)', borderRadius: '8px', boxShadow: 'var(--shadow)' }}>
                        <h2 style={{ fontSize: '2.5rem', color: 'var(--blue-900)', marginBottom: '30px', fontWeight: 900, textAlign: 'center', marginTop: 0 }}>Build Your Order</h2>

                        {/* Quick Select Bundle Buttons */}
                        <div style={{ marginBottom: '40px' }}>
                            <label style={{ display: 'block', fontSize: '1.2rem', fontWeight: 900, color: 'var(--blue-900)', marginBottom: '16px' }}>Quick Select Bundles</label>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
                                {/* Small Bundles */}
                                <button
                                    type="button"
                                    onClick={() => applyBundle('small', 3)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '3 Box Bundle' ? '2px solid var(--blue-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '3 Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Basic%20Bins%20Red.png" alt="3 Boxes" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>3 Boxes</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('small', 6)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '6 Box Bundle' ? '2px solid var(--blue-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '6 Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Most%20Popular%20Red.png" alt="6 Boxes" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>6 Boxes</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('small', 12)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '12 Box Bundle' ? '2px solid var(--blue-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '12 Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Best%20Value%20Red.png" alt="12 Boxes" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>12 Boxes</span>
                                </button>

                                {/* Large Bundles */}
                                {/*
                                <button
                                    type="button"
                                    onClick={() => applyBundle('large', 3)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '3 Large Box Bundle' ? '2px solid var(--blue-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '3 Large Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Basic%20Bins%20Large.png" alt="3 Large" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>3 Large</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('large', 6)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '6 Large Box Bundle' ? '2px solid var(--blue-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '6 Large Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Most%20Popular%20Large.png" alt="6 Large" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>6 Large</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => applyBundle('large', 12)}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '16px 12px', border: activeBundleName === '12 Large Box Bundle' ? '2px solid var(--blue-700)' : '1px solid var(--line)', borderRadius: '16px', backgroundColor: activeBundleName === '12 Large Box Bundle' ? 'var(--soft-blue)' : '#ffffff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}
                                >
                                    <img src="/assets/Bin%20Options/Best%20Value%20Large.png" alt="12 Large" style={{ width: '100%', maxWidth: '80px', height: '80px', objectFit: 'contain' }} />
                                    <span style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--ink)' }}>12 Large</span>
                                </button>
                                */}
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '40px' }}>
                            {/* Box Row */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', border: '1px solid var(--line)', borderRadius: '8px', backgroundColor: '#ffffff' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                                    <img
                                        src="/assets/New_Box.png"
                                        alt="Box"
                                        style={{ width: '80px', height: '80px', objectFit: 'contain' }}
                                    />
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <h3 style={{ fontSize: '1.4rem', color: 'var(--ink)', margin: 0, fontWeight: 900 }}>Box</h3>
                                        {/* <span style={{ color: 'var(--muted)', fontSize: '1rem' }}>24" x 20" x 12"</span> */}
                                        <span style={{ color: 'var(--blue-700)', fontWeight: 800, fontSize: '1.1rem' }}>${PRICE_SMALL_BOX} / month</span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                                    <button type="button" onClick={() => setSmallBoxes(Math.max(0, smallBoxes - 1))} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--blue-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>-</button>
                                    <span style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--ink)' }}>{smallBoxes}</span>
                                    <button type="button" onClick={() => setSmallBoxes(smallBoxes + 1)} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--blue-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>+</button>
                                </div>
                            </div>

                            {/* Large Box Row */}
                            {/* 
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
                                        <span style={{ color: 'var(--blue-700)', fontWeight: 800, fontSize: '1.1rem' }}>${PRICE_LARGE_BOX} / month</span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                                    <button type="button" onClick={() => setLargeBoxes(Math.max(0, largeBoxes - 1))} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--blue-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>-</button>
                                    <span style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--ink)' }}>{largeBoxes}</span>
                                    <button type="button" onClick={() => setLargeBoxes(largeBoxes + 1)} style={{ background: 'none', border: 'none', fontSize: '2.5rem', color: 'var(--blue-900)', cursor: 'pointer', padding: '0 10px', fontWeight: 300 }}>+</button>
                                </div>
                            </div>
                            */}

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
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '1.1rem' }}>
                                <span>Boxes ({smallBoxes})</span>
                                <span>${smallBoxes * PRICE_SMALL_BOX}.00</span>
                            </div>
                            {/* <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '1.1rem' }}>
                                <span>Large Boxes ({largeBoxes})</span>
                                <span>${largeBoxes * PRICE_LARGE_BOX}.00</span>
                            </div> */}
                            {deliveryAddOn && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '1.1rem' }}>
                                    <span>Delivery Add-on</span>
                                    <span>${PRICE_DELIVERY_ADDON}.00</span>
                                </div>
                            )}
                        </div>

                        {/* Dynamic Bundle Notification Banner */}
                        {activeBundleName && (
                            <div style={{
                                backgroundColor: 'var(--soft-blue)',
                                color: 'var(--blue-700)',
                                fontWeight: 800,
                                padding: '12px',
                                borderRadius: '6px',
                                marginBottom: '24px',
                                fontSize: '0.95rem',
                                textAlign: 'center',
                                border: '1px solid var(--blue-500)'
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
                                <span style={{ fontSize: '2.2rem', fontWeight: 900, color: 'var(--blue-700)' }}>${currentTotal}.00</span>
                            </div>
                        </div>

                        <button
                            type="submit"
                            form="checkout-form"
                            disabled={(smallBoxes === 0 && largeBoxes === 0) && !deliveryAddOn}
                            className={((smallBoxes === 0 && largeBoxes === 0) && !deliveryAddOn) ? 'button button-secondary button-large' : 'button button-primary button-large'}
                            style={{ width: '100%', opacity: ((smallBoxes === 0 && largeBoxes === 0) && !deliveryAddOn) ? 0.6 : 1, cursor: ((smallBoxes === 0 && largeBoxes === 0) && !deliveryAddOn) ? 'not-allowed' : 'pointer', fontSize: '1.1rem' }}
                        >
                            {'Continue to Checkout'}
                        </button>
                    </div>
                </div>
            </div>
            {previewData && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 1000, backdropFilter: 'blur(4px)' }}>
                    <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '450px', width: '100%', padding: '32px', boxShadow: 'var(--shadow)', border: '1px solid var(--line)' }}>
                        <h2 style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--blue-900)', margin: '0 0 16px 0' }}>Confirm Plan Update</h2>
                        <p style={{ color: 'var(--muted)', fontSize: '1rem', lineHeight: '1.5', margin: '0 0 24px 0' }}>
                            Because you are updating your plan halfway through the month, Stripe has calculated the exact prorated difference.
                        </p>

                        <div style={{ backgroundColor: 'var(--soft)', padding: '20px', borderRadius: '8px', border: '1px solid var(--line)', marginBottom: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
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