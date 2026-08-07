'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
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

export default function AdminCustomerProfilePage() {
    const router = useRouter()
    const params = useParams()
    const customerId = params.id as string


    // --- State Management ---
    const [customer, setCustomer] = useState<any>(null)
    const [boxes, setBoxes] = useState<any[]>([])
    const [activeOrders, setActiveOrders] = useState<any[]>([])
    const [pastOrders, setPastOrders] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [showPastOrders, setShowPastOrders] = useState(false)

    // Modal states for boxes
    const [isEditModalOpen, setIsEditModalOpen] = useState(false)
    const [boxToEdit, setBoxToEdit] = useState<any>(null)
    const [isQrModalOpen, setIsQrModalOpen] = useState(false)
    const [qrBox, setQrBox] = useState<any>(null)

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )
    const formatTime = (timeString: string) => {
        if (!timeString) return ''
        const [hourStr, minuteStr] = timeString.split(':')
        if (!hourStr || !minuteStr) return timeString
        let hour = parseInt(hourStr, 10)
        const ampm = hour >= 12 ? 'PM' : 'AM'
        hour = hour % 12 || 12
        return `${hour}:${minuteStr} ${ampm}`
    }

    // --- Data Fetching & Security Gate ---
    useEffect(() => {
        const fetchCustomerData = async () => {
            // 1. Check Auth & Admin Role
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) return router.push('/')

            const { data: profile } = await supabase
                .from('profiles')
                .select('role')
                .eq('user_id', session.user.id)
                .single()

            if (profile?.role !== 'Admin') return router.push('/')

            // 2. Fetch the Target Customer's Profile
            const { data: customerData, error: customerError } = await supabase
                .from('profiles')
                .select('*')
                .eq('user_id', customerId)
                .single()

            if (customerError || !customerData) {
                console.error("Customer not found")
                return router.push('/dashboard')
            }
            setCustomer(customerData)

            // 3. Fetch Customer's Boxes
            const { data: boxesData } = await supabase
                .from('boxes')
                .select('*')
                .eq('user_id', customerId)
                .order('created_at', { ascending: false })

            if (boxesData) setBoxes(boxesData)

            // 4. Fetch Customer's Orders
            const { data: ordersData } = await supabase
                .from('orders')
                .select('*')
                .eq('user_id', customerId)
                .order('created_at', { ascending: false })

            if (ordersData) {
                const active = ordersData.filter(o => o.status !== 'Completed' && o.status !== 'Cancelled')
                const past = ordersData.filter(o => o.status === 'Completed' || o.status === 'Cancelled')

                setActiveOrders(active)
                setPastOrders(past)
            }

            setLoading(false)
        }

        fetchCustomerData()
    }, [customerId, router, supabase])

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

    // --- UI Rendering ---
    if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#f5f7f2]">Loading...</div>
    if (!customer) return null

    return (
        <>
            <Navbar />
            <div className="min-h-screen bg-[#f5f7f2] pt-32 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
                <div className="max-w-5xl mx-auto space-y-12">

                    {/* Header: Customer Info */}
                    <div>
                        <Link href="/dashboard" className="text-[#5f665f] hover:text-[#111111] font-bold text-sm mb-4 inline-block">
                            &larr; Back to Dashboard
                        </Link>
                        <div className="bg-white p-8 rounded-xl border border-[#d9dfda] shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                            <div>
                                <div className="text-3xl font-black text-[#063f2b] mb-1">{customer.name || 'Unknown Customer'}</div>
                                <div className="mt-2 flex flex-col sm:flex-row gap-2 sm:gap-6 text-[#5f665f] font-medium">
                                    <span>✉️ {customer.email}</span>
                                    {customer.phone_number && <span>📞 {customer.phone_number}</span>}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Section 1: Customer's Boxes */}
                    <section>
                        <div className="text-xl font-bold text-[#111111] mb-6 flex items-center gap-2">
                            Inventory <span className="bg-[#e6f4ea] text-[#087a4c] text-sm py-0.5 px-3 rounded-full">{boxes.length}</span>
                        </div>

                        {boxes.length === 0 ? (
                            <div className="bg-white p-8 border border-[#d9dfda] rounded-xl text-center shadow-sm">
                                <p className="text-[#5f665f]">This customer has no assigned boxes.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {boxes.map((box) => (
                                    <div
                                        key={box.box_id}
                                        className="bg-white border border-[#d9dfda] hover:border-[#087a4c] rounded-xl overflow-hidden shadow-sm hover:shadow-md transition relative group flex flex-col"
                                    >
                                        <div className="block flex-1 w-full p-4 flex flex-col items-center text-center">
                                            <img
                                                src={(box.size || '').toLowerCase().includes('large') ? "/assets/Images/36 x 24 x 16 box.png" : "/assets/Images/24 x 20 x 12 box.png"}
                                                alt={`${box.size || 'Small'} Box`}
                                                className="h-16 w-auto mb-3 object-contain group-hover:scale-110 transition-transform"
                                            />
                                            <span
                                                className="font-black text-[#063f2b] leading-tight line-clamp-1 w-full px-1"
                                                title={box.admin_name || `${box.size} Box`}
                                            >
                                                {box.admin_name || `${box.size} Box`}
                                            </span>
                                            <span className={`text-xs font-bold mt-1 px-2 py-1 rounded-full uppercase tracking-wider mb-2 ${
                                                box.status === 'In Storage' ? 'bg-[#e6eff8] text-[#1b58a6]' :
                                                box.status === 'With Customer' ? 'bg-[#e6f4ea] text-[#063f2b]' :
                                                'bg-[#f5f7f2] text-[#5f665f]'
                                            }`}>
                                                {box.status ? box.status.replace('_', ' ') : 'Unknown Status'}
                                            </span>

                                            {/* Warehouse Storage Display */}
                                            {box.warehouse_storage ? (
                                                <span className="text-xs font-bold text-[#c91e2d] bg-red-50 px-2 py-1 rounded border border-red-100 w-full truncate mt-2" title={box.warehouse_storage}>
                                                    📍 {box.warehouse_storage}
                                                </span>
                                            ) : (
                                                <span className="text-xs font-medium text-[#5f665f] italic opacity-50 mt-2">
                                                    No Location in Storage.
                                                </span>
                                            )}
                                        </div>
                                        <div className="p-4 bg-[#f5f7f2] border-t border-[#d9dfda] flex gap-2 mt-auto">
                                            <button
                                                onClick={(e) => openEditModal(e, box)}
                                                className="flex-1 py-1.5 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#087a4c] hover:border-[#087a4c] transition text-xs"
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
                    </section>

                    {/* Section 2: Active Orders */}
                    <section>
                        <div className="text-xl font-bold text-[#111111] mb-6 flex items-center gap-2">
                            Active Logistics <span className="bg-[#f59e0b] text-white text-sm py-0.5 px-3 rounded-full">{activeOrders.length}</span>
                        </div>

                        {activeOrders.length === 0 ? (
                            <p className="text-[#5f665f] italic">No active requests currently processing.</p>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {activeOrders.map((order) => (
                                    <Link
                                        key={order.order_id}
                                        href={`/dashboard/order/${order.order_id}`}
                                        className="bg-white border border-[#d9dfda] hover:border-[#087a4c] rounded-xl p-5 shadow-sm hover:shadow-md transition block group"
                                    >
                                        <div className="flex justify-between items-start mb-3">
                                            <span className="font-black text-[#111111] text-lg group-hover:text-[#087a4c] transition">{getOrderDisplayTitle(order.type, order.transport_method)}</span>
                                            <span className="bg-[#f5f7f2] text-[#063f2b] text-xs font-bold px-2 py-1 rounded border border-[#d9dfda]">
                                                {order.status.replace('_', ' ')}
                                            </span>
                                        </div>
                                        <div className="border-t border-[#d9dfda] pt-3 mt-3 flex flex-col gap-1">
                                            <p className="text-[#5f665f] text-sm font-medium">🚚 {order.transport_method}</p>
                                            {(order.scheduled_date || order.scheduled_time) && (
                                                <p className="text-[#c91e2d] text-sm font-bold">
                                                    ⏳ {order.scheduled_date} @ {formatTime(order.scheduled_time)}
                                                </p>
                                            )}
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Section 3: Past Orders (Dropdown) */}
                    {pastOrders.length > 0 && (
                        <section className="border-t border-[#d9dfda] pt-8">
                            <button
                                onClick={() => setShowPastOrders(!showPastOrders)}
                                className="flex items-center gap-2 text-[#5f665f] font-bold hover:text-[#111111] transition"
                            >
                                {showPastOrders ? '▼ Hide Request History' : '▶ View Request History'}
                            </button>

                            {showPastOrders && (
                                <div className="mt-6 space-y-3">
                                    {pastOrders.map((order) => (
                                        <Link
                                            key={order.order_id}
                                            href={`/dashboard/order/${order.order_id}`}
                                            className="bg-[#f5f7f2] hover:bg-white border border-[#d9dfda] hover:border-[#087a4c] rounded-lg p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center transition group shadow-sm opacity-90 hover:opacity-100"
                                        >
                                            <div>
                                                <p className="font-bold text-[#063f2b] group-hover:text-[#087a4c] transition">{getOrderDisplayTitle(order.type, order.transport_method)}</p>
                                                <p className="text-xs text-[#5f665f] mt-1">{order.transport_method} • {order.scheduled_date || 'No Date'}</p>
                                            </div>
                                            <div className="text-right mt-2 sm:mt-0">
                                                <span className={`text-sm font-bold px-2 py-1 rounded-full ${order.status === 'Completed' ? 'bg-[#e6f4ea] text-[#087a4c]' : 'bg-red-50 text-[#c91e2d]'}`}>
                                                    {order.status}
                                                </span>
                                                {order.updated_at && (
                                                    <p className="text-xs text-[#5f665f] mt-1">
                                                        on {new Date(order.updated_at).toLocaleDateString()}
                                                    </p>
                                                )}
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                </div>
            </div>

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