'use client'
import ReturnScheduler, { type ReturnSchedule } from '@/components/lugg/ReturnScheduler'
import { luggFetch, usd } from '@/components/lugg/luggApi'
import { getBoxImageSrc } from '@/utils/boxImages'

import { getSubscriptionBoxCounts, monthlyBoxTotal } from '@/utils/boxSizes'

import { useState, useEffect } from 'react'
import { getEasternClock } from '@/utils/time'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter, useSearchParams } from 'next/navigation'
import Navbar from '@/components/Navbar'
import Image from 'next/image'

type AccountProfile = { name?: string, phone_number?: string, address?: string, city?: string, state?: string, zip?: string }
type AccountPlan = Parameters<typeof getSubscriptionBoxCounts>[0] & { status: string, delivery_add_on: boolean }
type AccountBox = { box_id: string, status: string, size: string, customer_name?: string }

export default function AccountPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const [user, setUser] = useState<{ id: string, email?: string } | null>(null)
    const [profile, setProfile] = useState<AccountProfile | null>(null)
    const [subscription, setSubscription] = useState<AccountPlan | null>(null)
    const [boxes, setBoxes] = useState<AccountBox[]>([])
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

    const [schedule, setSchedule] = useState<ReturnSchedule | null>(null)
    const [confirmation, setConfirmation] = useState('')
    const [pickupNames, setPickupNames] = useState<string[]>([])

    // Date Boundary States
    const [minDate, setMinDate] = useState('')
    const [maxDate, setMaxDate] = useState('')

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    useEffect(() => {
        const sessionId = searchParams.get('return_session')
        if (!sessionId) return
        let stopped = false
        let timer: ReturnType<typeof setTimeout>
        async function check(attempt: number) {
            setConfirmation('Confirming your return with Lugg…')
            try {
                const result = await luggFetch<{ success?: boolean, processing?: boolean, error?: string }>('/api/process-return/lugg', {
                    method: 'POST', body: JSON.stringify({ sessionId }),
                })
                if (stopped) return
                if (result.success) return router.replace('/dashboard')
                if (result.processing && attempt < 15) {
                    timer = setTimeout(() => check(attempt + 1), 2000)
                    return
                }
                setConfirmation(result.error || 'Your return is still processing. Check the dashboard before trying again.')
            } catch {
                if (!stopped) setConfirmation('Unable to confirm your return. Refresh this page or contact Fort Lox before submitting again.')
            }
        }
        timer = setTimeout(() => check(0), 0)
        return () => { stopped = true; clearTimeout(timer) }
    }, [router, searchParams])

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
                if (profileData.pickup_names) {
                    setPickupNames(profileData.pickup_names)
                }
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

            setLoading(false)
        }
        fetchAccountData()
    }, [router, supabase])

    // --- PROFILE UPDATE LOGIC ---
    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!user) return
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
        } catch (error) {
            alert(error instanceof Error ? error.message : 'Unable to update your profile.')
        } finally {
            setIsSavingProfile(false)
        }
    }

    const handleAddPickupName = async () => {
        const input = document.getElementById('newPickupName') as HTMLInputElement;
        const val = input?.value.trim();
        if (val && !pickupNames.includes(val)) {
            const newNames = [...pickupNames, val];
            setPickupNames(newNames);
            if (input) input.value = '';
            if (user) {
                await supabase.from('profiles').update({ pickup_names: newNames }).eq('user_id', user.id);
            }
        }
    };

    const handleRemovePickupName = async (indexToRemove: number) => {
        const newNames = pickupNames.filter((_, i) => i !== indexToRemove);
        setPickupNames(newNames);
        if (user) {
            await supabase.from('profiles').update({ pickup_names: newNames }).eq('user_id', user.id);
        }
    };

    // --- WIZARD LOGIC ---
    const handleBoxSelection = (boxId: string) => {
        setSelectedBoxes(prev =>
            prev.includes(boxId) ? prev.filter(id => id !== boxId) : [...prev, boxId]
        )
    }

    const chosen = boxes.filter(b => selectedBoxes.includes(b.box_id))
    const returning = chosen.filter(b => b.status !== 'Empty_Inventory')
    const totalFee = (schedule?.receive?.fee ?? 0) + (schedule?.intake.fee ?? 0)

    const goToNextStep = () => {
        if (!chosen.length) return alert('Please select at least one box to return.')
        setSchedule(null)
        setWizardStep(returning.length ? 2 : 3)
    }

    const submitCancellation = async () => {
        if (!user || isSavingProfile || (returning.length && !schedule)) return
        setIsSavingProfile(true)
        try {
            const lugg = schedule?.receive?.quoteToken || schedule?.intake.quoteToken
            const body = lugg ? { ids: selectedBoxes, ...schedule } : {
                userId: user.id, selectedBoxes: selectedBoxes.map(box_id => ({ box_id })),
                logistics: {
                    retrievalTransportMethod: 'Customer', intakeTransportMethod: 'Customer',
                    retrievalDate: schedule?.receive?.date, retrievalTime: schedule?.receive?.time,
                    retrievalPickupName: schedule?.pickupName, signatureRequired: true,
                    intakeDate: schedule?.intake.date, intakeTime: schedule?.intake.time,
                },
            }
            const result = await luggFetch<{ url?: string, success?: boolean, error?: string }>(
                lugg ? '/api/process-return/lugg' : '/api/process-return',
                { method: 'POST', body: JSON.stringify(body) },
            )
            if (result.url) {
                window.location.assign(result.url)
                return
            }
            if (!result.success) throw new Error(result.error || 'Check your dashboard before submitting again.')
            setWizardStep(4)
        } catch (error) {
            alert(error instanceof Error ? error.message : 'Could not process your return.')
        } finally {
            setIsSavingProfile(false)
        }
    }

    const getSubscriptionTotal = () => {
        if (!subscription) return 0;
        return monthlyBoxTotal(getSubscriptionBoxCounts(subscription)) + (subscription.delivery_add_on ? 25 : 0);
    }

    if (loading) return <div className="min-h-screen bg-[#f5f7f2]" />

    return (
        <>
            <Navbar />
            <div className="min-h-screen bg-[#f5f7f2] pt-32 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
                <div className="max-w-3xl mx-auto space-y-8">

                    <h1 className="!text-3xl font-bold text-[#1d3557]">Account Settings</h1>

                    {/* --- PROFILE SECTION --- */}
                    <div className="bg-white rounded-xl border border-[#d9dfda] shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-[#d9dfda] flex justify-between items-center bg-[#f5f7f2]">
                            <h2 className="!text-lg font-bold text-[#111111]">Personal Details</h2>
                            <button onClick={() => setIsEditingProfile(!isEditingProfile)} className="text-[#2563eb] font-bold text-sm hover:underline">
                                {isEditingProfile ? 'Cancel' : 'Edit Info'}
                            </button>
                        </div>

                        <div className="p-6">
                            {isEditingProfile ? (
                                <form onSubmit={handleUpdateProfile} className="space-y-4">
                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2 text-sm">Full Name</label>
                                        <input type="text" required value={editName} onChange={e => setEditName(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2 text-sm">Phone Number</label>
                                        <input type="tel" required value={editPhone} onChange={e => setEditPhone(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                    </div>

                                    <p className="text-xs text-[#5f665f] italic">Note: Please contact us to change your email address.</p>

                                    <button type="submit" disabled={isSavingProfile} className="py-3 px-6 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition">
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

                    {/* --- AUTHORIZED PICKUPS SECTION --- */}
                    <div className="bg-white rounded-xl border border-[#d9dfda] shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-[#d9dfda] bg-[#f5f7f2]">
                            <h2 className="!text-lg font-bold text-[#111111]">Authorized Pickup People</h2>
                            <p className="text-sm text-[#5f665f] mt-1">These individuals are allowed to pick up boxes on your behalf.</p>
                        </div>
                        <div className="p-6">
                            <div className="flex gap-2 flex-wrap mb-4">
                                {pickupNames.map((name, index) => (
                                    <div key={index} className="flex items-center gap-1 bg-[#f5f7f2] border border-[#d9dfda] px-3 py-1.5 rounded-full text-sm font-medium">
                                        <span>{name}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemovePickupName(index)}
                                            className="text-red-500 hover:text-red-700 font-bold ml-1 text-lg leading-none"
                                            title="Remove"
                                        >&times;</button>
                                    </div>
                                ))}
                                {pickupNames.length === 0 && (
                                    <p className="text-[#5f665f] text-sm italic py-2">No authorized pickups added yet.</p>
                                )}
                            </div>
                            <div className="flex gap-2 max-w-sm">
                                <input
                                    type="text"
                                    id="newPickupName"
                                    placeholder="Add a name"
                                    className="flex-1 p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none text-sm"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddPickupName();
                                        }
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={handleAddPickupName}
                                    className="px-6 py-2 bg-[#1d3557] rounded font-bold text-white hover:bg-[#eab308] hover:text-[#111111] transition text-sm"
                                >
                                    Add
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* --- BILLING SECTION --- */}
                    <div className="bg-white rounded-xl border border-[#d9dfda] shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-[#d9dfda] bg-[#f5f7f2]">
                            <h2 className="!text-lg font-bold text-[#111111]">Plan & Inventory</h2>
                        </div>
                        <div className="p-6 space-y-6">

                            <div className="space-y-4">
                                <div className="flex justify-between items-center border-b border-[#f5f7f2] pb-4">
                                    <div>
                                        <p className="text-[#5f665f] font-medium text-sm">Current Status</p>
                                        <p className="text-xl font-black text-[#111111] mt-1">
                                            {subscription?.status}
                                        </p>
                                    </div>
                                    <span className="bg-[#eff6ff] text-[#2563eb] px-4 py-2 rounded-full font-bold text-sm border border-[#2563eb]">
                                        {boxes.length} Boxes
                                    </span>
                                </div>

                                {/* Delivery temporarily paused. Uncomment to restore.
                                <div className="flex justify-between items-center border-b border-[#f5f7f2] pb-4">
                                    <span className="text-[#5f665f] font-medium text-sm">Delivery & Pick Ups</span>
                                    <span className={`font-bold ${subscription?.delivery_add_on ? 'text-[#2563eb]' : 'text-[#111111]'}`}>
                                        {subscription?.delivery_add_on ? 'Free (Add-on Included)' : 'Pay-per-use'}
                                    </span>
                                </div>
                                */}

                                <div className="flex justify-between items-center">
                                    <span className="text-[#5f665f] font-medium text-sm">Monthly Total</span>
                                    <span className="text-xl font-black text-[#2563eb]">
                                        ${getSubscriptionTotal()} <span className="text-sm font-medium">/ mo</span>
                                    </span>
                                </div>
                            </div>

                            {subscription?.status === "Active" && (

                                <div className="border-t border-[#d9dfda] pt-6">
                                    <button
                                        onClick={() => {
                                            setWizardStep(1)
                                            setSelectedBoxes([])
                                            setSchedule(null)
                                            setIsWizardOpen(true)
                                        }}
                                        className="w-full py-4 rounded-md font-bold text-[#eab308] bg-white border border-[#d9dfda] hover:bg-red-50 hover:border-red-200 transition"
                                    >
                                        Remove Boxes or Cancel Plan
                                    </button>
                                </div>)}
                        </div>
                    </div>

                </div>

                {confirmation && <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
                    <div className="max-w-md space-y-4 rounded-xl bg-white p-6 text-center">
                        <p role="status">{confirmation}</p>
                        <button className="font-bold text-[#1d3557]" onClick={() => router.replace('/dashboard')}>Go to dashboard</button>
                    </div>
                </div>}
                {isWizardOpen && (
                    <div className="fixed inset-0 bg-black/60 flex flex-col p-4 z-50 backdrop-blur-sm overflow-y-auto">
                        <div className="relative mx-auto my-auto w-full max-w-2xl rounded-xl bg-white p-5 shadow-2xl sm:p-8">

                            <button disabled={isSavingProfile} aria-label="Close return wizard" onClick={() => setIsWizardOpen(false)} className="absolute top-6 right-6 text-[#5f665f] hover:text-black font-bold text-2xl leading-none">&times;</button>

                            <div className="mb-6 border-b border-[#d9dfda] pb-4">
                                <div>
                                    <h2 className="text-2xl font-black text-[#1d3557]">Return Logistics</h2>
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
                                            className="text-sm font-bold text-[#2563eb] hover:underline whitespace-nowrap mt-1"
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
                                                    className={`cursor-pointer p-3 border rounded text-center transition ${isSelected ? 'border-[#eab308] bg-red-50 shadow-inner' : 'border-[#d9dfda] hover:border-[#eab308]'}`}
                                                >
                                                    <Image width={96} height={64}
                                                        src={getBoxImageSrc(box.size)}
                                                        alt={`${box.size || 'Small'} Box`}
                                                        className="h-16 w-auto mx-auto mb-3 object-contain group-hover:scale-110 transition-transform"
                                                    />
                                                    <span className="font-bold text-sm block line-clamp-1">{box.customer_name || `${box.size} Box`}</span>
                                                    <span className="text-[10px] text-[#5f665f] block mt-1 uppercase">{box.status.replace('_', ' ')}</span>
                                                </div>
                                            )
                                        })}
                                    </div>
                                    <div className="flex justify-between items-center pt-4 mt-4 border-t border-[#d9dfda]">
                                        <span className="text-sm font-bold text-[#eab308]">{selectedBoxes.length === boxes.length ? 'Full Cancellation Selected' : ''}</span>
                                        <button onClick={goToNextStep} className="py-3 px-8 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md">
                                            Next Step &rarr;
                                        </button>
                                    </div>
                                </div>
                            )}

                            {(wizardStep === 2 || wizardStep === 3) && returning.length > 0 && (
                                <div hidden={wizardStep !== 2}>
                                    <ReturnScheduler boxes={returning} profile={profile} names={pickupNames} min={minDate} max={maxDate}
                                        onBack={() => setWizardStep(1)}
                                        onReview={value => { setSchedule(value); setWizardStep(3) }} />
                                </div>
                            )}

                            {/* STEP 3: Review */}
                            {wizardStep === 3 && (
                                <div className="space-y-6 text-center">
                                    <div className="text-5xl mb-4">⚠️</div>
                                    <h3 className="text-2xl font-black text-[#111111]">Final Confirmation</h3>
                                    <p className="text-[#5f665f] leading-relaxed max-w-md mx-auto">
                                        You are initiating the return process for <strong>{selectedBoxes.length} {selectedBoxes.length === 1 ? 'box' : 'boxes'}</strong>.

                                        {!returning.length && selectedBoxes.length === boxes.length ? (
                                            <span> By confirming, your entire monthly subscription will be cancelled immediately and you will not be refunded for your purchase.</span>
                                        ) : selectedBoxes.length === boxes.length ? (
                                            <span> By confirming, your entire monthly subscription will be <strong>cancelled</strong> at the end of the current billing cycle once the empty boxes are returned.</span>
                                        ) : (
                                            <span> By confirming, your monthly subscription will be <strong>downgraded</strong>. Starting next billing cycle, you will only be charged for your remaining <strong>{boxes.length - selectedBoxes.length} active box(es)</strong>.</span>
                                        )}
                                    </p>

                                    {schedule && <div className="space-y-3 rounded-lg bg-[#f5f7f2] p-4 text-left text-sm text-[#1d3557]">
                                        {[schedule.receive, schedule.intake].map((leg, i) => leg && (
                                            <div key={i} className="flex justify-between gap-3">
                                                <span>{leg.label}</span>
                                                <strong>{leg.fee ? usd(leg.fee) : leg.quoteToken ? 'Included' : 'Free'}</strong>
                                            </div>
                                        ))}
                                        <div className="flex justify-between border-t border-[#d9dfda] pt-3 font-bold">
                                            <span>One-time trip fees</span><span>{usd(totalFee)}</span>
                                        </div>
                                        <p className="text-xs">All times are Eastern. {totalFee > 0 && 'Stripe will authorize the total and collect payment after Lugg accepts the booking.'}</p>
                                    </div>}

                                    <div className="flex gap-4 pt-6 border-t border-[#d9dfda]">
                                        <button disabled={isSavingProfile} onClick={() => setWizardStep(returning.length ? 2 : 1)} className="flex-1 py-4 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition">
                                            Go Back
                                        </button>
                                        <button onClick={submitCancellation} disabled={isSavingProfile} className="flex-1 py-4 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
                                            {isSavingProfile ? 'Processing...' : totalFee ? 'Pay ' + usd(totalFee) + ' & Confirm' : 'Confirm Return'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* STEP 4: Success Confirmation */}
                            {wizardStep === 4 && (
                                <div className="space-y-6 text-center">
                                    <div className="text-5xl mb-4">✅</div>
                                    <h3 className="text-2xl font-black text-[#1d3557]">{returning.length ? 'Return submitted' : 'Plan updated'}</h3>
                                    <p className="text-[#5f665f] leading-relaxed max-w-md mx-auto">
                                        {returning.length ? 'Check your dashboard for appointment details and trip updates.' : 'The selected boxes have been removed from your plan.'}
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
            </div>
        </>
    )
}
