'use client'
import { PICKUP_TIME_SLOTS, getAppointmentWindowNotice, formatPickupTime as formatTime } from '@/utils/pickupTimes'
import { getEasternClock, isTimeSlotPast } from '@/utils/time'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'

export default function SubscriptionGuard({ children }: { children: React.ReactNode }) {
    const router = useRouter()
    const [isLocked, setIsLocked] = useState(false)
    const [isLoading, setIsLoading] = useState(true)
    const [isProcessing, setIsProcessing] = useState(false)
    const [userId, setUserId] = useState<string | null>(null)
    const [boxes, setBoxes] = useState<any[]>([])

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
    // Delivery temporarily paused: const [transportMethod, setTransportMethod] = useState<'Customer' | 'Fort Lox'>('Customer')
    const [transportMethod] = useState<'Customer' | 'Fort Lox'>('Customer')
    // Delivery temporarily paused: const [street, setStreet] = useState('')
    const [street] = useState('')
    // Delivery temporarily paused: const [city, setCity] = useState('')
    const [city] = useState('')
    // Delivery temporarily paused: const [state, setState] = useState('')
    const [state] = useState('')
    // Delivery temporarily paused: const [zip, setZip] = useState('')
    const [zip] = useState('')

    // Date Boundary States
    const [minDate, setMinDate] = useState('')
    const [maxDate, setMaxDate] = useState('')

    useEffect(() => {
        const checkSubscription = async () => {
            const supabase = createBrowserClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL!,
                process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
            )

            // 1. Get current user
            const { data: { session } } = await supabase.auth.getSession()

            // If they aren't logged in, let the individual pages handle the redirect to home
            if (!session) {
                setIsLoading(false)
                return
            }
            setUserId(session.user.id)

            // CHECK PENDING RETURN AFTER SUCCESSFUL PAYMENT
            const params = new URLSearchParams(window.location.search)
            if (params.get('payment_success') === 'true') {
                const sessionId = params.get('session_id')
                const pendingReturnStr = localStorage.getItem('pendingReturn')
                if (pendingReturnStr) {
                    try {
                        const pendingReturn = JSON.parse(pendingReturnStr)
                        const res = await fetch('/api/process-return', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                userId: session.user.id,
                                selectedBoxes: pendingReturn.selectedBoxes,
                                logistics: pendingReturn.logistics,
                                sessionId: sessionId // Send to backend for security verification
                            })
                        })
                        if (res.ok) {
                            localStorage.removeItem('pendingReturn')
                            alert("Your balance was successfully paid and your return logistics have been scheduled!")
                            window.location.href = '/dashboard' // Clear the URL params
                            return
                        }
                    } catch (e) {
                        console.error("Failed to process pending return", e)
                    }
                }
            }

            // 2. Fetch their subscription status
            const { data: subscription } = await supabase
                .from('subscriptions')
                .select('status')
                .eq('user_id', session.user.id)
                .single()

            // 3. Trigger the Lockout if Past Due
            if (subscription?.status === 'Past Due' || subscription?.status === 'Past_Due') {
                setIsLocked(true)

                // Fetch Boxes for the wizard
                const { data: boxesData } = await supabase
                    .from('boxes')
                    .select('*')
                    .eq('user_id', session.user.id)
                if (boxesData) setBoxes(boxesData)

                // Set minimum date to today
                const today = getEasternClock().date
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
            }

            setIsLoading(false)
        }

        checkSubscription()
    }, [])

    const handleSettleBalance = async () => {
        setIsProcessing(true)
        try {
            const response = await fetch('/api/pay-balance', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ userId })
            })
            const data = await response.json()

            if (data.url) {
                window.location.href = data.url // Redirect to Custom Stripe Checkout
            } else if (data.settled) {
                alert("Your balance is already settled. Your account will be unlocked shortly.")
                window.location.reload()
            } else {
                throw new Error(data.error || "Failed to generate checkout")
            }
        } catch (error: any) {
            alert(error.message || "Something went wrong. Please try again or contact support.")
            setIsProcessing(false)
        }
    }

    const handleForfeit = () => {
        const allBoxIds = boxes.map(b => b.box_id)
        setSelectedBoxes(allBoxIds)

        const validBoxObjects = boxes.filter(b => b.status !== 'Empty_Inventory')

        if (validBoxObjects.length === 0) {
            setWizardStep(2) // Jump straight to Review
        }
        else {
            const requiresDelivery = validBoxObjects.some(b => b.status === 'In Storage')
            setNeedsRetrieval(requiresDelivery)
            setNeedsOrder(validBoxObjects)
            setWizardStep(1) // Start at Logistics
        }

        setIsWizardOpen(true)
    }

    const goToNextStep = () => {
        if (wizardStep === 1) {
            if (needsRetrieval && (!retrievalDate || !retrievalTime)) return alert("Please provide a date and time to pick up your boxes.")
            if (!intakeDate || !intakeTime) return alert("Please provide a date and time for you to return the empty boxes.")
            if (needsRetrieval && isTimeSlotPast(retrievalDate, retrievalTime)) return alert("That pickup time has already passed. Please choose a later time.")
            if (isTimeSlotPast(intakeDate, intakeTime)) return alert("That drop-off time has already passed. Please choose a later time.")
            if (transportMethod === 'Fort Lox' && (!street || !city || !state || !zip)) return alert("Please fill out the complete delivery address.")

            setWizardStep(2)
        }
    }

    const submitCancellation = async () => {
        setIsProcessing(true)

        try {
            // 1. Check and Pay Balance First
            const balanceResponse = await fetch('/api/pay-balance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId })
            })
            
            const balanceData = await balanceResponse.json()
            
            if (balanceData.url) {
                alert("You have an outstanding balance that must be settled before cancelling. You will be redirected to payment.")
                // SAVE WIZARD STATE BEFORE REDIRECTING
                localStorage.setItem('pendingReturn', JSON.stringify({
                    selectedBoxes: boxes.filter(b => selectedBoxes.includes(b.box_id)),
                    logistics: {
                        transportMethod,
                        retrievalDate: needsRetrieval ? retrievalDate : null,
                        retrievalTime: needsRetrieval ? retrievalTime : null,
                        intakeDate: needsOrder.length > 0 ? intakeDate : null,
                        intakeTime: needsOrder.length > 0 ? intakeTime : null,
                        street,
                        city,
                        state,
                        zip
                    }
                }))
                window.location.href = balanceData.url
                return
            } else if (balanceData.error) {
                throw new Error(balanceData.error)
            }

            // 2. If settled, Process Return
            const response = await fetch('/api/process-return', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: userId,
                    selectedBoxes: boxes.filter(b => selectedBoxes.includes(b.box_id)),
                    logistics: {
                        transportMethod,
                        retrievalDate: needsRetrieval ? retrievalDate : null,
                        retrievalTime: needsRetrieval ? retrievalTime : null,
                        intakeDate: needsOrder.length > 0 ? intakeDate : null,
                        intakeTime: needsOrder.length > 0 ? intakeTime : null,
                        street,
                        city,
                        state,
                        zip
                    }
                })
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || "Failed to process cancellation.")
            }

            setWizardStep(3)

        } catch (error: any) {
            alert(error.message)
        } finally {
            setIsProcessing(false)
        }
    }

    // While checking the database, show nothing (prevents a flash of the dashboard)
    if (isLoading) return <div className="min-h-screen bg-[#f5f7f2]" />

    return (
        <>
            <div className={isLocked ? "blur-md pointer-events-none select-none h-screen overflow-hidden" : ""}>
                {children}
            </div>

            {isLocked && !isWizardOpen && (
                <div className="fixed inset-0 z-[9999] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-xl max-w-lg w-full p-8 shadow-2xl text-center border-t-8 border-[#eab308]">

                        <div className="text-5xl mb-4">⚠️</div>
                        <h2 className="text-3xl font-black text-[#111111] mb-2">Account Locked</h2>
                        <h3 className="text-xl font-bold text-[#eab308] mb-6">Payment Past Due</h3>

                        <div className="bg-[#f5f7f2] p-5 rounded-lg border border-[#d9dfda] text-left mb-8 space-y-3">
                            <p className="text-[#5f665f] font-medium text-sm leading-relaxed">
                                Your recent subscription payment has failed. Access to your inventory and logistics requests has been temporarily suspended.
                            </p>
                            <p className="text-[#111111] font-bold text-sm leading-relaxed border-t border-[#d9dfda] pt-3">
                                Late fees and a 28% interest rate apply to balances over 5 days late. Items left unpaid for 90 days will be permanently forfeited and destroyed.
                            </p>
                        </div>

                        <div className="flex flex-col gap-3">
                            <button
                                onClick={handleSettleBalance}
                                disabled={isProcessing}
                                className="w-full py-4 rounded-md font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md text-lg flex justify-center items-center gap-2"
                            >
                                {isProcessing ? 'Processing...' : 'Settle Balance & Restore Access'}
                            </button>

                            <button
                                onClick={handleForfeit}
                                disabled={isProcessing}
                                className="w-full py-4 rounded-md font-bold text-[#5f665f] bg-white border border-[#d9dfda] hover:bg-red-50 hover:text-[#eab308] hover:border-red-200 transition"
                            >
                                Cancel Account & Return Boxes
                            </button>
                        </div>

                    </div>
                </div>
            )}

            {isWizardOpen && (
                <div className="fixed inset-0 z-[9999] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-2xl w-full p-8 shadow-2xl my-8 relative">
                        
                        <button onClick={() => setIsWizardOpen(false)} className="absolute top-6 right-6 text-[#5f665f] hover:text-black font-bold text-2xl leading-none">&times;</button>

                        <div className="mb-6 border-b border-[#d9dfda] pb-4">
                            <div>
                                <h2 className="text-2xl font-black text-[#1d3557]">Return Logistics</h2>
                                {wizardStep <= 2 && <p className="text-sm text-[#5f665f] font-medium mt-1">Step {wizardStep} of 2</p>}
                            </div>
                        </div>

                        {/* STEP 1: Logistics Schedule */}
                        {wizardStep === 1 && (
                            <div className="space-y-6">

                                {/* Transport Method Toggle */}
                                <div>
                                    <label className="block text-[#111111] font-bold mb-3">Pick Up / Drop Off at Fort Lox</label>
                                    {/* Delivery temporarily paused. Uncomment to restore.
                                    <div className="flex gap-4">
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input type="radio" name="transport" checked={transportMethod === 'Customer'} onChange={() => setTransportMethod('Customer')} /> Self Drop
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input type="radio" name="transport" checked={transportMethod === 'Fort Lox'} onChange={() => setTransportMethod('Fort Lox')} /> Fort Lox Pick Up
                                        </label>
                                    </div>
                                    */}
                                    <div className="bg-[#f5f7f2] p-3 rounded border border-[#d9dfda]">
                                        <div className="font-bold text-[#1b58a6] text-sm mb-1">Fort Lox Facility</div>
                                        <div className="text-sm text-[#5f665f]">1331 South Dixie Highway, Unit 5A</div>
                                        <div className="text-sm text-[#5f665f]">Pompano Beach, FL 33060</div>
                                    </div>
                                </div>

                                {/* Only show Retrieval requirement if they selected a box that is currently in storage */}
                                {needsRetrieval && (
                                    <div className="bg-[#f5f7f2] p-4 rounded-lg border border-[#d9dfda] space-y-3">
                                        <h3 className="font-bold text-[#1d3557] flex items-center gap-2"><span>🚚</span> Phase 1: Receive Your Boxes</h3>
                                        <p className="text-xs text-[#5f665f] leading-relaxed">Some selected boxes are currently in our warehouse. Choose when to pick them up at our facility so you can unpack them.</p>
                                        <div className="flex gap-4">
                                            <input
                                                type="date"
                                                required
                                                min={minDate}
                                                // Retrieval cannot happen after the Intake date OR the Max date
                                                max={intakeDate || maxDate}
                                                value={retrievalDate}
                                                onChange={e => { setRetrievalDate(e.target.value); setRetrievalTime(''); }}
                                                className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]"
                                            />
                                            <select aria-describedby="appointment-retrievalTime-notice" required disabled={!retrievalDate} value={retrievalTime} onChange={e => setRetrievalTime(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]">
                                                <option value="" disabled>Select Time *</option>
                                                {PICKUP_TIME_SLOTS.map(time => (
                                                    <option key={time} value={time} disabled={isTimeSlotPast(retrievalDate, time)}>{formatTime(time)}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <p id="appointment-retrievalTime-notice" style={{ margin: '8px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--muted, #5f665f)' }}>{getAppointmentWindowNotice('pick up')}</p>
                                    </div>
                                )}

                                {/* Intake Requirement (Always required to give empty boxes back) */}
                                <div className="bg-[#f5f7f2] p-4 rounded-lg border border-[#d9dfda] space-y-3">
                                    <h3 className="font-bold text-[#eab308] flex items-center gap-2"><span>📦</span> Phase {needsRetrieval ? '2' : '1'}: Return Empty Boxes</h3>
                                    <p className="text-xs text-[#5f665f] leading-relaxed">When will these boxes be completely empty and ready to be returned to Fort Lox?</p>
                                    <div className="flex gap-4">
                                        <input
                                            type="date"
                                            required
                                            // Intake cannot happen before the Retrieval date OR today
                                            min={retrievalDate || minDate}
                                            max={maxDate}
                                            value={intakeDate}
                                            onChange={e => { setIntakeDate(e.target.value); setIntakeTime(''); }}
                                            className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]"
                                        />
                                        <select aria-describedby="appointment-intakeTime-notice" required disabled={!intakeDate} value={intakeTime} onChange={e => setIntakeTime(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]">
                                            <option value="" disabled>Select Time *</option>
                                            {PICKUP_TIME_SLOTS.map(time => (
                                                <option key={time} value={time} disabled={isTimeSlotPast(intakeDate, time)}>{formatTime(time)}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <p id="appointment-intakeTime-notice" style={{ margin: '8px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--muted, #5f665f)' }}>{getAppointmentWindowNotice('drop off')}</p>
                                </div>

                                {/* Address (If Delivery) */}
                                {/* Delivery temporarily paused. Uncomment to restore.
                                {transportMethod === 'Fort Lox' && (
                                    <div className="space-y-3 pt-4 border-t border-[#d9dfda]">
                                        <h3 className="font-bold text-[#111111] text-sm">Transport Address</h3>
                                        <input type="text" placeholder="Street Address" required value={street} onChange={e => setStreet(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]" />
                                        <div className="flex gap-3">
                                            <input type="text" placeholder="City" required value={city} onChange={e => setCity(e.target.value)} className="w-1/2 p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]" />
                                            <input type="text" placeholder="State" required value={state} onChange={e => setState(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]" />
                                            <input type="text" placeholder="ZIP" required value={zip} onChange={e => setZip(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded focus:border-[#2563eb]" />
                                        </div>
                                    </div>
                                )}
                                */}

                                <div className="flex justify-between items-center pt-4">
                                    <button onClick={() => setIsWizardOpen(false)} className="text-[#5f665f] font-bold hover:text-[#111111]">&larr; Back</button>
                                    <button onClick={goToNextStep} className="py-3 px-8 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md">
                                        Review & Confirm &rarr;
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* STEP 2: Review */}
                        {wizardStep === 2 && (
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
                                    <button onClick={() => boxes.filter(b => b.status !== 'Empty_Inventory').length === 0 ? setIsWizardOpen(false) : setWizardStep(1)} className="flex-1 py-4 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition">
                                        Go Back
                                    </button>
                                    <button onClick={submitCancellation} disabled={isProcessing} className="flex-1 py-4 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md">
                                        {isProcessing ? 'Processing...' : 'Confirm Return'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* STEP 3: Success Confirmation */}
                        {wizardStep === 3 && (
                            <div className="space-y-6 text-center">
                                <div className="text-5xl mb-4">✅</div>
                                <h3 className="text-2xl font-black text-[#1d3557]">{boxes.filter(b => selectedBoxes.includes(b.box_id) && b.status !== 'Empty_Inventory').length === 0 ? 'Plan Cancelled.' : 'Return Scheduled!'}</h3>
                                <p className="text-[#5f665f] leading-relaxed max-w-md mx-auto">
                                    {boxes.filter(b => selectedBoxes.includes(b.box_id) && b.status !== 'Empty_Inventory').length === 0 ? "Your entire monthly subscription has been cancelled." :
                                        "Your return logistics have been successfully scheduled and your subscription is set to be updated."}
                                </p>

                                <div className="pt-6 border-t border-[#d9dfda]">
                                    <button onClick={() => window.location.href = '/dashboard'} className="w-full py-4 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md">
                                        Return to Dashboard
                                    </button>
                                </div>
                            </div>
                        )}

                    </div>
                </div>
            )}
        </>
    )
}
