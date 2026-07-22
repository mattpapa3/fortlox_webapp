'use client'

import { useState, useEffect } from 'react'
import { isTimeSlotPast } from '@/utils/time'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter, useSearchParams } from 'next/navigation'
import Navbar from '@/components/Navbar'

export default function AccountPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const [user, setUser] = useState<any>(null)
    const [profile, setProfile] = useState<any>(null)
    const [subscription, setSubscription] = useState<any>(null)
    const [boxes, setBoxes] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    // Profile Edit States
    const [isEditingProfile, setIsEditingProfile] = useState(false)
    const [editName, setEditName] = useState('')
    const [editPhone, setEditPhone] = useState('')
    const [isSavingProfile, setIsSavingProfile] = useState(false)

    // Return Wizard States
    const [isWizardOpen, setIsWizardOpen] = useState(false)
    const [wizardStep, setWizardStep] = useState(1)
    const [selectedBoxes, setSelectedBoxes] = useState<string[]>([])

    // Logistics States
    const [needsRetrieval, setNeedsRetrieval] = useState(false)
    const [needsOrder, setNeedsOrder] = useState<any[]>([])
    const [retrievalDate, setRetrievalDate] = useState('')
    const [retrievalTime, setRetrievalTime] = useState('')
    const [intakeDate, setIntakeDate] = useState('')
    const [intakeTime, setIntakeTime] = useState('')
    const [transportMethod, setTransportMethod] = useState<'Customer' | 'Fort Lox'>('Fort Lox')
    const [street, setStreet] = useState('')
    const [city, setCity] = useState('')
    const [state, setState] = useState('')
    const [zip, setZip] = useState('')
    const [signatureRequired, setSignatureRequired] = useState<boolean | null>(null)

    // Date Boundary States
    const [minDate, setMinDate] = useState('')
    const [maxDate, setMaxDate] = useState('')

    const [bookedSlots, setBookedSlots] = useState<{ date: string, time: string, order_id: string }[]>([])

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    useEffect(() => {
        if (searchParams.get('cancellation_success') === 'true') {
            // Restore UI state for the success step 
            // Note: Since we use local state for boxes, we'll just set step to 4. 
            // The user will see a generic success message.
            setWizardStep(4)
        }
    }, [searchParams])

    useEffect(() => {
        const fetchAccountData = async () => {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) return router.push('/')
            setUser(session.user)

            // Fetch Profile
            const { data: profileData } = await supabase
                .from('profiles')
                .select('*')
                .eq('user_id', session.user.id)
                .single()

            if (profileData) {
                setProfile(profileData)
                setEditName(profileData.name || '')
                setEditPhone(profileData.phone_number || '')
            }

            // Fetch Subscription
            const { data: subData } = await supabase
                .from('subscriptions')
                .select('*')
                .eq('user_id', session.user.id)
                .single()
            if (subData) setSubscription(subData)

            // Fetch Boxes
            const { data: boxesData } = await supabase
                .from('boxes')
                .select('*')
                .eq('user_id', session.user.id)
            if (boxesData) setBoxes(boxesData)

            // Set minimum date to today (YYYY-MM-DD)
            const today = new Date().toISOString().split('T')[0]
            setMinDate(today)

            // Fetch the max allowed date from Stripe
            try {
                const dateRes = await fetch('/api/get-billing-cycle', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userId: session.user.id })
                })
                const dateData = await dateRes.json()
                if (dateData.maxDate) {
                    setMaxDate(dateData.maxDate)
                }
            } catch (err) {
                console.error("Failed to fetch billing cycle", err)
            }

            // Fetch upcoming booked slots to disable them in the calendar
            const { data: upcomingOrders } = await supabase
                .from('orders')
                .select('scheduled_date, scheduled_time, order_id')
                .gte('scheduled_date', today)
                .in('status', ['Waiting for Approval', 'Scheduled', 'Ready', 'In Transit'])

            if (upcomingOrders) {
                setBookedSlots(upcomingOrders.map((d: any) => ({ date: d.scheduled_date, time: d.scheduled_time, order_id: d.order_id })))
            }

            setLoading(false)
        }
        fetchAccountData()
    }, [router, supabase])

    // --- PROFILE UPDATE LOGIC ---
    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsSavingProfile(true)
        try {
            // Check if phone number is taken by someone else
            const { data: existingPhone } = await supabase
                .from('profiles')
                .select('user_id')
                .eq('phone_number', editPhone)
                .neq('user_id', user.id)
                .single()

            if (existingPhone) throw new Error("This phone number is already registered.")

            const { error } = await supabase
                .from('profiles')
                .update({ name: editName, phone_number: editPhone })
                .eq('user_id', user.id)

            if (error) throw error

            setProfile({ ...profile, name: editName, phone_number: editPhone })
            setIsEditingProfile(false)
            alert("Profile updated successfully!")
        } catch (error: any) {
            alert(error.message)
        } finally {
            setIsSavingProfile(false)
        }
    }

    // --- WIZARD LOGIC ---
    const handleBoxSelection = (boxId: string) => {
        setSelectedBoxes(prev =>
            prev.includes(boxId) ? prev.filter(id => id !== boxId) : [...prev, boxId]
        )
    }

    const goToNextStep = () => {
        if (wizardStep === 1) {
            if (selectedBoxes.length === 0) return alert("Please select at least one box to return.")

            // LOGISTICS CHECK: Are any of these boxes currently in the warehouse?
            let selectedBoxObjects = boxes.filter(b => selectedBoxes.includes(b.box_id))

            // Filter out 'Empty Inventory' boxes since they are already stored and empty
            const validBoxObjects = selectedBoxObjects.filter(b => b.status !== 'Empty_Inventory')

            if (validBoxObjects.length === 0) {
                setWizardStep(3)
            }
            else {
                const requiresDelivery = validBoxObjects.some(b => b.status === 'In Storage')

                setNeedsRetrieval(requiresDelivery)
                setNeedsOrder(validBoxObjects)
                setWizardStep(2)
            }
        } else if (wizardStep === 2) {
            if (needsRetrieval && (!retrievalDate || !retrievalTime)) return alert("Please provide a date and time for us to deliver your boxes.")
            if (!intakeDate || !intakeTime) return alert("Please provide a date and time for you to return the empty boxes.")
            if (transportMethod === 'Fort Lox' && (!street || !city || !state || !zip)) return alert("Please fill out the complete delivery address.")
            if (transportMethod === 'Fort Lox' && signatureRequired === null) return alert("Please select whether a signature is required upon delivery/pickup.")

            setWizardStep(3)
        }
    }

    const submitCancellation = async () => {
        setIsSavingProfile(true) // Reusing this loading state to disable the button

        try {
            const logisticsData = {
                transportMethod,
                retrievalDate: needsRetrieval ? retrievalDate : null,
                retrievalTime: needsRetrieval ? retrievalTime : null,
                intakeDate: needsOrder.length > 0 ? intakeDate : null,
                intakeTime: needsOrder.length > 0 ? intakeTime : null,
                street,
                city,
                state,
                zip,
                signatureRequired
            }
            const selectedBoxObjects = boxes.filter(b => selectedBoxes.includes(b.box_id))

            // If they need retrieval but don't have the delivery add-on, charge the $25 one-off fee
            if (needsRetrieval && !subscription?.delivery_add_on) {
                const checkoutResponse = await fetch('/api/checkout-delivery-fee', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: user.id,
                        selectedBoxes: selectedBoxObjects,
                        logistics: logisticsData
                    })
                })

                const checkoutData = await checkoutResponse.json()
                if (!checkoutResponse.ok) throw new Error(checkoutData.error || "Failed to initiate checkout")
                
                window.location.href = checkoutData.url
                return; // Stop execution here, user is redirecting
            }

            // Otherwise, proceed directly to process-return
            const response = await fetch('/api/process-return', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: user.id,
                    selectedBoxes: selectedBoxObjects,
                    logistics: logisticsData
                })
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || "Failed to process cancellation.")
            }

            setWizardStep(4)

        } catch (error: any) {
            alert(error.message)
        } finally {
            setIsSavingProfile(false)
        }
    }

    const getMinIntakeDate = () => {
        if (retrievalDate) {
            // Add 1 day to retrieval date to prevent same-day scheduling
            const date = new Date(retrievalDate + 'T00:00:00');
            date.setDate(date.getDate() + 1);
            return date.toISOString().split('T')[0];
        }
        return minDate;
    }

    if (loading) return <div className="min-h-screen bg-[#f5f7f2]" />

    return (
        <>
            <Navbar />
            <div className="min-h-screen bg-[#f5f7f2] pt-32 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
                <div className="max-w-3xl mx-auto space-y-8">

                    <h1 className="!text-3xl font-bold text-[#063f2b]">Account Settings</h1>

                    {/* --- PROFILE SECTION --- */}
                    <div className="bg-white rounded-xl border border-[#d9dfda] shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-[#d9dfda] flex justify-between items-center bg-[#f5f7f2]">
                            <h2 className="!text-lg font-bold text-[#111111]">Personal Details</h2>
                            <button onClick={() => setIsEditingProfile(!isEditingProfile)} className="text-[#087a4c] font-bold text-sm hover:underline">
                                {isEditingProfile ? 'Cancel' : 'Edit Info'}
                            </button>
                        </div>

                        <div className="p-6">
                            {isEditingProfile ? (
                                <form onSubmit={handleUpdateProfile} className="space-y-4">
                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2 text-sm">Full Name</label>
                                        <input type="text" required value={editName} onChange={e => setEditName(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#087a4c] focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2 text-sm">Phone Number</label>
                                        <input type="tel" required value={editPhone} onChange={e => setEditPhone(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#087a4c] focus:outline-none" />
                                    </div>

                                    <p className="text-xs text-[#5f665f] italic">Note: Please contact us to change your email address.</p>

                                    <button type="submit" disabled={isSavingProfile} className="py-3 px-6 rounded font-black text-white bg-[#087a4c] hover:bg-[#063f2b] transition">
                                        {isSavingProfile ? 'Saving...' : 'Save Changes'}
                                    </button>
                                </form>
                            ) : (
                                <div className="space-y-4">
                                    <div className="flex justify-between border-b border-[#f5f7f2] pb-3">
                                        <span className="text-[#5f665f] font-medium">Name</span>
                                        <span className="font-bold text-[#111111]">{profile?.name}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-[#f5f7f2] pb-3">
                                        <span className="text-[#5f665f] font-medium">Email</span>
                                        <span className="font-bold text-[#111111]">{user?.email}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-[#5f665f] font-medium">Phone</span>
                                        <span className="font-bold text-[#111111]">{profile?.phone_number || 'Not provided'}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* --- BILLING SECTION --- */}
                    <div className="bg-white rounded-xl border border-[#d9dfda] shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-[#d9dfda] bg-[#f5f7f2]">
                            <h2 className="!text-lg font-bold text-[#111111]">Plan & Inventory</h2>
                        </div>
                        <div className="p-6 space-y-6">

                            <div className="flex justify-between items-center">
                                <div>
                                    <p className="text-[#5f665f] font-medium text-sm">Current Status</p>
                                    <p className="text-xl font-black text-[#111111] mt-1">
                                        {subscription?.status === 'Active' ? 'Active Subscription' : subscription?.status}
                                    </p>
                                </div>
                                <span className="bg-[#e6f4ea] text-[#087a4c] px-4 py-2 rounded-full font-bold text-sm border border-[#087a4c]">
                                    {boxes.length} Active Boxes
                                </span>
                            </div>

                            {subscription?.status === "Active" && (

                                <div className="border-t border-[#d9dfda] pt-6">
                                    <button
                                        onClick={() => {
                                            setWizardStep(1)
                                            setSelectedBoxes([])
                                            setIsWizardOpen(true)
                                        }}
                                        className="w-full py-4 rounded-md font-bold text-[#c91e2d] bg-white border border-[#d9dfda] hover:bg-red-50 hover:border-red-200 transition"
                                    >
                                        Remove Boxes or Cancel Plan
                                    </button>
                                </div>)}
                        </div>
                    </div>

                </div>

                {/* --- MULTI-STEP RETURN WIZARD MODAL --- */}
                {isWizardOpen && (
                    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                        <div className="bg-white rounded-[8px] max-w-2xl w-full p-8 shadow-2xl my-8 relative">

                            <button onClick={() => setIsWizardOpen(false)} className="absolute top-6 right-6 text-[#5f665f] hover:text-black font-bold text-2xl leading-none">&times;</button>

                            <div className="mb-6 border-b border-[#d9dfda] pb-4">
                                <div>
                                    <h2 className="text-2xl font-black text-[#063f2b]">Return Logistics</h2>
                                    {wizardStep <= 3 && <p className="text-sm text-[#5f665f] font-medium mt-1">Step {wizardStep} of 3</p>}
                                </div>
                            </div>

                            {/* STEP 1: Select Boxes */}
                            {wizardStep === 1 && (
                                <div className="space-y-4">
                                    <div className="flex justify-between items-start gap-4">
                                        <p className="font-bold text-[#111111]">Which boxes would you like to return and remove from your <br /> billing cycle? You will not be refunded for this month.</p>
                                        <button
                                            onClick={() => {
                                                if (selectedBoxes.length === boxes.length) {
                                                    setSelectedBoxes([])
                                                } else {
                                                    setSelectedBoxes(boxes.map(b => b.box_id))
                                                }
                                            }}
                                            className="text-sm font-bold text-[#087a4c] hover:underline whitespace-nowrap mt-1"
                                        >
                                            {selectedBoxes.length === boxes.length ? 'Deselect All' : 'Select All'}
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-60 overflow-y-auto p-1">
                                        {boxes.map(box => {
                                            const isSelected = selectedBoxes.includes(box.box_id)
                                            return (
                                                <div
                                                    key={box.box_id}
                                                    onClick={() => handleBoxSelection(box.box_id)}
                                                    className={`cursor-pointer p-3 border rounded text-center transition ${isSelected ? 'border-[#c91e2d] bg-red-50 shadow-inner' : 'border-[#d9dfda] hover:border-[#c91e2d]'}`}
                                                >
                                                    <img
                                                        src={(box.size || '').toLowerCase().includes('large') ? "/assets/Images/36 x 24 x 16 box.png" : "/assets/Images/24 x 20 x 12 box.png"}
                                                        alt={`${box.size || 'Small'} Box`}
                                                        className="h-16 w-auto mx-auto mb-3 object-contain group-hover:scale-110 transition-transform"
                                                    />
                                                    <span className="font-bold text-sm block line-clamp-1">{box.name || `${box.size} Box`}</span>
                                                    <span className="text-[10px] text-[#5f665f] block mt-1 uppercase">{box.status.replace('_', ' ')}</span>
                                                </div>
                                            )
                                        })}
                                    </div>
                                    <div className="flex justify-between items-center pt-4 mt-4 border-t border-[#d9dfda]">
                                        <span className="text-sm font-bold text-[#c91e2d]">{selectedBoxes.length === boxes.length ? 'Full Cancellation Selected' : ''}</span>
                                        <button onClick={goToNextStep} className="py-3 px-8 rounded font-black text-white bg-[#087a4c] hover:bg-[#063f2b] transition shadow-md">
                                            Next Step &rarr;
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* STEP 2: Logistics Schedule */}
                            {wizardStep === 2 && (
                                <div className="space-y-6">

                                    {/* Transport Method Toggle */}
                                    {/* <div>
                                        <label className="block text-[#111111] font-bold mb-3">How are we exchanging these items?</label>
                                        <div className="flex gap-4">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input type="radio" name="transport" checked={transportMethod === 'Fort Lox'} onChange={() => setTransportMethod('Fort Lox')} /> Fort Lox Pick Up
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input type="radio" name="transport" checked={transportMethod === 'Customer'} onChange={() => setTransportMethod('Customer')} /> Self Drop
                                            </label>
                                        </div>
                                    </div> */}

                                    {/* Only show Retrieval requirement if they selected a box that is currently in storage */}
                                    {needsRetrieval && (
                                        <div className="bg-[#f5f7f2] p-4 rounded-lg border border-[#d9dfda] space-y-3">
                                            <h3 className="font-bold text-[#063f2b] flex items-center gap-2"><span>🚚</span> Phase 1: Receive Your Boxes</h3>
                                            <p className="text-xs text-[#5f665f] leading-relaxed">Some selected boxes are currently in our warehouse. When do you want us to bring them to you so you can unpack them?</p>
                                            <div className="flex gap-4">
                                                <input
                                                    type="date"
                                                    required
                                                    min={minDate}
                                                    // Retrieval cannot happen after the Intake date OR the Max date
                                                    max={intakeDate || maxDate}
                                                    value={retrievalDate}
                                                    onChange={e => { setRetrievalDate(e.target.value); setRetrievalTime(''); }}
                                                    className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#087a4c]"
                                                />
                                                <select required disabled={!retrievalDate} value={retrievalTime} onChange={e => setRetrievalTime(e.target.value)} className={`w-full p-3 border border-[#d9dfda] rounded focus:border-[#087a4c] ${retrievalDate ? 'bg-white' : 'bg-[#f5f7f2] cursor-not-allowed text-[#9ca3af]'}`}>
                                                    <option value="" disabled>Select Time Window</option>
                                                    <option value="08:00" disabled={bookedSlots.some(s => s.date === retrievalDate && s.time?.startsWith('08:00')) || isTimeSlotPast(retrievalDate, '08:00')}>Morning (8-11 AM) {bookedSlots.some(s => s.date === retrievalDate && s.time?.startsWith('08:00')) ? '(Booked)' : ''}</option>
                                                    <option value="11:00" disabled={bookedSlots.some(s => s.date === retrievalDate && s.time?.startsWith('11:00')) || isTimeSlotPast(retrievalDate, '11:00')}>Afternoon (11 AM-2 PM) {bookedSlots.some(s => s.date === retrievalDate && s.time?.startsWith('11:00')) ? '(Booked)' : ''}</option>
                                                    <option value="14:00" disabled={bookedSlots.some(s => s.date === retrievalDate && s.time?.startsWith('14:00')) || isTimeSlotPast(retrievalDate, '14:00')}>Evening (2-5 PM) {bookedSlots.some(s => s.date === retrievalDate && s.time?.startsWith('14:00')) ? '(Booked)' : ''}</option>
                                                </select>
                                            </div>
                                            {retrievalDate && bookedSlots.filter(s => s.date === retrievalDate).length >= 3 && (
                                                <div className="text-[#c91e2d] text-sm font-bold mt-1">All time slots are booked for this date.</div>
                                            )}
                                        </div>
                                    )}

                                    {/* Intake Requirement (Always required to give empty boxes back) */}
                                    <div className="bg-[#f5f7f2] p-4 rounded-lg border border-[#d9dfda] space-y-3">
                                        <h3 className="font-bold text-[#c91e2d] flex items-center gap-2"><span>📦</span> Phase {needsRetrieval ? '2' : '1'}: Return Empty Boxes</h3>
                                        <p className="text-xs text-[#5f665f] leading-relaxed">When will these boxes be completely empty and ready to be returned to Fort Lox?</p>
                                        <div className="flex gap-4">
                                            <input
                                                type="date"
                                                required
                                                // Intake cannot happen before the Retrieval date + 1 day OR today
                                                min={getMinIntakeDate()}
                                                max={maxDate}
                                                value={intakeDate}
                                                onChange={e => { setIntakeDate(e.target.value); setIntakeTime(''); }}
                                                className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#087a4c]"
                                            />
                                            <select required disabled={!intakeDate} value={intakeTime} onChange={e => setIntakeTime(e.target.value)} className={`w-full p-3 border border-[#d9dfda] rounded focus:border-[#087a4c] ${intakeDate ? 'bg-white' : 'bg-[#f5f7f2] cursor-not-allowed text-[#9ca3af]'}`}>
                                                <option value="" disabled>Select Time Window</option>
                                                <option value="08:00" disabled={bookedSlots.some(s => s.date === intakeDate && s.time?.startsWith('08:00')) || isTimeSlotPast(intakeDate, '08:00')}>Morning (8-11 AM) {bookedSlots.some(s => s.date === intakeDate && s.time?.startsWith('08:00')) ? '(Booked)' : ''}</option>
                                                <option value="11:00" disabled={bookedSlots.some(s => s.date === intakeDate && s.time?.startsWith('11:00')) || isTimeSlotPast(intakeDate, '11:00')}>Afternoon (11 AM-2 PM) {bookedSlots.some(s => s.date === intakeDate && s.time?.startsWith('11:00')) ? '(Booked)' : ''}</option>
                                                <option value="14:00" disabled={bookedSlots.some(s => s.date === intakeDate && s.time?.startsWith('14:00')) || isTimeSlotPast(intakeDate, '14:00')}>Evening (2-5 PM) {bookedSlots.some(s => s.date === intakeDate && s.time?.startsWith('14:00')) ? '(Booked)' : ''}</option>
                                            </select>
                                        </div>
                                        {intakeDate && bookedSlots.filter(s => s.date === intakeDate).length >= 3 && (
                                            <div className="text-[#c91e2d] text-sm font-bold mt-1">All time slots are booked for this date.</div>
                                        )}
                                    </div>

                                    {/* Address (If Delivery) */}
                                    {transportMethod === 'Fort Lox' && (
                                        <div className="space-y-3 pt-4 border-t border-[#d9dfda]">
                                            <h3 className="font-bold text-[#111111] text-sm">Address</h3>
                                            <input type="text" placeholder="Street Address" required value={street} onChange={e => setStreet(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#087a4c]" />
                                            <div className="flex gap-3">
                                                <input type="text" placeholder="City" required value={city} onChange={e => setCity(e.target.value)} className="w-1/2 p-3 border border-[#d9dfda] rounded focus:border-[#087a4c]" />
                                                <input type="text" placeholder="State" required value={state} onChange={e => setState(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded focus:border-[#087a4c]" />
                                                <input type="text" placeholder="ZIP" required value={zip} onChange={e => setZip(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded focus:border-[#087a4c]" />
                                            </div>
                                            <div className="flex flex-col gap-3 mt-4">
                                                <label className="font-bold text-[#111111] text-sm">
                                                    Require signature upon delivery/pickup? *
                                                </label>
                                                <div className="flex gap-4">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSignatureRequired(true)}
                                                        className={`flex-1 py-2 rounded border font-bold transition ${signatureRequired === true ? 'border-[#087a4c] bg-[#e6f4ea] text-[#087a4c]' : 'border-[#d9dfda] bg-white text-[#5f665f]'}`}
                                                    >
                                                        Yes
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSignatureRequired(false)}
                                                        className={`flex-1 py-2 rounded border font-bold transition ${signatureRequired === false ? 'border-[#087a4c] bg-[#e6f4ea] text-[#087a4c]' : 'border-[#d9dfda] bg-white text-[#5f665f]'}`}
                                                    >
                                                        No
                                                    </button>
                                                </div>
                                                {signatureRequired === true && (
                                                    <div className="text-sm font-semibold text-[#111111] bg-[#f0f4f8] p-3 rounded border-l-4 border-[#087a4c]">
                                                        If we are unable to receive signature during delivery & pick up there will be a $25 penalty fee and your items will not be delivered or picked up.
                                                    </div>
                                                )}
                                                {signatureRequired === false && (
                                                    <div className="text-sm font-semibold text-[#111111] bg-[#f0f4f8] p-3 rounded border-l-4 border-[#087a4c]">
                                                        When dropped off you will be responsible for all items.
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex justify-between items-center pt-4">
                                        <button onClick={() => setWizardStep(1)} className="text-[#5f665f] font-bold hover:text-[#111111]">&larr; Back</button>
                                        <button onClick={goToNextStep} className="py-3 px-8 rounded font-black text-white bg-[#087a4c] hover:bg-[#063f2b] transition shadow-md">
                                            Review & Confirm &rarr;
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* STEP 3: Review */}
                            {wizardStep === 3 && (
                                <div className="space-y-6 text-center">
                                    <div className="text-5xl mb-4">⚠️</div>
                                    <h3 className="text-2xl font-black text-[#111111]">Final Confirmation</h3>
                                    <p className="text-[#5f665f] leading-relaxed max-w-md mx-auto">
                                        You are initiating the return process for <strong>{selectedBoxes.length} {selectedBoxes.length === 1 ? 'box' : 'boxes'}</strong>.

                                        {boxes.filter(b => selectedBoxes.includes(b.box_id) && b.status !== 'Empty_Inventory').length === 0 ? (
                                            <span> By confirming, your entire monthly subscription will be cancelled immediately and you will not be refunded for your purchase.</span>
                                        ) : selectedBoxes.length === boxes.length ? (
                                            <span> By confirming, your entire monthly subscription will be <strong>cancelled</strong> at the end of the current billing cycle once the empty boxes are returned.</span>
                                        ) : (
                                            <span> By confirming, your monthly subscription will be <strong>downgraded</strong>. Starting next billing cycle, you will only be charged for your remaining <strong>{boxes.length - selectedBoxes.length} active box(es)</strong>.</span>
                                        )}
                                    </p>

                                    <div className="flex gap-4 pt-6 border-t border-[#d9dfda]">
                                        <button onClick={() => setWizardStep(boxes.filter(b => selectedBoxes.includes(b.box_id) && b.status !== 'Empty_Inventory').length === 0 ? 1 : 2)} className="flex-1 py-4 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition">
                                            Go Back
                                        </button>
                                        <button onClick={submitCancellation} disabled={isSavingProfile} className="flex-1 py-4 rounded font-black text-white bg-[#c91e2d] hover:bg-[#991b1b] transition shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
                                            {isSavingProfile ? 'Processing...' : 'Confirm Return'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* STEP 4: Success Confirmation */}
                            {wizardStep === 4 && (
                                <div className="space-y-6 text-center">
                                    <div className="text-5xl mb-4">✅</div>
                                    <h3 className="text-2xl font-black text-[#063f2b]">{boxes.filter(b => selectedBoxes.includes(b.box_id) && b.status !== 'Empty_Inventory').length === 0 ? 'Plan Cancelled.' : 'Return Scheduled!'}</h3>
                                    <p className="text-[#5f665f] leading-relaxed max-w-md mx-auto">
                                        {boxes.filter(b => selectedBoxes.includes(b.box_id) && b.status !== 'Empty_Inventory').length === 0 ? "Your entire monthly subscription has been cancelled." :
                                            "Your return logistics have been successfully scheduled and your subscription is set to be updated."}
                                    </p>

                                    <div className="pt-6 border-t border-[#d9dfda]">
                                        <button onClick={() => window.location.href = '/dashboard'} className="w-full py-4 rounded font-black text-white bg-[#087a4c] hover:bg-[#063f2b] transition shadow-md">
                                            Return to Dashboard
                                        </button>
                                    </div>
                                </div>
                            )}

                        </div>
                    </div>
                )}
            </div>
        </>
    )
}