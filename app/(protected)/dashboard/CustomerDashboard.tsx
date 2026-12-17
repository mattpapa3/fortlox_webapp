'use client'
import { PICKUP_TIME_SLOTS, getAppointmentWindowNotice, formatPickupTime as formatTime } from '@/utils/pickupTimes'
import { getBoxImageSrc } from '@/utils/boxImages'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { getEasternClock, isTimeSlotPast } from '@/utils/time'
import { createBrowserClient } from '@supabase/ssr'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import schedulingStyles from '@/components/MobileScheduling.module.css'
import LuggTripStatus from '@/components/lugg/LuggTripStatus'
import { abandonReturnedCheckout, luggFetch, type PublicTrip } from '@/components/lugg/luggApi'
import { CREW_ON_THE_WAY_NOTICE, type CancelPolicy } from '@/utils/lugg/cancelPolicy'

// Fort Lox delivery/pickup powered by Lugg. Off = today's self-service-only behaviour.
const DELIVERY_ENABLED = process.env.NEXT_PUBLIC_FORTLOX_DELIVERY_ENABLED === 'true'

const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
)

const getOrderDisplayTitle = (type: string, transportMethod: string) => {
    const titles: Record<string, Record<string, string>> = {
        'New Box': { 'Fort Lox': 'New Box Delivery', 'Customer': 'New Box Pick Up' },
        'Customer Retrieval': { 'Fort Lox': 'Fort Lox Delivery', 'Customer': 'Self Pick Up' },
        'Fort Lox Retrieval': { 'Fort Lox': 'Fort Lox Pick Up', 'Customer': 'Self Drop' },
        'Box Return': { 'Fort Lox': 'Box Return', 'Customer': 'Box Return' }
    };
    return titles[type]?.[transportMethod] || type;
};

export default function CustomerDashboard({ user }: { user: any }) {
    // --- CUSTOMER STATE ---
    const [boxes, setBoxes] = useState<any[]>([])
    const [activeOrders, setActiveOrders] = useState<any[]>([])
    const [completedOrders, setCompletedOrders] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [showPastOrders, setShowPastOrders] = useState(false)
    const [lockedBoxIds, setLockedBoxIds] = useState<string[]>([])
    const [lockedBoxMappings, setLockedBoxMappings] = useState<{ order_id: string, box_id: string }[]>([])

    // Rename Modal State
    const [isRenameModalOpen, setIsRenameModalOpen] = useState(false)
    const [boxToRename, setBoxToRename] = useState<any>(null)
    const [newBoxName, setNewBoxName] = useState('')
    const [isRenaming, setIsRenaming] = useState(false)

    // Modal State
    const [isRequestModalOpen, setIsRequestModalOpen] = useState(false)
    const [requestType, setRequestType] = useState<'Customer Retrieval' | 'Fort Lox Retrieval' | ''>('')
    const [selectedBoxes, setSelectedBoxes] = useState<string[]>([])

    // Logistics State
    // Delivery temporarily paused: const [transportMethod, setTransportMethod] = useState<'Customer' | 'Fort Lox'>('Fort Lox')
    const [transportMethod, setTransportMethod] = useState<'Customer' | 'Fort Lox'>('Customer')
    // Trip the customer just paid for (Stripe returns to /dashboard?lugg_trip=...). Read after mount to avoid a hydration mismatch.
    const [returnedTripId, setReturnedTripId] = useState<string | null>(null)
    const [returnedOrderId, setReturnedOrderId] = useState<string | null>(null)
    const [deliveryConfirmation, setDeliveryConfirmation] = useState('')
    useEffect(() => {
        if (!DELIVERY_ENABLED) return
        const timer = setTimeout(async () => {
            const params = new URLSearchParams(window.location.search)
            const sessionId = params.get('box_session')
            if (sessionId) {
                setDeliveryConfirmation('Confirming your box order and delivery…')
                try {
                    for (let attempt = 0; ; attempt++) {
                        const response = await fetch('/api/checkout/confirm-delivery', {
                            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId }),
                        })
                        const result = await response.json()
                        if (response.ok && result.received && !result.skipped) break
                        if (!result.processing || attempt >= 3) throw new Error()
                        await new Promise(resolve => setTimeout(resolve, 1000))
                    }
                    setDeliveryConfirmation('')
                    params.delete('box_session')
                    window.history.replaceState(null, '', '/dashboard?' + params.toString())
                } catch {
                    setDeliveryConfirmation('We could not confirm delivery yet. Refresh to check again or contact Fort Lox before placing another order.')
                    return
                }
            }
            setReturnedTripId(params.get('lugg_trip'))
            if (DELIVERY_ENABLED) abandonReturnedCheckout()
        }, 0)
        return () => clearTimeout(timer)
    }, [])
    const [scheduledDate, setScheduledDate] = useState('')
    const [scheduledTime, setScheduledTime] = useState('')
    const [street, setStreet] = useState('')
    const [city, setCity] = useState('')
    const [state, setState] = useState('')
    const [zip, setZip] = useState('')
    const [pickupNames, setPickupNames] = useState<string[]>([])
    const [pickupName, setPickupName] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [requestError, setRequestError] = useState<string | null>(null)

    // Edit Order Modal State
    const [isEditOrderModalOpen, setIsEditOrderModalOpen] = useState(false)
    const [editingOrder, setEditingOrder] = useState<any>(null)
    // Delivery temporarily paused: const [editTransport, setEditTransport] = useState<'Customer' | 'Fort Lox'>('Fort Lox')
    const [editTransport, setEditTransport] = useState<'Customer' | 'Fort Lox'>('Customer')
    const [editDate, setEditDate] = useState('')
    const [editTime, setEditTime] = useState('')
    const [editStreet, setEditStreet] = useState('')
    const [editCity, setEditCity] = useState('')
    const [editState, setEditState] = useState('')
    const [editZip, setEditZip] = useState('')
    const [editPickupName, setEditPickupName] = useState('')
    const [isUpdatingOrder, setIsUpdatingOrder] = useState(false)
    const [editSelectedBoxes, setEditSelectedBoxes] = useState<string[]>([])

    // Cancel Order Modal State
    const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
    const [isReturnCancelModalOpen, setIsReturnCancelModalOpen] = useState(false)
    const [orderToCancel, setOrderToCancel] = useState<any>(null)
    const [luggCancelPolicy, setLuggCancelPolicy] = useState<Pick<CancelPolicy, 'text' | 'canCancelOnline'> | null>(null)
    const [isCancelling, setIsCancelling] = useState(false)

    const fetchCustomerData = useCallback(async (showLoading = true) => {
        if (showLoading) setLoading(true)
        // Fetch Customer Boxes
        const { data: userBoxes } = await supabase
            .from('boxes')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })

        if (userBoxes) setBoxes(userBoxes)

        // Fetch Customer Orders
        const { data: userOrders } = await supabase
            .from('orders')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })

        if (userOrders) {
            const active = userOrders
                .filter(order => order.status !== 'Completed' && order.status !== 'Delivered' && order.status !== 'Stored' && order.status !== 'Cancelled')
                .sort((a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || ''))
            const completed = userOrders.filter(order => order.status === 'Completed' || order.status === 'Delivered' || order.status === 'Stored' || order.status === 'Cancelled')

            setActiveOrders(active)
            setCompletedOrders(completed)

            const activeOrderIds = active.map(o => o.order_id)
            setLockedBoxMappings([])
            setLockedBoxIds([])
            if (activeOrderIds.length > 0) {
                const { data: lockedBoxes } = await supabase
                    .from('order_boxes')
                    .select('box_id, order_id')
                    .in('order_id', activeOrderIds)

                if (lockedBoxes) {
                    setLockedBoxMappings(lockedBoxes)
                    setLockedBoxIds(lockedBoxes.map(lb => lb.box_id))
                }
            }
        }

        // Fetch user profile for address autofill
        const { data: profile } = await supabase
            .from('profiles')
            .select('address, city, state, zip, pickup_names')
            .eq('user_id', user.id)
            .single()

        if (profile) {
            if (profile.address) setStreet(profile.address)
            if (profile.city) setCity(profile.city)
            if (profile.state) setState(profile.state)
            if (profile.zip) setZip(profile.zip)
            if (profile.pickup_names) setPickupNames(profile.pickup_names)
        }

        setLoading(false)
    }, [user.id])

    useEffect(() => {
        if (user) {
            fetchCustomerData()
        }
    }, [user, fetchCustomerData])

    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === 'visible') void fetchCustomerData(false)
        }
        const channel = supabase.channel(`customer-dashboard-${user.id}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${user.id}` }, refresh)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'boxes', filter: `user_id=eq.${user.id}` }, refresh)
            .subscribe()
        // Polling covers disabled Realtime replication and dropped connections.
        const timer = window.setInterval(refresh, 15000)
        window.addEventListener('focus', refresh)
        document.addEventListener('visibilitychange', refresh)
        return () => {
            window.clearInterval(timer)
            window.removeEventListener('focus', refresh)
            document.removeEventListener('visibilitychange', refresh)
            void supabase.removeChannel(channel)
        }
    }, [user.id, fetchCustomerData])

    const canModifyOrder = (id: string) => activeOrders.some(order => order.order_id === id && order.status !== 'In Transit')
    const cancelTarget = isCancelModalOpen && activeOrders.find(order => order.order_id === orderToCancel?.order_id)
    const cancelNotice = cancelTarget?.fulfillment_provider !== 'lugg' ? null
        : cancelTarget.status === 'In Transit' ? CREW_ON_THE_WAY_NOTICE
        : luggCancelPolicy?.canCancelOnline ? null
        : luggCancelPolicy?.text ?? 'Checking the refund rule…'

    const getAvailableBoxes = () => {
        if (!requestType) return []
        return boxes.filter(box => {
            if (lockedBoxIds.includes(box.box_id)) return false
            if (requestType === 'Customer Retrieval' && (box.status !== 'In Storage' && box.status !== 'Empty_Inventory')) return false
            if (requestType === 'Fort Lox Retrieval' && box.status !== 'With Customer') return false
            return true
        })
    }

    const availableBoxes = getAvailableBoxes()

    const handleRequestSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        // Lugg trips are booked by the planner's own buttons, never by the legacy form submit.
        if (DELIVERY_ENABLED && transportMethod === 'Fort Lox') return
        if (selectedBoxes.length === 0) return setRequestError("Please select at least one box.")

        if (isTimeSlotPast(scheduledDate, scheduledTime)) {
            return setRequestError("You cannot select a time in the past.");
        }

        if (transportMethod === 'Fort Lox' && (!street || !city || !state || !zip)) {
            return setRequestError('Please fill out your delivery address.');
        }

        setRequestError(null)
        setIsSubmitting(true)
        try {
            const response = await fetch('/api/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: user.id,
                    requestType,
                    selectedBoxes,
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
                    }
                })
            })

            const data = await response.json()

            if (!response.ok) {
                setRequestError(data.error || 'Failed to submit request')
                fetchCustomerData()
                return
            }

            if (data.requiresCheckout && data.url) {
                window.location.href = data.url
                return
            }

            setIsRequestModalOpen(false)
            window.location.reload()
        } catch {
            setRequestError('Failed to submit request')
            fetchCustomerData()
        } finally {
            setIsSubmitting(false)
        }
    }

    const openRenameModal = (box: any) => {
        setBoxToRename(box)
        setNewBoxName(box.customer_name || `${box.size} Box`)
        setIsRenameModalOpen(true)
    }

    const handleRenameSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!boxToRename) return
        setIsRenaming(true)
        try {
            const { error } = await supabase
                .from('boxes')
                .update({ customer_name: newBoxName, updated_at: new Date().toISOString() })
                .eq('box_id', boxToRename.box_id)

            if (error) throw error

            setBoxes(boxes.map(b =>
                b.box_id === boxToRename.box_id ? { ...b, customer_name: newBoxName } : b
            ))

            setIsRenameModalOpen(false)
        } catch (error: any) {
            console.error("Rename failed", error)
            alert("Failed to rename box. Please try again.")
        } finally {
            setIsRenaming(false)
        }
    }

    const openEditOrderModal = (order: any) => {
        setEditingOrder(order)
        const currentBoxes = lockedBoxMappings
            .filter(mapping => mapping.order_id === order.order_id)
            .map(mapping => mapping.box_id)
        setEditSelectedBoxes(currentBoxes)
        // Delivery temporarily paused: setEditTransport(order.transport_method === 'Fort Lox' ? 'Fort Lox' : 'Customer')
        setEditTransport('Customer')
        setEditDate(order.scheduled_date || '')
        setEditTime(PICKUP_TIME_SLOTS.includes(order.scheduled_time?.slice(0, 5)) ? order.scheduled_time.slice(0, 5) : '')
        setEditStreet(order.street || '')
        setEditCity(order.city || '')
        setEditState(order.state || '')
        setEditZip(order.zip || '')
        setEditPickupName(order.pickup_name || '')
        setIsEditOrderModalOpen(true)
    }

    const handleEditOrderSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        const isNewBoxOrder = editingOrder?.type?.includes('New Box')
        if (!isNewBoxOrder && editSelectedBoxes.length === 0) {
            return alert("You must select at least one box for this request.")
        }

        if (isTimeSlotPast(editDate, editTime)) {
            return alert("You cannot select a time in the past.");
        }

        if (editTransport === 'Fort Lox' && (!editStreet || !editCity || !editState || !editZip)) {
            return alert("Please fill out your delivery address.");
        }

        setIsUpdatingOrder(true)
        try {
            const response = await fetch('/api/edit-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    orderId: editingOrder.order_id,
                    selectedBoxes: isNewBoxOrder ? null : editSelectedBoxes,
                    logistics: {
                        transportMethod: editTransport === 'Fort Lox' ? 'Fort Lox' : 'Customer',
                        scheduledDate: editDate,
                        scheduledTime: editTime,
                        street: editTransport === 'Fort Lox' ? editStreet : null,
                        city: editTransport === 'Fort Lox' ? editCity : null,
                        state: editTransport === 'Fort Lox' ? editState : null,
                        zip: editTransport === 'Fort Lox' ? editZip : null,
                        signatureRequired: true,
                        pickupName: editTransport === 'Customer' ? editPickupName : null
                    }
                })
            })

            const data = await response.json()

            if (data.requiresCheckout && data.url) {
                window.location.href = data.url
                return
            }

            if (response.ok) {
                setIsEditOrderModalOpen(false)
                window.location.reload()
            } else {
                throw new Error(data.error || "Failed to update.")
            }
        } catch (error: any) {
            alert(`Update failed: ${error.message}`)
            void fetchCustomerData(false)
        } finally {
            setIsUpdatingOrder(false)
        }
    }

    const handleCancelOrder = (order: any) => {
        if (order.status === 'In Transit' && order.fulfillment_provider !== 'lugg') {
            alert("You cannot cancel an order that is already in transit to you.")
            return
        }
        setOrderToCancel(order)
        setLuggCancelPolicy(null)
        setIsCancelModalOpen(true)
        if (order.fulfillment_provider === 'lugg' && order.status !== 'In Transit') {
            // The real Lugg rule (window-based, with the amount) comes from the server, which refunds by the same function.
            luggFetch<{ trip: PublicTrip | null }>(`/api/lugg/trips?orderId=${encodeURIComponent(order.order_id)}`)
                .then(result => setLuggCancelPolicy(result.trip?.cancelPolicy ?? { text: 'Please contact Fort Lox to cancel this delivery.', canCancelOnline: false }))
                .catch(() => setLuggCancelPolicy({ text: 'We could not load the refund rule. Please try again or contact Fort Lox.', canCancelOnline: false }))
        }
    }

    const confirmCancelOrder = () => {
        if (orderToCancel?.type === 'Box Return') {
            setIsCancelModalOpen(false)
            setIsReturnCancelModalOpen(true)
            return
        }
        executeCancelOrder()
    }

    const executeCancelOrder = async () => {
        if (!orderToCancel) return
        setIsCancelling(true)

        try {
            const isBoxReturn = orderToCancel.type === 'Box Return'
            const apiUrl = isBoxReturn ? '/api/cancel-order' : '/api/cancel-delivery-request'

            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: orderToCancel.order_id })
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Failed to cancel order')
            }

            if (data.requiresCheckout && data.url) {
                window.location.href = data.url
                return
            }

            setActiveOrders(activeOrders.filter(o => o.order_id !== orderToCancel.order_id))
            setCompletedOrders([{ ...orderToCancel, status: 'Cancelled' }, ...completedOrders])

            setIsCancelModalOpen(false)
            setIsReturnCancelModalOpen(false)
            window.location.reload()
        } catch (error: any) {
            alert(`Failed to cancel: ${error.message}`)
            void fetchCustomerData(false)
        } finally {
            setIsCancelling(false)
        }
    }

    const getAvailableBoxesForEdit = () => {
        if (!editingOrder) return []

        return boxes.filter(box => {
            const lock = lockedBoxMappings.find(lb => lb.box_id === box.box_id)
            if (lock && lock.order_id !== editingOrder.order_id) return false

            const isRetrieval = editingOrder.type.includes('Customer Retrieval')
            const isIntake = editingOrder.type.includes('Fort Lox Retrieval')

            if (isRetrieval && (box.status !== 'In Storage' && box.status !== 'Empty_Inventory')) return false
            if (isIntake && box.status !== 'With Customer') return false

            return true
        })
    }

    if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#f5f7f2]">Loading...</div>

    return (
        <>
            <Navbar />
            <div className="min-h-screen bg-[#f5f7f2] pt-32 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
                <div className="max-w-5xl mx-auto space-y-12">

                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h1 className="!text-3xl font-black text-[#1d3557]">My Storage</h1>
                            <p className="text-[#5f665f] font-medium mt-2">Manage your boxes and schedule pickups or drop-offs.</p>
                        </div>
                        <button
                            onClick={() => {
                                setRequestType('')
                                setSelectedBoxes([])
                                setRequestError(null)
                                setIsRequestModalOpen(true)
                            }}
                            className="bg-[var(--blue-900)] hover:bg-[#eab308] hover:text-[#111111] text-white font-bold py-3 px-6 rounded-full shadow-md transition shrink-0"
                        >
                            + New Request
                        </button>
                    </div>

                    {/* Section 1: My Boxes */}
                    <section>
                        <h2 className="!text-xl font-bold text-[#111111] mb-6">Current Boxes</h2>
                        {boxes.length === 0 ? (
                            <div className="bg-white p-8 border border-[#d9dfda] rounded-xl text-center">
                                <p className="text-[#5f665f]">You don't have any boxes in storage yet.</p>
                                <Link href="/orders" className="button button-primary mt-4">
                                    Order a box today &rarr;
                                </Link>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {boxes.map((box) => (
                                    <div
                                        key={box.box_id}
                                        className="bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-xl overflow-hidden shadow-sm hover:shadow-md transition relative group"
                                    >
                                        {/* Floating Edit Button (z-10 keeps it clickable above the link) */}
                                        <button
                                            onClick={(e) => {
                                                e.preventDefault()
                                                openRenameModal(box)
                                            }}
                                            className="absolute top-2 right-2 p-2 bg-white/90 hover:bg-[#eff6ff] text-[#5f665f] hover:text-[#2563eb] rounded-md opacity-0 group-hover:opacity-100 transition-opacity z-10 border border-transparent hover:border-[#2563eb]"
                                            title="Rename Box"
                                        >
                                            ✏️
                                        </button>

                                        {/* Main Clickable Area */}
                                        <Link
                                            href={`/box/${box.box_id}`}
                                            className="p-4 flex flex-col items-center justify-center aspect-square text-center w-full h-full"
                                        >
                                            <img
                                                src={getBoxImageSrc(box.size)}
                                                alt={box.customer_name || `${box.size} Box`}
                                                className="h-16 w-auto mb-3 object-contain group-hover:scale-110 transition-transform"
                                            />

                                            <span
                                                className="font-black text-lg text-[#1d3557] leading-tight line-clamp-1 w-full px-1"
                                                title={box.customer_name || `${box.size} Box`}
                                            >
                                                {box.customer_name || `${box.size} Box`}
                                            </span>

                                            <span className="text-xs font-bold text-[#5f665f] mt-1 bg-[#f5f7f2] px-2 py-1 rounded-full uppercase tracking-wider">
                                                {box.status === 'With Customer' ? 'With You' : box.status.replace('_', ' ')}
                                            </span>
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Section 2: Active Requests */}
                    <section>
                        <h2 className="!text-xl font-bold text-[#111111] mb-6">Active Requests</h2>
                        {deliveryConfirmation && <p role="status" className="mb-4 text-[#1d3557]">{deliveryConfirmation}</p>}
                        {DELIVERY_ENABLED && returnedTripId && !activeOrders.some(order => order.order_id === returnedOrderId && order.fulfillment_provider === 'lugg') && (
                            <div className="mb-6">
                                <LuggTripStatus tripId={returnedTripId} trackHref={id => `/dashboard/trip?trip=${encodeURIComponent(id)}`} onChange={trip => {
                                    setReturnedOrderId(trip.orderId)
                                    if (trip.status === 'booked' || trip.status === 'failed') fetchCustomerData(false)
                                }} />
                            </div>
                        )}
                        {activeOrders.length === 0 ? (
                            !deliveryConfirmation && !returnedTripId && <p className="text-[#5f665f] italic">No active deliveries or pickups at this time.</p>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {activeOrders.map((order) => (
                                    <div key={order.order_id} className="bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-xl p-5 shadow-sm hover:shadow-md transition cursor-pointer group flex flex-col h-full">
                                        <div className="flex flex-col gap-3 text-sm w-full grow">
                                            <div className="flex justify-between items-center border-b border-[#f5f7f2] pb-3 mb-1">
                                                <span className="text-[#5f665f] font-bold">Request Type:</span>
                                                <span className="font-black text-lg text-[#1d3557] flex items-center gap-2 text-right">
                                                    <span className="text-2xl group-hover:scale-110 transition-transform">🚚</span>
                                                    <span className="text-center">{getOrderDisplayTitle(order.type, order.transport_method)}</span>
                                                </span>
                                            </div>

                                            <div className="flex justify-between items-center">
                                                <span className="text-[#5f665f] font-bold">Status:</span>
                                                <span className="text-[10px] font-bold text-[#5f665f] bg-[#f5f7f2] px-2 py-1 rounded-full uppercase tracking-wider">
                                                    {order.status}
                                                </span>
                                            </div>

                                            <div className="flex justify-between items-center">
                                                <span className="text-[#5f665f] font-bold">Method of Transport:</span>
                                                <span className="font-semibold text-[#111111] text-right">
                                                    {order.transport_method === "Customer" ? "Self" : order.transport_method}
                                                </span>
                                            </div>

                                            {order.scheduled_date && (
                                                <div className="flex justify-between items-center">
                                                    {order.transport_method === "Customer" ? (
                                                        <span className="text-[#5f665f] font-bold">{order.type === 'Fort Lox Retrieval' || order.type === 'Box Return' ? 'Drop Off Date:' : 'Pick Up Date:'}</span>
                                                    ) : (
                                                        <span className="text-[#5f665f] font-bold">Delivery Date:</span>
                                                    )}
                                                    <span className="font-semibold text-[#111111] text-right">{order.scheduled_date}</span>
                                                </div>
                                            )}

                                            {order.scheduled_time && (
                                                <div className="flex justify-between items-center">
                                                    {order.transport_method === "Customer" ? (
                                                        <span className="text-[#5f665f] font-bold">{order.type === 'Fort Lox Retrieval' || order.type === 'Box Return' ? 'Drop Off Time:' : 'Pick Up Time:'}</span>) : (
                                                        <span className="text-[#5f665f] font-bold">Delivery Time:</span>)}
                                                    <span className="font-semibold text-[#111111] text-right">{formatTime(order.scheduled_time)}</span>
                                                </div>
                                            )}

                                            {DELIVERY_ENABLED && order.fulfillment_provider === 'lugg' && (
                                                <div onClick={event => event.stopPropagation()}>
                                                    <LuggTripStatus orderId={order.order_id} compact trackHref={id => `/dashboard/trip?trip=${encodeURIComponent(id)}`} />
                                                </div>
                                            )}
                                        </div>

                                        {/* Action Buttons Section */}
                                        <div className="pt-4 mt-4 border-t border-[#f5f7f2] flex gap-2">
                                            <button
                                                onClick={(e) => { e.stopPropagation(); openEditOrderModal(order); }}
                                                className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#2563eb] hover:border-[#2563eb] transition text-sm shadow-sm"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleCancelOrder(order); }}
                                                className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#eab308] hover:bg-[#eab308] hover:text-white transition text-sm shadow-sm"
                                            >
                                                Cancel
                                            </button>

                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Section 3: Past Requests (Dropdown) */}
                    {completedOrders.length > 0 && (
                        <section className="border-t border-[#d9dfda] pt-8">
                            <button
                                onClick={() => setShowPastOrders(!showPastOrders)}
                                className="flex items-center gap-2 text-[#5f665f] font-bold hover:text-[#111111] transition"
                            >
                                {showPastOrders ? '▼ Hide Past Requests' : '▶ View Past Requests'}
                            </button>

                            {showPastOrders && (
                                <div className="mt-6 space-y-3">
                                    {completedOrders.map((order) => (
                                        <div key={order.order_id} className="bg-[#f5f7f2] border border-[#d9dfda] rounded-lg p-4 opacity-75 flex justify-between items-center">
                                            <div>
                                                <p className="font-bold text-[#1d3557]">{order.type}</p>
                                                <p className="text-xs text-[#5f665f]">{order.transport_method} • {order.scheduled_date}</p>
                                            </div>
                                            <span className="text-sm font-bold text-[#5f665f]">{order.status}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                </div>
            </div>

            {isRequestModalOpen && (
                <div className={`fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto ${schedulingStyles.requestOverlay}`}>
                    <div className={`bg-white rounded-[8px] max-w-2xl w-full p-8 shadow-2xl my-8 ${schedulingStyles.requestDialog}`} role="dialog" aria-modal="true" aria-labelledby="new-request-title">
                        <div className={`flex justify-between items-center mb-6 ${schedulingStyles.requestHeader}`}>
                            <h2 id="new-request-title" className="text-2xl font-black text-[#1d3557]">New Request</h2>
                            <button type="button" aria-label="Close new request" onClick={() => { setIsRequestModalOpen(false); setRequestError(null) }} className={`text-[#5f665f] hover:text-black font-bold text-xl ${schedulingStyles.closeButton}`}>&times;</button>
                        </div>

                        <form onSubmit={handleRequestSubmit} className="space-y-6">
                            {requestError && (
                                <div
                                    role="alert"
                                    className="p-3 rounded border border-[#fecaca] bg-[#fef2f2] text-[#991b1b] text-sm font-bold text-center"
                                >
                                    {requestError}
                                </div>
                            )}

                            {/* Step 1: Request Type */}
                            <div>
                                <label className="block text-[#111111] font-bold mb-2">Type of Request</label>
                                <div className={`flex gap-4 ${schedulingStyles.requestTypes}`}>
                                    <button type="button" onClick={() => { setRequestType('Customer Retrieval'); setSelectedBoxes([]); setRequestError(null) }} className={`flex-1 py-3 rounded border font-bold ${requestType === 'Customer Retrieval' ? 'bg-[#eff6ff] border-[#2563eb] text-[#2563eb]' : 'bg-[#f5f7f2] border-[#d9dfda] text-[#5f665f]'}`}>
                                        Request Boxes
                                    </button>
                                    <button type="button" onClick={() => { setRequestType('Fort Lox Retrieval'); setSelectedBoxes([]); setRequestError(null) }} className={`flex-1 py-3 rounded border font-bold ${requestType === 'Fort Lox Retrieval' ? 'bg-[#eff6ff] border-[#2563eb] text-[#2563eb]' : 'bg-[#f5f7f2] border-[#d9dfda] text-[#5f665f]'}`}>
                                        Send to Storage
                                    </button>
                                </div>
                            </div>

                            {/* Step 2: Select Boxes */}
                            {requestType && (
                                <div>
                                    <div className="flex justify-between items-center mb-2">
                                        <label className="block text-[#111111] font-bold">Select Boxes</label>
                                        {availableBoxes.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedBoxes(selectedBoxes.length === availableBoxes.length ? [] : availableBoxes.map(b => b.box_id))}
                                                className="text-[#2563eb] text-sm font-bold hover:underline"
                                            >
                                                {selectedBoxes.length === availableBoxes.length ? 'Deselect All' : 'Select All'}
                                            </button>
                                        )}
                                    </div>
                                    {availableBoxes.length === 0 ? (
                                        <div className="p-4 bg-[#f5f7f2] border border-[#d9dfda] rounded text-center text-[#5f665f]">
                                            No eligible boxes found for this request.
                                        </div>
                                    ) : (
                                        <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-48 overflow-y-auto p-1 ${schedulingStyles.boxGrid}`}>
                                            {availableBoxes.map(box => (
                                                <div
                                                    key={box.box_id}
                                                    onClick={() => {
                                                        setSelectedBoxes(prev =>
                                                            prev.includes(box.box_id) ? prev.filter(id => id !== box.box_id) : [...prev, box.box_id]
                                                        )
                                                    }}
                                                    className={`group cursor-pointer p-3 border rounded text-center transition flex flex-col items-center justify-center ${selectedBoxes.includes(box.box_id) ? 'border-[#2563eb] bg-[#eff6ff] shadow-inner' : 'border-[#d9dfda] hover:border-[#2563eb]'}`}
                                                >
                                                    <img
                                                        src={getBoxImageSrc(box.size)}
                                                        alt={`${box.size} Box`}
                                                        className="h-16 w-auto mb-2 object-contain group-hover:scale-110 transition-transform mx-auto"
                                                    />
                                                    <span className="font-bold text-sm block">{box.customer_name}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Step 3: Logistics */}
                            {requestType && availableBoxes.length > 0 && (

                                <div className="space-y-4 pt-4 border-t border-[#d9dfda]">
                                    <label className="block text-[#111111] font-bold mb-2">{requestType === 'Fort Lox Retrieval' ? 'Drop Off Address' : 'Pick Up Address'}</label>

                                    {/* Delivery temporarily paused. Uncomment to restore.
                                    <div className="flex gap-4">
                                        <label className="flex items-center gap-2">
                                            <input type="radio" name="transport" checked={transportMethod === 'Fort Lox'} onChange={() => setTransportMethod('Fort Lox')} />
                                            {requestType === 'Fort Lox Retrieval' ? 'Fort Lox Pick Up' : 'Fort Lox Delivery'}
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input type="radio" name="transport" checked={transportMethod === 'Customer'} onChange={() => {
                                                setTransportMethod('Customer');
                                                setStreet('');
                                                setCity('');
                                                setState('');
                                                setZip('');
                                            }} />
                                            {requestType === 'Fort Lox Retrieval' ? 'Self Drop' : 'Self Pick Up'}
                                        </label>
                                    </div>
                                    */}
                                    {DELIVERY_ENABLED && (
                                        <div className="flex gap-4">
                                            <label className="flex items-center gap-2">
                                                <input type="radio" name="transport" checked={transportMethod === 'Fort Lox'} onChange={() => { setTransportMethod('Fort Lox'); setRequestError(null) }} />
                                                {requestType === 'Fort Lox Retrieval' ? 'Fort Lox Pick Up' : 'Fort Lox Delivery'}
                                            </label>
                                            <label className="flex items-center gap-2">
                                                <input type="radio" name="transport" checked={transportMethod === 'Customer'} onChange={() => { setTransportMethod('Customer'); setRequestError(null) }} />
                                                {requestType === 'Fort Lox Retrieval' ? 'Self Drop' : 'Self Pick Up'}
                                            </label>
                                        </div>
                                    )}
                                    {DELIVERY_ENABLED && transportMethod === 'Fort Lox' && (requestType === 'Fort Lox Retrieval' || requestType === 'Customer Retrieval') && (
                                        // Booked on the pickup and delivery screens: map, boxes, live times and price, payment, tracking.
                                        <Link href={`/dashboard/trip?mode=${requestType === 'Fort Lox Retrieval' ? 'pickup' : 'delivery'}`}
                                            className="flex items-center justify-between gap-3 rounded border border-[#d9dfda] bg-[#f5f7f2] p-4 hover:border-[#1b58a6]">
                                            <span>
                                                <span className="block font-bold text-[#111111]">{requestType === 'Fort Lox Retrieval' ? 'Book a Fort Lox pickup' : 'Book a Fort Lox delivery'}</span>
                                                <span className="block text-sm text-[#5f665f]">Choose your boxes and a time, see the price, and track your crew live.</span>
                                            </span>
                                            <span className="shrink-0 font-bold text-[#1b58a6]">Continue ›</span>
                                        </Link>
                                    )}
                                    {transportMethod === 'Customer' && (
                                        <div className="bg-[#f5f7f2] p-3 rounded border border-[#d9dfda]">
                                            <div className="font-bold text-[#1b58a6] text-sm mb-1">Fort Lox Facility</div>
                                            <div className="text-sm text-[#5f665f]">1331 South Dixie Highway, Unit 5A</div>
                                            <div className="text-sm text-[#5f665f]">Pompano Beach, FL 33060</div>
                                        </div>
                                    )}

                                    {transportMethod === 'Customer' && (<>
                                    <div className={`flex gap-4 ${schedulingStyles.dateTimeRow} ${schedulingStyles.requestDateTime}`}>
                                        <label htmlFor="request-appointment-date" className={schedulingStyles.mobileLabel}>{requestType === 'Fort Lox Retrieval' ? 'Drop Off Date' : 'Pick Up Date'}</label>
                                        <input id="request-appointment-date" aria-label={requestType === 'Fort Lox Retrieval' ? 'Drop Off Date' : 'Pick Up Date'} type="date" min={getEasternClock().date} required value={scheduledDate} onChange={e => { setScheduledDate(e.target.value); setScheduledTime(''); }} className="flex-1 p-3 border border-[#d9dfda] rounded" />
                                        <label htmlFor="request-appointment-time" className={schedulingStyles.mobileLabel}>Time *</label>
                                        <select id="request-appointment-time" aria-label="Appointment time" aria-describedby="appointment-scheduledTime-notice" required disabled={!scheduledDate} value={scheduledTime} onChange={e => setScheduledTime(e.target.value)} className={`flex-1 p-3 border border-[#d9dfda] rounded ${scheduledDate ? 'bg-white' : 'bg-[#f5f7f2] cursor-not-allowed text-[#9ca3af]'}`}>
                                            <option value="" disabled>Select Time *</option>
                                            {PICKUP_TIME_SLOTS.map(time => (
                                                <option key={time} value={time} disabled={isTimeSlotPast(scheduledDate, time)}>{formatTime(time)}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <p className={schedulingStyles.notice} id="appointment-scheduledTime-notice" style={{ margin: '8px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--muted, #5f665f)' }}>{getAppointmentWindowNotice(requestType === 'Fort Lox Retrieval' ? 'drop off' : 'pick up')}</p>
                                    </>)}


                                    {/* Delivery temporarily paused. Uncomment to restore.
                                    {transportMethod === 'Fort Lox' && (
                                        <div className="space-y-3">
                                            <input type="text" placeholder="Street Address" required value={street} onChange={e => setStreet(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded" />
                                            <div className="flex gap-3">
                                                <input type="text" placeholder="City" required value={city} onChange={e => setCity(e.target.value)} className="w-1/2 p-3 border border-[#d9dfda] rounded" />
                                                <input type="text" placeholder="State" required value={state} onChange={e => setState(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded" />
                                                <input type="text" placeholder="ZIP" required value={zip} onChange={e => setZip(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded" />
                                            </div>
                                            <div className="flex flex-col gap-3 mt-4">
                                                <div className="text-sm font-semibold text-[#111111] bg-[#f0f4f8] p-3 rounded border-l-4 border-[#2563eb]">
                                                    Signature will be required upon delivery, or else Fort Lox will not be able to complete the delivery.
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    */}

                                    {transportMethod === 'Customer' && requestType === 'Customer Retrieval' && (
                                        <div className="space-y-3">
                                            <h3 className="font-bold text-[#111111] text-sm mb-2">Who will be picking the boxes up?</h3>
                                            {pickupNames.length > 0 && (
                                                <div className="flex gap-2 flex-wrap">
                                                    {pickupNames.map(name => (
                                                        <button
                                                            key={name}
                                                            type="button"
                                                            onClick={() => setPickupName(name)}
                                                            className={`px-4 py-2 rounded-full border text-sm transition ${pickupName === name ? 'border-[#1d3557] bg-[#eff6ff] text-[#1d3557] font-bold' : 'border-[#d9dfda] bg-white text-[#111111] hover:border-[#2563eb]'}`}
                                                        >
                                                            {name}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                            <input type="text" placeholder="Enter name" required value={pickupName} onChange={e => setPickupName(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                            <p className="text-xs text-[#666] italic mt-1">*This person will be required to show their ID upon pick up. Please put their full name.</p>
                                        </div>
                                    )}

                                    {transportMethod === 'Customer' && (
                                    <button type="submit" disabled={isSubmitting} className={`w-full py-4 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition mt-4 ${schedulingStyles.submitButton}`}>
                                        {isSubmitting ? 'Submitting...' : 'Submit Request'}
                                    </button>
                                    )}
                                </div>
                            )}
                        </form>
                    </div>

                </div>
            )}

            {/* --- EDIT ORDER MODAL --- */}
            {isEditOrderModalOpen && editingOrder && canModifyOrder(editingOrder.order_id) && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-2xl w-full p-8 shadow-2xl my-8">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-black text-[#1d3557]">Edit Order Details</h2>
                        </div>

                        <form onSubmit={handleEditOrderSubmit} className="space-y-6">

                            <div>
                                <label className="block text-[#111111] font-bold mb-2">{editingOrder.type === 'Fort Lox Retrieval' || editingOrder.type === 'Box Return' ? 'Drop Off' : 'Pick Up'}</label>
                                {/* Delivery temporarily paused. Uncomment to restore.
                                <div className="flex gap-4">
                                    <label className="flex items-center gap-2">
                                        <input type="radio" name="editTransport" checked={editTransport === 'Fort Lox'} onChange={() => setEditTransport('Fort Lox')} /> {(editingOrder.type === 'Customer Retrieval' || editingOrder.type === 'New Box') ? 'Fort Lox Drop Off' : 'Fort Lox Pick Up'}
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <input type="radio" name="editTransport" checked={editTransport === 'Customer'} onChange={() => {
                                            setEditTransport('Customer');
                                            setEditStreet('');
                                            setEditCity('');
                                            setEditState('');
                                            setEditZip('');
                                        }} /> {(editingOrder.type === 'Customer Retrieval' || editingOrder.type === 'New Box') ? 'Self Pick Up' : 'Self Drop'}
                                    </label>
                                </div>
                                */}
                                {editTransport === 'Customer' && (
                                    <div className="mt-4 bg-[#f5f7f2] p-3 rounded border border-[#d9dfda]">
                                        <div className="font-bold text-[#1b58a6] text-sm mb-1">Fort Lox Facility</div>
                                        <div className="text-sm text-[#5f665f]">1331 South Dixie Highway, Unit 5A</div>
                                        <div className="text-sm text-[#5f665f]">Pompano Beach, FL 33060</div>
                                    </div>
                                )}
                            </div>

                            {/* Date & Time */}
                            <div className="flex gap-4">
                                <div className="flex-1">
                                    <label className="block text-[#111111] font-bold mb-2 text-sm">Date</label>
                                    <input type="date" min={getEasternClock().date} required value={editDate} onChange={e => { setEditDate(e.target.value); setEditTime(''); }} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                </div>
                                <div className="flex-1">
                                    <label className="block text-[#111111] font-bold mb-2 text-sm">Time *</label>
                                    <select aria-describedby="appointment-editTime-notice" required disabled={!editDate} value={editTime} onChange={e => setEditTime(e.target.value)} className={`w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none ${editDate ? 'bg-white' : 'bg-[#f5f7f2] cursor-not-allowed text-[#9ca3af]'}`}>
                                        <option value="" disabled>Select Time *</option>
                                        {PICKUP_TIME_SLOTS.map(time => (
                                            <option key={time} value={time} disabled={isTimeSlotPast(editDate, time)}>{formatTime(time)}</option>
                                        ))}
                                    </select>
                                    <p id="appointment-editTime-notice" style={{ margin: '8px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--muted, #5f665f)' }}>{getAppointmentWindowNotice(editingOrder?.type === 'Fort Lox Retrieval' || editingOrder?.type === 'Box Return' ? 'drop off' : 'pick up')}</p>

                                </div>
                            </div>

                            {/* Address (Only show if Delivery) */}
                            {/* Delivery temporarily paused. Uncomment to restore.
                            {editTransport === 'Fort Lox' && (
                                <div className="space-y-3 pt-4 border-t border-[#d9dfda]">
                                    <h3 className="font-bold text-[#111111] text-sm mb-2">Delivery Address</h3>
                                    <input type="text" placeholder="Street Address" required value={editStreet} onChange={e => setEditStreet(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                    <div className="flex gap-3">
                                        <input type="text" placeholder="City" required value={editCity} onChange={e => setEditCity(e.target.value)} className="w-1/2 p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                        <input type="text" placeholder="State" required value={editState} onChange={e => setEditState(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                        <input type="text" placeholder="ZIP" required value={editZip} onChange={e => setEditZip(e.target.value)} className="w-1/4 p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                    </div>
                                    <div className="flex flex-col gap-3 mt-4">
                                        <div className="text-sm font-semibold text-[#111111] bg-[#f0f4f8] p-3 rounded border-l-4 border-[#2563eb]">
                                            Signature will be required upon delivery, or else Fort Lox will not be able to complete the delivery.
                                        </div>
                                    </div>
                                </div>
                            )}
                            */}

                            {editTransport === 'Customer' && (editingOrder.type === 'Customer Retrieval' || editingOrder.type === 'New Box') && (
                                <div className="space-y-3 pt-4 border-t border-[#d9dfda]">
                                    <h3 className="font-bold text-[#111111] text-sm mb-2">Who will be picking the boxes up?</h3>
                                    {pickupNames.length > 0 && (
                                        <div className="flex gap-2 flex-wrap">
                                            {pickupNames.map(name => (
                                                <button
                                                    key={name}
                                                    type="button"
                                                    onClick={() => setEditPickupName(name)}
                                                    className={`px-4 py-2 rounded-full border text-sm transition ${editPickupName === name ? 'border-[#1d3557] bg-[#eff6ff] text-[#1d3557] font-bold' : 'border-[#d9dfda] bg-white text-[#111111] hover:border-[#2563eb]'}`}
                                                >
                                                    {name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    <input type="text" placeholder="Enter name" required value={editPickupName} onChange={e => setEditPickupName(e.target.value)} className="w-full p-3 border border-[#d9dfda] rounded focus:border-[#2563eb] focus:outline-none" />
                                    <p className="text-xs text-[#666] italic mt-1">*This person will be required to show their ID upon pick up. Please put their full name.</p>
                                </div>
                            )}

                            {/* BOX SELECTION (Hidden for New Box Orders and Box Returns) */}
                            {(!editingOrder.type.includes('New Box') && !editingOrder.type.includes('Box Return')) && (
                                <div className="pt-4 border-t border-[#d9dfda]">
                                    <label className="block text-[#111111] font-bold mb-2">Select Boxes for this Request</label>
                                    {getAvailableBoxesForEdit().length === 0 ? (
                                        <div className="p-4 bg-[#f5f7f2] border border-[#d9dfda] rounded text-center text-[#5f665f]">
                                            No eligible boxes found.
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-48 overflow-y-auto p-1">
                                            {getAvailableBoxesForEdit().map(box => {
                                                const isSelected = editSelectedBoxes.includes(box.box_id)
                                                return (
                                                    <div
                                                        key={box.box_id}
                                                        onClick={() => {
                                                            setEditSelectedBoxes(prev =>
                                                                isSelected ? prev.filter(id => id !== box.box_id) : [...prev, box.box_id]
                                                            )
                                                        }}
                                                        className={`cursor-pointer p-3 border rounded text-center transition ${isSelected ? 'border-[#2563eb] bg-[#eff6ff] shadow-inner' : 'border-[#d9dfda] hover:border-[#2563eb]'}`}
                                                    >
                                                        <span className="font-bold text-sm block line-clamp-1" title={box.customer_name || `${box.size} Box`}>
                                                            {box.customer_name || `${box.size} Box`}
                                                        </span>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => setIsEditOrderModalOpen(false)} className="flex-1 py-3 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition">
                                    Discard Changes
                                </button>
                                <button type="submit" disabled={isUpdatingOrder} className="flex-1 py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md">
                                    {isUpdatingOrder ? 'Saving...' : 'Save Updates'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* --- CANCEL ORDER CONFIRMATION MODAL --- */}
            {cancelNotice ? (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
                    onClick={event => { if (event.target === event.currentTarget) setIsCancelModalOpen(false) }}
                    onKeyDown={event => { if (event.key === 'Escape') setIsCancelModalOpen(false) }}>
                    <div role="dialog" aria-modal="true" aria-label="Cancellation information" aria-describedby="cancel-notice"
                        className="bg-white rounded-lg max-w-md w-full px-10 py-9 shadow-2xl relative text-center">
                        <button type="button" autoFocus aria-label="Close" onClick={() => setIsCancelModalOpen(false)}
                            className="absolute right-1 top-1 w-10 h-10 text-2xl text-[#5f665f] hover:text-[#111111]">×</button>
                        <p id="cancel-notice" aria-live="polite" className="text-[#1d3557] font-bold leading-relaxed"
                            data-testid="lugg-cancel-policy">{cancelNotice}</p>
                    </div>
                </div>
            ) : isCancelModalOpen && orderToCancel && canModifyOrder(orderToCancel.order_id) && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-md w-full p-8 shadow-2xl relative text-center">
                        <div className="mb-6">
                            <h3 className="text-2xl font-black text-[#111111] mb-2">Cancel Request?</h3>
                            <p className="text-[#5f665f] text-sm">
                                Are you sure you want to cancel this request? This action cannot be undone.
                                {orderToCancel?.fulfillment_provider === 'lugg' && (
                                <>
                                <br /><br />
                                <strong className="text-[#1d3557]" data-testid="lugg-cancel-policy">{luggCancelPolicy?.text ?? 'Checking the refund rule…'}</strong>
                                </>
                                )}
                                {orderToCancel?.transport_method === 'Fort Lox' && orderToCancel?.fulfillment_provider !== 'lugg' && (
                                <>
                                <br /><br />
                                {(() => {
                                    const isPast24Hours = orderToCancel && ((new Date().getTime() - new Date(orderToCancel.created_at).getTime()) / (1000 * 60 * 60) >= 24);
                                    if (isPast24Hours) {
                                        return (
                                            <>
                                                <strong className="text-[#eab308]">Cancelling this request will incur a $25 cancellation fee.</strong> We will attempt to charge your card on file automatically. If no card is on file, you will be redirected to checkout to pay the fee.
                                            </>
                                        );
                                    }
                                    return (
                                        <>
                                            <strong className="text-[#2563eb]">Because you are cancelling within 24 hours of placing the order, there is no cancellation fee.</strong>
                                        </>
                                    );
                                })()}
                                </>
                                )}
                            </p>
                        </div>

                        <div className="flex gap-4">
                            <button
                                onClick={() => setIsCancelModalOpen(false)}
                                className="flex-1 py-3 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition"
                            >
                                No, Keep Request
                            </button>
                            <button
                                onClick={confirmCancelOrder}
                                disabled={isCancelling || (orderToCancel?.fulfillment_provider === 'lugg' && !luggCancelPolicy?.canCancelOnline)}
                                className="flex-1 py-3 rounded font-black text-white bg-[#cc0000] hover:bg-[#990000] transition shadow-md"
                            >
                                {isCancelling ? 'Cancelling...' : 'Yes, Cancel'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- BOX RETURN SPECIFIC CANCEL CONFIRMATION MODAL --- */}
            {isReturnCancelModalOpen && orderToCancel && canModifyOrder(orderToCancel.order_id) && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-md w-full p-8 shadow-2xl relative text-center border-t-4 border-[#2563eb]">
                        <div className="mb-6">
                            <h3 className="text-2xl font-black text-[#111111] mb-2">Reactivate Subscription?</h3>
                            <p className="text-[#5f665f] text-base">
                                Cancelling a Box Return request will reactivate your subscription. Are you sure you want to cancel?
                            </p>
                        </div>

                        <div className="flex gap-4">
                            <button
                                onClick={() => setIsReturnCancelModalOpen(false)}
                                className="flex-1 py-3 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition"
                            >
                                Go Back
                            </button>
                            <button
                                onClick={executeCancelOrder}
                                disabled={isCancelling}
                                className="flex-1 py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md"
                            >
                                {isCancelling ? 'Processing...' : 'Yes'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- RENAME BOX MODAL --- */}
            {isRenameModalOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-2xl font-black text-[#1d3557]">Rename Box</h3>
                            <button onClick={() => setIsRenameModalOpen(false)} className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
                        </div>

                        <form onSubmit={handleRenameSubmit} className="space-y-4">
                            <div>
                                <label className="block text-[#111111] font-bold mb-2">Box Name</label>
                                <input
                                    type="text"
                                    required
                                    maxLength={30}
                                    value={newBoxName}
                                    onChange={e => setNewBoxName(e.target.value)}
                                    className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb]"
                                    placeholder="e.g., Winter Clothes"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={isRenaming}
                                className="w-full py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition mt-2 shadow-md"
                            >
                                {isRenaming ? 'Saving...' : 'Save Name'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </>
    )
}
