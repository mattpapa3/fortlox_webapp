'use client'

import { remainingSubscriptionCounts } from '@/utils/boxSizes'

import { useEffect, useState, useRef } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import SignatureCanvas from 'react-signature-canvas'
import EditBoxModal from '@/components/EditBoxModal'
import QrCodeModal from '@/components/QrCodeModal'

const getOrderDisplayTitle = (type: string, transportMethod: string) => {
    const titles: Record<string, Record<string, string>> = {
        'New Box': { 'Fort Lox': 'New Box Delivery', 'Customer': 'New Box Pick Up' },
        'Customer Retrieval': { 'Fort Lox': 'Fort Lox Delivery', 'Customer': 'Customer Pick Up' },
        'Fort Lox Retrieval': { 'Fort Lox': 'Fort Lox Pick Up', 'Customer': 'Customer Drop Off' },
        'Box Return': { 'Fort Lox': 'Box Return Fort Lox Pick Up', 'Customer': 'Box Return Customer Drop Off' }
    };
    return titles[type]?.[transportMethod] || type;
};

export default function AdminOrderDetailsPage() {
    const router = useRouter()
    const params = useParams()
    const orderId = params.id as string

    // --- State Management ---
    const [order, setOrder] = useState<any>(null)
    const [customer, setCustomer] = useState<any>(null)
    const [boxes, setBoxes] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [isUpdating, setIsUpdating] = useState(false)
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false)
    const [statusToUpdateTo, setStatusToUpdateTo] = useState<string>('')

    const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false)
    const [isSubmittingSignature, setIsSubmittingSignature] = useState(false)
    const signatureCanvasRef = useRef<any>(null)

    const [isImageModalOpen, setIsImageModalOpen] = useState(false)
    const [imageFile, setImageFile] = useState<File | null>(null)
    const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null)
    const [isSubmittingImage, setIsSubmittingImage] = useState(false)

    // Modal states for boxes
    const [isEditModalOpen, setIsEditModalOpen] = useState(false)
    const [boxToEdit, setBoxToEdit] = useState<any>(null)
    const [isQrModalOpen, setIsQrModalOpen] = useState(false)
    const [qrBox, setQrBox] = useState<any>(null)

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    // --- Data Fetching & Security Gate ---
    useEffect(() => {
        const fetchOrderDetails = async () => {
            // 1. Check Auth & Admin Role
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) return router.push('/')

            const { data: profile } = await supabase
                .from('profiles')
                .select('role')
                .eq('user_id', session.user.id)
                .single()

            if (profile?.role !== 'Admin') return router.push('/dashboard')

            // 2. Fetch the Order AND the Customer's Profile Information
            const { data: orderData, error: orderError } = await supabase
                .from('orders')
                .select(`
                    *,
                    profiles ( name, email, phone_number, user_id )
                `)
                .eq('order_id', orderId)
                .single()

            if (orderError || !orderData) {
                console.error("Order not found")
                return router.push('/dashboard')
            }

            setOrder(orderData)
            setCustomer(orderData.profiles)

            // 3. Fetch the Boxes tied to this order via the join table
            const { data: orderBoxes } = await supabase
                .from('order_boxes')
                .select('boxes (*)')
                .eq('order_id', orderId)

            if (orderBoxes) {
                // Supabase returns the joined table data nested inside the 'boxes' key
                // We map through it to create a clean array of just the box objects
                const extractedBoxes = orderBoxes.map((ob: any) => ob.boxes).filter(b => b !== null)
                setBoxes(extractedBoxes)
            }

            setLoading(false)
        }

        fetchOrderDetails()
    }, [orderId, router, supabase])

    const openEditModal = (e: React.MouseEvent, box: any) => {
        e.preventDefault()
        setBoxToEdit(box)
        setIsEditModalOpen(true)
    }

    const openQrModal = (e: React.MouseEvent, box: any) => {
        e.preventDefault()
        setQrBox(box)
        setIsQrModalOpen(true)
    }

    // --- Status Pipeline Logic ---
    const updateOrderStatus = (newStatus: string) => {
        if (newStatus === 'Completed' && order.transport_method !== 'Customer' && !order.image_url) {
            setStatusToUpdateTo(newStatus)
            setIsImageModalOpen(true)
        } else if (newStatus === 'Completed' && order.signature_required && !order.signature_url && order.transport_method !== 'Customer') {
            setStatusToUpdateTo(newStatus)
            setIsSignatureModalOpen(true)
        } else {
            setStatusToUpdateTo(newStatus)
            setIsConfirmModalOpen(true)
        }
    }

    const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            setImageFile(file)
            setImagePreviewUrl(URL.createObjectURL(file))
        }
    }

    const submitImage = async () => {
        if (!imageFile) {
            alert("Please select a photo.")
            return
        }

        setIsSubmittingImage(true)
        try {
            const fileExt = imageFile.name.split('.').pop()
            const fileName = `${orderId}_${Date.now()}.${fileExt}`

            const { data, error } = await supabase.storage
                .from('order-photos')
                .upload(fileName, imageFile, { contentType: imageFile.type })

            if (error) throw error

            const { data: { publicUrl } } = supabase.storage.from('order-photos').getPublicUrl(fileName)

            const { error: updateError } = await supabase
                .from('orders')
                .update({ image_url: publicUrl })
                .eq('order_id', orderId)

            if (updateError) throw updateError

            setOrder({ ...order, image_url: publicUrl })
            setIsImageModalOpen(false)
            setImageFile(null)
            setImagePreviewUrl(null)

            if (order.signature_required && !order.signature_url && order.transport_method !== 'Customer') {
                setIsSignatureModalOpen(true)
            } else {
                setIsConfirmModalOpen(true)
            }
        } catch (error: any) {
            alert("Failed to submit photo: " + error.message)
        } finally {
            setIsSubmittingImage(false)
        }
    }

    const completeOrderLogic = async (signatureUrl?: string) => {
        const updatePayload: any = {
            status: 'Completed',
            updated_at: new Date().toISOString()
        }
        if (signatureUrl) {
            updatePayload.signature_url = signatureUrl
        }

        const { error } = await supabase
            .from('orders')
            .update(updatePayload)
            .eq('order_id', orderId)

        if (error) throw error

        if (order.type === 'Fort Lox Retrieval') {
            await supabase
                .from('boxes')
                .update({ status: 'In Storage' })
                .in('box_id', boxes.map((b: any) => b.box_id))
        }
        else if (order.type === 'Box Return') {
            await supabase
                .from('items')
                .delete()
                .in('box_id', boxes.map((b: any) => b.box_id))

            const { error: recycleError } = await supabase
                .from('boxes')
                .update({
                    user_id: null,               // Unassign from the customer
                    customer_name: null,                  // Erase the customer's custom name
                    status: 'Empty_Inventory',
                    // Note: size, qr_code, and warehouse_storage is left untouched
                    updated_at: new Date().toISOString()
                })
                .in('box_id', boxes.map((b: any) => b.box_id))

            if (recycleError) throw recycleError

            const { data: subscription, error: fetchError } = await supabase.from('subscriptions')
                .select('number_of_small_boxes, number_of_medium_boxes, number_of_large_boxes, number_of_extra_large_boxes, delivery_add_on')
                .eq('user_id', customer.user_id)
                .single()

            if (fetchError || !subscription) throw new Error("Could not find subscription to update.")

            const remaining = remainingSubscriptionCounts(subscription, boxes)

            const { error: updateError } = await supabase.from('subscriptions')
                .update({
                    ...remaining,
                    delivery_add_on: Object.values(remaining).every(quantity => quantity === 0) ? false : subscription.delivery_add_on
                })
                .eq('user_id', customer.user_id)

            if (updateError) throw updateError

        }
        else {
            await supabase
                .from('boxes')
                .update({ status: 'With Customer', warehouse_storage: '' })
                .in('box_id', boxes.map((b: any) => b.box_id))
        }

        setOrder((prev: any) => ({
            ...prev,
            status: 'Completed',
            ...(signatureUrl ? { signature_url: signatureUrl } : {})
        }))
    }

    const submitSignature = async () => {
        if (signatureCanvasRef.current?.isEmpty()) {
            alert("Please provide a signature.")
            return
        }

        setIsSubmittingSignature(true)
        try {
            // Get data URL from canvas
            const dataURL = signatureCanvasRef.current.getTrimmedCanvas().toDataURL('image/png')

            // Convert dataURL to Blob
            const res = await fetch(dataURL)
            const blob = await res.blob()

            // Upload to Supabase Storage bucket 'signatures'
            const fileName = `${orderId}_${Date.now()}.png`
            const { data, error } = await supabase.storage
                .from('signatures')
                .upload(fileName, blob, { contentType: 'image/png' })

            if (error) throw error

            // Get public URL
            const { data: { publicUrl } } = supabase.storage.from('signatures').getPublicUrl(fileName)

            // Automatically complete the order
            await completeOrderLogic(publicUrl)

            setIsSignatureModalOpen(false)
        } catch (error: any) {
            alert("Failed to submit signature: " + error.message)
        } finally {
            setIsSubmittingSignature(false)
        }
    }

    const confirmUpdateOrderStatus = async () => {
        setIsUpdating(true)
        try {
            if (statusToUpdateTo === 'Completed') {
                await completeOrderLogic()
            } else {
                const { error } = await supabase
                    .from('orders')
                    .update({
                        status: statusToUpdateTo,
                        updated_at: new Date().toISOString()
                    })
                    .eq('order_id', orderId)

                if (error) throw error

                // Instantly update UI state
                setOrder({ ...order, status: statusToUpdateTo })
            }
            setIsConfirmModalOpen(false)
        } catch (error: any) {
            alert(`Failed to update status: ${error.message}`)
        } finally {
            setIsUpdating(false)
        }
    }

    const formatTime = (timeString: string) => {
        if (!timeString) return ''
        if (timeString.startsWith('08:00')) return 'Morning (8-11 AM)'
        if (timeString.startsWith('11:00')) return 'Afternoon (11 AM-2 PM)'
        if (timeString.startsWith('14:00')) return 'Evening (2-5 PM)'

        const [hourStr, minuteStr] = timeString.split(':')
        if (!hourStr || !minuteStr) return timeString
        let hour = parseInt(hourStr, 10)
        const ampm = hour >= 12 ? 'PM' : 'AM'
        hour = hour % 12 || 12
        return `${hour}:${minuteStr} ${ampm}`
    }

    // Dynamic rendering of action buttons based on current status
    const renderActionButtons = () => {
        if (!order) return null

        const currentStatus = order.status.replace('_', ' ')

        if (currentStatus === 'Waiting for Approval') {
            return (
                <button onClick={() => updateOrderStatus('Scheduled')} disabled={isUpdating} className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-bold py-3 px-6 rounded-md shadow-md transition">
                    Approve
                </button>
            )
        }
        if (currentStatus === 'Preparing') {
            return (
                <button onClick={() => updateOrderStatus('Ready')} disabled={isUpdating} className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-bold py-3 px-6 rounded-md shadow-md transition">
                    Move to Ready &rarr;
                </button>
            )
        }
        if (currentStatus === 'Ready' || currentStatus === 'Scheduled') {
            return (
                <div className="flex gap-3">
                    {order.transport_method === "Customer" && (
                        <button onClick={() => updateOrderStatus('Completed')} disabled={isUpdating} className="bg-[#22c55e] hover:bg-[#16a34a] text-white font-bold py-3 px-6 rounded-md shadow-md transition">
                            Mark as Completed ✓
                        </button>
                    )}
                    {order.transport_method === "Fort Lox" && (
                        <button onClick={() => updateOrderStatus('In Transit')} disabled={isUpdating} className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-bold py-3 px-6 rounded-md shadow-md transition">
                            In Transit 🚚
                        </button>
                    )}
                </div>
            )
        }
        if (currentStatus === 'In Transit') {
            return (
                <button onClick={() => updateOrderStatus('Completed')} disabled={isUpdating} className="bg-[#22c55e] hover:bg-[#16a34a] text-white font-bold py-3 px-6 rounded-md shadow-md transition">
                    Mark as Completed ✓
                </button>
            )
        }
        return null // Hide buttons if Completed or Cancelled
    }

    // --- UI Rendering ---
    if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#f5f7f2]">Loading...</div>
    if (!order) return null

    return (
        <>
            <Navbar />
            <div className="min-h-screen bg-[#f5f7f2] pt-32 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
                <div className="max-w-5xl mx-auto space-y-8">

                    {/* Header Section */}
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div>
                            <button onClick={() => router.back()} className="text-[#5f665f] hover:text-[#111111] font-bold text-sm mb-2 inline-block bg-transparent border-none p-0 cursor-pointer text-left">
                                &larr; Back
                            </button>
                            <h1 className="!text-3xl !font-black text-[#1d3557] tracking-tight flex items-center gap-3 !mb-1">
                                Order Details
                            </h1>
                            <div className="flex gap-2 mt-3">
                                <span className="text-sm font-bold text-[#5f665f] bg-[#eff6ff] px-3 py-1 rounded-full border border-[#d9dfda]">
                                    {getOrderDisplayTitle(order.type, order.transport_method)}
                                </span>
                                <span className={`text-sm font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow-sm border ${order.status === 'Completed' ? 'bg-[#f0fdf4] text-[#22c55e] border-[#bbf7d0]' :
                                    order.status === 'Cancelled' ? 'bg-[#f3f4f6] text-[#9ca3af] border-[#e5e7eb]' :
                                        order.status === 'In Transit' ? 'bg-[#fff7ed] text-[#f97316] border-[#ffedd5]' :
                                            order.status === 'Waiting for Approval' ? 'bg-[#eff6ff] text-[#1d3557] border-[#bfdbfe]' :
                                                order.status === 'Scheduled' ? 'bg-[#e8f1fd] text-[#1b58a6] border-[#c7dcfa]' :
                                                    'bg-[#1d3557] text-white border-transparent'
                                    }`}>
                                    {order.status.replace('_', ' ')}
                                </span>
                                {(order.status === 'Completed' || order.status === 'Cancelled') && order.updated_at && (
                                    <span className="text-sm font-medium text-[#5f665f] italic ml-2">
                                        {order.status} at {new Date(order.updated_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Action Buttons Container */}
                        <div>
                            {renderActionButtons()}
                        </div>
                    </div>

                    {/* Info Grid: Customer & Logistics */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                        {/* Customer Info Card */}
                        <div className="bg-white border border-[#d9dfda] rounded-xl p-6 shadow-sm">
                            <h2 className="!text-xl !font-bold text-[#111111] !mb-4 border-b border-[#d9dfda] pb-2">Customer Information</h2>
                            <div className="space-y-3">
                                <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Name:</span>
                                    <span className="font-bold text-[#111111]">{customer?.name || 'N/A'}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Email:</span>
                                    <span className="font-bold text-[#111111]">{customer?.email || 'N/A'}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Phone:</span>
                                    <span className="font-bold text-[#111111]">{customer?.phone_number || 'N/A'}</span>
                                </div>
                            </div>
                        </div>

                        {/* Logistics Info Card */}
                        <div className="bg-white border border-[#d9dfda] rounded-xl p-6 shadow-sm">
                            <h2 className="!text-xl !font-bold text-[#111111] !mb-4 border-b border-[#d9dfda] pb-2">Logistics Information</h2>
                            <div className="space-y-3">
                                <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Transport Method:</span>
                                    <span className="font-bold text-[#2563eb]">{order.transport_method}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Scheduled Date:</span>
                                    <span className="font-bold text-[#111111]">{order.scheduled_date || 'N/A'}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Scheduled Time:</span>
                                    <span className="font-bold text-[#111111]">{formatTime(order.scheduled_time || '')}</span>
                                </div>
                                {/* <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Signature Required:</span>
                                    {order.signature_required ? (
                                        <span className="font-bold text-[#eab308]">Yes</span>
                                    ) : (
                                        <span className="font-bold text-[#5f665f]">No</span>
                                    )}
                                </div> */}

                                {/* Address Block (Only shows if delivery or pickup) */}
                                {order.street && (
                                    <div className="mt-4 pt-4 border-t border-[#d9dfda] bg-[#f5f7f2] p-3 rounded-md">
                                        {(order.type === 'Customer Retrieval' || order.type === 'New Box') ?
                                            <span className="text-[#5f665f] font-bold block text-sm mb-1">Delivery Address:</span> :
                                            <span className="text-[#5f665f] font-bold block text-sm mb-1">Pick Up Address:</span>}
                                        <p className="text-[#111111] font-medium">
                                            {order.street}<br />
                                            {order.city}, {order.state} {order.zip_code}
                                        </p>
                                    </div>
                                )}
                                {order.pickup_name && (
                                    <div className="flex justify-between border-t border-[#d9dfda] pt-3 mt-3">
                                        <span className="text-[#5f665f] font-medium">Person Picking Up:</span>
                                        <span className="font-bold text-[#111111]">{order.pickup_name}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {order.image_url && (
                            <div className="bg-white border border-[#d9dfda] rounded-xl p-6 shadow-sm md:col-span-2 mt-6">
                                <h2 className="!text-xl !font-bold text-[#111111] !mb-4 border-b border-[#d9dfda] pb-2">Delivery Photo</h2>
                                <img src={order.image_url} alt="Delivery Photo" className="max-h-64 object-contain border border-[#d9dfda] rounded p-2 bg-[#f5f7f2]" />
                            </div>
                        )}

                        {order.signature_url && (
                            <div className="bg-white border border-[#d9dfda] rounded-xl p-6 shadow-sm md:col-span-2">
                                <h2 className="!text-xl !font-bold text-[#111111] !mb-4 border-b border-[#d9dfda] pb-2">Customer Signature</h2>
                                <img src={order.signature_url} alt="Customer Signature" className="max-h-48 object-contain border border-[#d9dfda] rounded p-2 bg-[#f5f7f2]" />
                            </div>
                        )}

                    </div>

                    {/* Boxes Section */}
                    <div className="pt-6">
                        <h2 className="!text-2xl !font-bold text-[#111111] !mb-6 flex items-center gap-2">
                            Included Boxes <span className="bg-[#eff6ff] text-[#2563eb] text-sm py-0.5 px-3 rounded-full">{boxes.length}</span>
                        </h2>

                        {boxes.length === 0 ? (
                            <div className="bg-white p-8 border border-[#d9dfda] rounded-xl text-center shadow-sm">
                                <p className="text-[#5f665f]">No boxes assigned to this order yet.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {boxes.map((box) => (
                                    <div
                                        key={box.box_id}
                                        className="bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-xl overflow-hidden shadow-sm hover:shadow-md transition relative group flex flex-col"
                                    >
                                        <div className="block flex-1 w-full p-4 flex flex-col items-center text-center">
                                            <img
                                                src="/assets/New_Box.png"
                                                alt={box.admin_name || box.name || `${box.size} Box`}
                                                className="h-16 w-auto mb-3 object-contain group-hover:scale-110 transition-transform"
                                            />

                                            <span
                                                className="font-black text-lg text-[#1d3557] leading-tight line-clamp-1 w-full px-1"
                                                title={box.admin_name || box.name || `${box.size} Box`}
                                            >
                                                {box.admin_name || box.name || `${box.size} Box`}
                                            </span>

                                            <span className="text-sm text-[#5f665f] mt-1">{box.size || 'Unknown Size'}</span>

                                            <span className={`text-xs font-bold mt-1 px-2 py-1 rounded-full uppercase tracking-wider ${box.status === 'In Storage' ? 'bg-[#e6eff8] text-[#1b58a6]' :
                                                box.status === 'With Customer' ? 'bg-[#eff6ff] text-[#1d3557]' :
                                                    'bg-[#f5f7f2] text-[#5f665f]'
                                                }`}>
                                                {box.status ? box.status.replace('_', ' ') : 'Unknown Status'}
                                            </span>
                                            {/* Warehouse Storage Display */}
                                            {box.warehouse_storage && (
                                                <span className="text-xs font-bold text-[#eab308] bg-red-50 px-2 py-1 rounded border border-red-100 w-full truncate mt-2" title={box.warehouse_storage}>
                                                    📍 {box.warehouse_storage}
                                                </span>
                                            )}
                                        </div>
                                        <div className="p-4 bg-[#f5f7f2] border-t border-[#d9dfda] flex gap-2 mt-auto">
                                            <button
                                                onClick={(e) => openEditModal(e, box)}
                                                className="flex-1 py-1.5 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#2563eb] hover:border-[#2563eb] transition text-xs"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={(e) => openQrModal(e, box)}
                                                className="flex-1 py-1.5 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#111111] hover:border-[#111111] transition text-xs flex items-center justify-center gap-1"
                                            >
                                                🖨️ QR
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                </div>
            </div>

            {/* --- UPDATE STATUS CONFIRMATION MODAL --- */}
            {isConfirmModalOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl relative text-center">

                        <div className="mb-6">
                            <h2 className="!text-2xl !font-black text-[#111111] !mb-2">Update Status?</h2>
                            <p className="text-[#5f665f] text-sm">
                                Are you sure you want to move this order to "{statusToUpdateTo}"?
                            </p>
                        </div>

                        <div className="flex gap-4">
                            <button
                                onClick={() => setIsConfirmModalOpen(false)}
                                className="flex-1 py-3 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={confirmUpdateOrderStatus}
                                disabled={isUpdating}
                                className="flex-1 py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md"
                            >
                                {isUpdating ? 'Updating...' : 'Yes, Update'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- IMAGE REQUIRED MODAL --- */}
            {isImageModalOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-md w-full p-8 shadow-2xl relative">
                        <div className="mb-6 text-center">
                            <h2 className="!text-3xl font-black text-[#1d3557] mb-2">Delivery Photo</h2>
                            <p className="text-[#5f665f] text-sm">Please upload a photo of the completed delivery/pickup.</p>
                        </div>

                        <div className="mb-6">
                            {imagePreviewUrl ? (
                                <div className="relative">
                                    <img src={imagePreviewUrl} alt="Preview" className="w-full max-h-64 object-contain border-2 border-dashed border-[#2563eb] rounded-lg bg-[#f5f7f2]" />
                                    <button
                                        onClick={() => {
                                            setImageFile(null)
                                            setImagePreviewUrl(null)
                                        }}
                                        className="absolute top-2 right-2 bg-white rounded-full p-1 shadow hover:bg-gray-100"
                                    >
                                        ❌
                                    </button>
                                </div>
                            ) : (
                                <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-[#d9dfda] rounded-lg cursor-pointer bg-[#f5f7f2] hover:bg-[#eff6ff] transition">
                                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                        <span className="text-4xl mb-2">📷</span>
                                        <p className="mb-2 text-sm text-[#5f665f] font-semibold">Click to upload photo</p>
                                    </div>
                                    <input type="file" accept="image/*" className="hidden" onChange={handleImageFileChange} />
                                </label>
                            )}
                        </div>

                        <div className="flex gap-4">
                            <button
                                onClick={() => {
                                    setIsImageModalOpen(false)
                                    setImageFile(null)
                                    setImagePreviewUrl(null)
                                }}
                                className="flex-1 py-3 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={submitImage}
                                disabled={isSubmittingImage || !imageFile}
                                className="flex-1 py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md disabled:opacity-50"
                            >
                                {isSubmittingImage ? 'Uploading...' : 'Submit & Continue'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* --- SIGNATURE REQUIRED MODAL --- */}
            {isSignatureModalOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-[8px] max-w-md w-full p-8 shadow-2xl relative">
                        <div className="mb-6 text-center">
                            <h2 className="!text-4xl font-black text-[#1d3557] mb-2 whitespace-nowrap text-center">Customer Signature</h2>
                        </div>

                        <div className="border-2 border-dashed border-[#d9dfda] rounded-lg bg-[#f5f7f2] mb-4 overflow-hidden">
                            <SignatureCanvas
                                ref={signatureCanvasRef}
                                penColor="#111111"
                                canvasProps={{ width: 380, height: 200, className: 'signature-canvas' }}
                            />
                        </div>

                        <div className="flex justify-end mb-6">
                            <button
                                onClick={() => signatureCanvasRef.current?.clear()}
                                className="text-sm font-bold text-[#eab308] hover:underline"
                            >
                                Clear Signature
                            </button>
                        </div>

                        <div className="flex gap-4">
                            <button
                                onClick={() => setIsSignatureModalOpen(false)}
                                className="flex-1 py-3 rounded font-bold text-[#5f665f] bg-[#f5f7f2] hover:bg-[#d9dfda] transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={submitSignature}
                                disabled={isSubmittingSignature}
                                className="flex-1 py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md"
                            >
                                {isSubmittingSignature ? 'Saving...' : 'Submit & Complete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* --- REUSABLE MODALS --- */}
            <EditBoxModal
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                box={boxToEdit}
                onSuccess={(updatedBox) => {
                    setBoxes(boxes.map(b => b.box_id === updatedBox.box_id ? updatedBox : b))
                }}
            />

            <QrCodeModal
                isOpen={isQrModalOpen}
                onClose={() => setIsQrModalOpen(false)}
                box={qrBox}
            />
        </>
    )
}
