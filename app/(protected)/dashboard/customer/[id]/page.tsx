'use client'
import { getBoxImageSrc } from '@/utils/boxImages'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import EditBoxModal from '@/components/EditBoxModal'
import QrCodeModal from '@/components/QrCodeModal'
import { formatDepositUsd, parseDepositUsd } from '@/utils/securityDeposit'

type DepositSubscription = { subscription_id: string; total_security_deposit_cents: number | null }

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
    const [depositSubscription, setDepositSubscription] = useState<DepositSubscription | null>(null)
    const [depositLoadError, setDepositLoadError] = useState('')
    const [isEditingDeposit, setIsEditingDeposit] = useState(false)
    const [depositInput, setDepositInput] = useState('')
    const [depositOriginalCents, setDepositOriginalCents] = useState(0)
    const [isSavingDeposit, setIsSavingDeposit] = useState(false)
    const [depositError, setDepositError] = useState('')
    const [depositSaved, setDepositSaved] = useState(false)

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

            const { data: subscriptionData, error: subscriptionError } = await supabase
                .from('subscriptions')
                .select('subscription_id, total_security_deposit_cents')
                .eq('user_id', customerId)
                .maybeSingle()
            setDepositSubscription(subscriptionData)
            setDepositLoadError(subscriptionError ? 'Unable to load the security deposit. Please refresh the page.' : '')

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

    const saveDeposit = async (event: React.FormEvent) => {
        event.preventDefault()
        if (!depositSubscription || isSavingDeposit) return
        if (parseDepositUsd(depositInput) === null) {
            setDepositError('Enter a non-negative USD amount with up to two decimal places.')
            return
        }
        setIsSavingDeposit(true)
        setDepositError('')
        try {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) throw new Error('Please sign in again.')
            const response = await fetch('/api/admin/security-deposit', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
                body: JSON.stringify({ customerId, amountUsd: depositInput, previousDepositCents: depositOriginalCents })
            })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error || 'Unable to save the security deposit.')
            setDepositSubscription(result.subscription)
            setIsEditingDeposit(false)
            setDepositSaved(true)
        } catch (error) {
            setDepositError(error instanceof Error ? error.message : 'Unable to save the security deposit.')
        } finally {
            setIsSavingDeposit(false)
        }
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
                                <div className="text-3xl font-black text-[#1d3557] mb-1">{customer.name || 'Unknown Customer'}</div>
                                <div className="mt-2 flex flex-col sm:flex-row gap-2 sm:gap-6 text-[#5f665f] font-medium">
                                    <span>✉️ {customer.email}</span>
                                    {customer.phone_number && <span>📞 {customer.phone_number}</span>}
                                </div>
                            </div>
                        </div>
                    </div>

                    <section className="bg-white p-6 sm:p-8 rounded-xl border border-[#d9dfda] shadow-sm" aria-labelledby="security-deposit-heading">
                        <h2 id="security-deposit-heading" className="font-bold text-[#111111] mb-4" style={{ fontSize: '1.125rem', lineHeight: 1.4 }}>Current Security Deposit</h2>
                        {depositLoadError ? (
                            <p role="alert" className="text-red-700">{depositLoadError}</p>
                        ) : !depositSubscription ? (
                            <p className="text-[#5f665f]">This customer has no subscription.</p>
                        ) : isEditingDeposit ? (
                            <form onSubmit={saveDeposit} className="space-y-4">
                                <div>
                                    <label htmlFor="security-deposit" className="block text-sm font-bold text-[#5f665f] mb-2">Amount (USD)</label>
                                    <input id="security-deposit" type="text" inputMode="decimal" value={depositInput}
                                        onChange={event => { setDepositInput(event.target.value); setDepositError('') }}
                                        disabled={isSavingDeposit} autoFocus required aria-describedby={depositError ? 'deposit-error' : undefined}
                                        className="w-full sm:max-w-xs border border-[#d9dfda] rounded-lg p-3 text-[#111111]" />
                                </div>
                                {depositError && <p id="deposit-error" role="alert" className="text-red-700 text-sm">{depositError}</p>}
                                <div className="flex flex-wrap gap-3">
                                    <button type="submit" disabled={isSavingDeposit} className="bg-[var(--blue-900)] text-white font-bold px-5 py-2.5 rounded-lg disabled:opacity-50">{isSavingDeposit ? 'Saving...' : 'Save'}</button>
                                    <button type="button" disabled={isSavingDeposit} onClick={() => { setIsEditingDeposit(false); setDepositError('') }} className="border border-[#d9dfda] text-[#5f665f] font-bold px-5 py-2.5 rounded-lg disabled:opacity-50">Cancel</button>
                                </div>
                            </form>
                        ) : (
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <p className="text-2xl font-black text-[#1d3557]">{formatDepositUsd(depositSubscription.total_security_deposit_cents)}</p>
                                <button type="button" onClick={() => {
                                    setDepositInput(((depositSubscription.total_security_deposit_cents ?? 0) / 100).toFixed(2))
                                    setDepositOriginalCents(Number(depositSubscription.total_security_deposit_cents ?? 0))
                                    setDepositError('')
                                    setDepositSaved(false)
                                    setIsEditingDeposit(true)
                                }} className="bg-[var(--blue-900)] text-white font-bold px-5 py-2.5 rounded-lg">Edit Deposit</button>
                            </div>
                        )}
                        {depositSaved && <p role="status" className="text-green-700 text-sm mt-3">Security deposit updated.</p>}
                    </section>

                    {/* Section 1: Customer's Boxes */}
                    <section>
                        <div className="text-xl font-bold text-[#111111] mb-6 flex items-center gap-2">
                            Inventory <span className="bg-[#eff6ff] text-[#2563eb] text-sm py-0.5 px-3 rounded-full">{boxes.length}</span>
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
                                        className="bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-xl overflow-hidden shadow-sm hover:shadow-md transition relative group flex flex-col"
                                    >
                                        <div className="block flex-1 w-full p-4 flex flex-col items-center text-center">
                                            <img
                                                src={getBoxImageSrc(box.size)}
                                                alt={`${box.size || 'Small'} Box`}
                                                className="h-16 w-auto mb-3 object-contain group-hover:scale-110 transition-transform"
                                            />
                                            <span
                                                className="font-black text-[#1d3557] leading-tight line-clamp-1 w-full px-1"
                                                title={box.admin_name || `${box.size} Box`}
                                            >
                                                {box.admin_name || `${box.size} Box`}
                                            </span>
                                            <span className={`text-xs font-bold mt-1 px-2 py-1 rounded-full uppercase tracking-wider mb-2 ${
                                                box.status === 'In Storage' ? 'bg-[#e6eff8] text-[#1b58a6]' :
                                                box.status === 'With Customer' ? 'bg-[#eff6ff] text-[#1d3557]' :
                                                'bg-[#f5f7f2] text-[#5f665f]'
                                            }`}>
                                                {box.status ? box.status.replace('_', ' ') : 'Unknown Status'}
                                            </span>

                                            {/* Warehouse Storage Display */}
                                            {box.warehouse_storage ? (
                                                <span className="text-xs font-bold text-[#eab308] bg-red-50 px-2 py-1 rounded border border-red-100 w-full truncate mt-2" title={box.warehouse_storage}>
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
                                        className="bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-xl p-5 shadow-sm hover:shadow-md transition block group"
                                    >
                                        <div className="flex justify-between items-start mb-3">
                                            <span className="font-black text-[#111111] text-lg group-hover:text-[#2563eb] transition">{getOrderDisplayTitle(order.type, order.transport_method)}</span>
                                            <span className="bg-[#f5f7f2] text-[#1d3557] text-xs font-bold px-2 py-1 rounded border border-[#d9dfda]">
                                                {order.status.replace('_', ' ')}
                                            </span>
                                        </div>
                                        <div className="border-t border-[#d9dfda] pt-3 mt-3 flex flex-col gap-1">
                                            <p className="text-[#5f665f] text-sm font-medium">🚚 {order.transport_method}</p>
                                            {(order.scheduled_date || order.scheduled_time) && (
                                                <p className="text-[#eab308] text-sm font-bold">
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
                                            className="bg-[#f5f7f2] hover:bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-lg p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center transition group shadow-sm opacity-90 hover:opacity-100"
                                        >
                                            <div>
                                                <p className="font-bold text-[#1d3557] group-hover:text-[#2563eb] transition">{getOrderDisplayTitle(order.type, order.transport_method)}</p>
                                                <p className="text-xs text-[#5f665f] mt-1">{order.transport_method} • {order.scheduled_date || 'No Date'}</p>
                                            </div>
                                            <div className="text-right mt-2 sm:mt-0">
                                                <span className={`text-sm font-bold px-2 py-1 rounded-full ${order.status === 'Completed' ? 'bg-[#eff6ff] text-[#2563eb]' : 'bg-red-50 text-[#eab308]'}`}>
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
