'use client'
import { updateAdminOrderStatus } from '@/utils/adminOrders'
import { formatPickupTime as formatTime } from '@/utils/pickupTimes'
import { getBoxImageSrc } from '@/utils/boxImages'
import { canCompleteOrder } from '@/utils/completeOrder'
import { formatDepositUsd } from '@/utils/securityDeposit'

import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import Link from 'next/link'
import EditBoxModal from '@/components/EditBoxModal'
import QrCodeModal from '@/components/QrCodeModal'
import 'react-big-calendar/lib/css/react-big-calendar.css'
import { enUS } from 'date-fns/locale'
import { Calendar, dateFnsLocalizer, Views, type View } from 'react-big-calendar'
import { format, parse, startOfWeek, getDay } from 'date-fns'
import Navbar from '@/components/Navbar'
import StaffTripsBoard from '@/components/lugg/staff/StaffTripsBoard'
import { getOrderDisplayTitle } from '@/utils/adminOrderTitle'

const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
)

const locales = { 'en-US': enUS }
const localizer = dateFnsLocalizer({
    format,
    parse,
    startOfWeek,
    getDay,
    locales,
})

// Only the live partner feed requires delivery to be enabled.
const DELIVERY_ENABLED = process.env.NEXT_PUBLIC_FORTLOX_DELIVERY_ENABLED === 'true'

// Page through history so a full first page cannot hide newer appointments.
async function loadAdminOrders() {
    const pageSize = 500
    const page = (offset: number) => supabase.from('orders')
        .select('*, profiles(name, email), order_boxes(box_id)')
        .in('status', ['Waiting for Approval', 'Scheduled', 'Ready', 'In Transit', 'Completed', 'Cancelled'])
        .order('updated_at', { ascending: true })
        .order('order_id', { ascending: true })
        .range(offset, offset + pageSize - 1)
    const first = await page(0)
    if (first.error) throw first.error
    const orders = first.data
    while (orders.length && orders.length % pageSize === 0) {
        const next = await page(orders.length)
        if (next.error) throw next.error
        if (!next.data.length) break
        orders.push(...next.data)
    }
    return orders
}

export default function AdminDashboard({ user }: { user: any }) {
    const [adminOrders, setAdminOrders] = useState<any[]>([])
    const [adminCustomers, setAdminCustomers] = useState<any[]>([])
    const [adminBoxes, setAdminBoxes] = useState<any[]>([])
    const [activeTab, setActiveTab] = useState<'Calendar' | 'Customers' | 'Inventory' | 'Trips'>(() => {
        if (typeof window !== 'undefined') {
            const saved = sessionStorage.getItem('adminActiveTab')
            if (saved === 'Calendar' || saved === 'Customers' || saved === 'Inventory' || saved === 'Trips') {
                return saved
            }
        }
        return 'Calendar'
    })

    const [tripAttention, setTripAttention] = useState(0)

    useEffect(() => {
        if (typeof window !== 'undefined') {
            sessionStorage.setItem('adminActiveTab', activeTab)
        }
    }, [activeTab])

    const [pendingOrders, setPendingOrders] = useState<any[]>([])
    const [scheduledEvents, setScheduledEvents] = useState<any[]>([])
    const [selectedEvent, setSelectedEvent] = useState<any | null>(null)
    const [isConfirmingCompletion, setIsConfirmingCompletion] = useState(false)
    const [isCompleting, setIsCompleting] = useState(false)
    const [completionError, setCompletionError] = useState('')
    const [loading, setLoading] = useState(true)
    const fetchInFlight = useRef(false)
    const [currentView, setCurrentView] = useState<View>(Views.MONTH)
    const [currentDate, setCurrentDate] = useState(new Date())

    const [calendarFilters, setCalendarFilters] = useState({
        fortLox: true,
        customer: true,
        inTransit: true,
        completed: true,
        pastDue: true,
        cancelled: true
    })

    const [customerSearchQuery, setCustomerSearchQuery] = useState('')

    // Inventory Filters
    const [inventoryCustomerFilter, setInventoryCustomerFilter] = useState('All')
    const [inventoryStatusFilter, setInventoryStatusFilter] = useState('All')

    // Edit Box States
    const [isEditModalOpen, setIsEditModalOpen] = useState(false)
    const [boxToEdit, setBoxToEdit] = useState<any>(null)

    // QR Code Modal State
    const [isQrModalOpen, setIsQrModalOpen] = useState(false)
    const [qrBox, setQrBox] = useState<any>(null)

    useEffect(() => {
        const scheduled = adminOrders.filter(o => o.status !== 'Waiting for Approval')

        const filteredScheduled = scheduled.filter(order => {
            const now = new Date();
            const eventStart = new Date(`${order.scheduled_date}T${order.scheduled_time || '12:00:00'}`);
            const isPast = eventStart < now;

            if (order.status === 'Cancelled') return calendarFilters.cancelled;
            if (order.status === 'Completed') return calendarFilters.completed;
            if (isPast && order.status !== 'Completed') return calendarFilters.pastDue;
            if (order.status === 'In Transit') {
                return calendarFilters.inTransit && (order.transport_method !== 'Fort Lox' || calendarFilters.fortLox);
            }

            if (order.transport_method === 'Fort Lox') return calendarFilters.fortLox;
            if (order.transport_method === 'Customer') return calendarFilters.customer;

            return true;
        });

        const formattedEvents = filteredScheduled.map(order => {
            const startDate = new Date(`${order.scheduled_date}T${order.scheduled_time || '12:00:00'}`)
            const endDate = new Date(startDate)
            endDate.setMinutes(startDate.getMinutes() + 30)

            const title = getOrderDisplayTitle(order.type, order.transport_method);

            return {
                title,
                start: startDate,
                end: endDate,
                resource: order
            }
        })

        setScheduledEvents(formattedEvents)
    }, [adminOrders, calendarFilters])

    const fetchAdminData = useCallback(async (showLoading = true) => {
        if (fetchInFlight.current) return
        fetchInFlight.current = true
        if (showLoading) setLoading(true)
        try {
            const ordersData = await loadAdminOrders().catch(error => {
                console.error('Unable to load admin orders:', error)
                return null
            })

            if (ordersData) {
                setAdminOrders(ordersData)
                setPendingOrders(ordersData.filter(order => order.status === 'Waiting for Approval'))
                setSelectedEvent((current: { order_id: string } | null) => current ? ordersData.find(order => order.order_id === current.order_id) ?? null : null)
            }

            // Scheduled events are now computed and set via a useEffect listening to adminOrders and calendarFilters

            // Include all customer profiles, including customers with no current boxes.
            const { data: customersData } = await supabase
                .from('profiles')
                .select(`
                        *,
                        boxes ( box_id )
                    `)
                .eq('role', 'Customer')

            if (customersData) {
                const { data: deposits, error: depositError } = customersData.length
                    ? await supabase.from('subscriptions')
                        .select('user_id, total_security_deposit_cents')
                        .in('user_id', customersData.map(customer => customer.user_id))
                    : { data: [], error: null }
                if (depositError) console.error('Unable to load customer deposits:', depositError)
                const depositsByCustomer = new Map((deposits ?? []).map(subscription =>
                    [subscription.user_id, Number(subscription.total_security_deposit_cents ?? 0)]
                ))
                setAdminCustomers(customersData.map(customer => ({
                    ...customer,
                    securityDepositCents: depositError ? undefined : (depositsByCustomer.get(customer.user_id) ?? 0)
                })).sort((a, b) =>
                    (b.boxes?.length ?? 0) - (a.boxes?.length ?? 0) ||
                    (b.securityDepositCents ?? 0) - (a.securityDepositCents ?? 0) ||
                    (a.name || '').localeCompare(b.name || '')
                ))
            }

            // Fetch Inventory Boxes
            const { data: boxesData } = await supabase
                .from('boxes')
                .select('*, profiles(name, email)')
                .not('user_id', 'is', null)

            if (boxesData) {
                setAdminBoxes(boxesData)
            }
        } catch (error) {
            console.error('Unable to refresh admin dashboard:', error)
        } finally {
            fetchInFlight.current = false
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void fetchAdminData()
        const refresh = () => {
            if (document.visibilityState === 'visible') void fetchAdminData(false)
        }
        const timer = window.setInterval(refresh, 10000)
        window.addEventListener('focus', refresh)
        document.addEventListener('visibilitychange', refresh)
        return () => {
            window.clearInterval(timer)
            window.removeEventListener('focus', refresh)
            document.removeEventListener('visibilitychange', refresh)
        }
    }, [fetchAdminData])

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

    const handleCompleteRequest = async () => {
        if (!selectedEvent || isCompleting) return
        setIsCompleting(true)
        setCompletionError('')
        try {
            await updateAdminOrderStatus(selectedEvent.order_id, 'Completed')
            setSelectedEvent(null)
            setIsConfirmingCompletion(false)
            await fetchAdminData()
        } catch (error) {
            setCompletionError(error instanceof Error ? error.message : 'Could not complete this request. Please try again.')
        } finally {
            setIsCompleting(false)
        }
    }

    const handleApprove = async (orderId: string) => {
        try {
            await updateAdminOrderStatus(orderId, 'Scheduled')
        } catch (error) {
            return alert(error instanceof Error ? error.message : 'Unable to update this request.')
        }
        fetchAdminData()
    }

    const handleReject = async (orderId: string) => {
        if (!confirm("Are you sure you want to reject this request?")) return
        try {
            await updateAdminOrderStatus(orderId, 'Cancelled')
        } catch (error) {
            return alert(error instanceof Error ? error.message : 'Unable to update this request.')
        }
        fetchAdminData()
    }

    // Inventory Computations
    const uniqueCustomers = useMemo(() => {
        const customersMap = new Map()
        adminBoxes.forEach(box => {
            if (box.user_id && box.profiles?.name) {
                if (!customersMap.has(box.user_id)) {
                    customersMap.set(box.user_id, box.profiles.name)
                }
            } else if (box.user_id && box.profiles?.email) {
                if (!customersMap.has(box.user_id)) {
                    customersMap.set(box.user_id, box.profiles.email)
                }
            }
        })
        return Array.from(customersMap.entries()).map(([id, name]) => ({ user_id: id, name }))
    }, [adminBoxes])

    const uniqueStatuses = useMemo(() => {
        const statuses = new Set<string>()
        adminBoxes.forEach(box => {
            if (box.status) statuses.add(box.status)
        })
        return Array.from(statuses)
    }, [adminBoxes])

    const filteredBoxes = useMemo(() => {
        return adminBoxes.filter(box => {
            const matchCustomer = inventoryCustomerFilter === 'All' || box.user_id === inventoryCustomerFilter
            const matchStatus = inventoryStatusFilter === 'All' || box.status === inventoryStatusFilter
            return matchCustomer && matchStatus
        })
    }, [adminBoxes, inventoryCustomerFilter, inventoryStatusFilter])

    if (loading && adminOrders.length === 0) return <div className="min-h-screen flex items-center justify-center bg-[#f5f7f2]">Loading...</div>

    const AdminOrderCard = ({ order }: { order: any }) => (
        <Link
            href={`/dashboard/order/${order.order_id}`}
            className="bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-lg p-5 shadow-sm hover:shadow-md transition block group min-w-[300px] shrink-0"
        >
            <div className="flex justify-between items-start mb-3">
                <div>
                    <h3 className="font-black text-[#111111] text-lg group-hover:text-[#2563eb] transition">{order.profiles?.name || 'Unknown Customer'}</h3>
                    <p className="text-sm text-[#5f665f]">{order.profiles?.email}</p>
                </div>
            </div>

            <div className="border-t border-[#d9dfda] pt-3 mt-3 flex flex-col gap-1">
                <span className="bg-[#f5f7f2] text-[#111111] px-2 py-0.5 rounded font-bold text-[10px] uppercase tracking-wider border border-[#d9dfda] w-fit mb-1">{order.order_boxes?.length || 0} Box{order.order_boxes?.length !== 1 ? 'es' : ''}</span>
                <p className="text-[#5f665f] text-sm font-medium flex justify-between items-center">
                    <span className="font-bold text-[#111111]">Order Type:</span>
                    <span>{getOrderDisplayTitle(order.type, order.transport_method)}</span>
                </p>
                <p className="text-[#5f665f] text-sm font-medium flex justify-between items-center">
                    <span className="font-bold text-[#111111]">Transport Method:</span>
                    <span>{order.type === 'Customer Retrieval'
                        ? order.transport_method === "Customer"
                            ? "Customer"
                            : order.transport_method === "Fort Lox"
                                ? "Fort Lox"
                                : order.transport_method
                        : order.transport_method}</span>
                </p>
                {(order.scheduled_date || order.scheduled_time) && (
                    <p className="text-[#eab308] text-sm font-bold">
                        {order.transport_method === "Customer" ?
                            ("Pick Up Date: " + order.scheduled_date + " @ " + formatTime(order.scheduled_time))
                            : ("Delivery Date: " + order.scheduled_date + " @ " + formatTime(order.scheduled_time))}
                    </p>
                )}
            </div>
            <div className="flex gap-2 mt-4 pt-4 border-t border-[#d9dfda]">
                {/* <button onClick={(e) => { e.preventDefault(); handleReject(order.order_id); }} className="flex-1 bg-white border border-[#eab308] text-[#eab308] py-2 rounded text-sm font-bold hover:bg-red-50 transition">
                    Reject
                </button> */}
                <button onClick={(e) => { e.preventDefault(); handleApprove(order.order_id); }} className="flex-1 bg-[var(--blue-900)] text-white py-2 rounded text-sm font-bold hover:bg-[#eab308] hover:text-[#111111] transition">
                    Approve
                </button>
            </div>
        </Link>
    )

    return (
        <>
            <Navbar />
            <main className="min-h-screen bg-[#f5f7f2] pt-32 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
                <div className="max-w-7xl mx-auto space-y-8">

                    {/* --- TAB NAVIGATION --- */}
                    <div className="flex justify-center">
                        <div className="bg-white rounded-full p-1 border border-[#d9dfda] shadow-sm inline-flex">
                            <button
                                onClick={() => setActiveTab('Calendar')}
                                className={`px-6 py-2 rounded-full font-bold text-sm transition ${activeTab === 'Calendar' ? 'bg-[#2563eb] text-white shadow' : 'text-[#5f665f] hover:text-[#111111]'}`}
                            >
                                Calendar
                            </button>
                            <button
                                onClick={() => setActiveTab('Customers')}
                                className={`px-6 py-2 rounded-full font-bold text-sm transition ${activeTab === 'Customers' ? 'bg-[#2563eb] text-white shadow' : 'text-[#5f665f] hover:text-[#111111]'}`}
                            >
                                Customers
                            </button>
                            <button
                                onClick={() => setActiveTab('Inventory')}
                                className={`px-6 py-2 rounded-full font-bold text-sm transition ${activeTab === 'Inventory' ? 'bg-[#2563eb] text-white shadow' : 'text-[#5f665f] hover:text-[#111111]'}`}
                            >
                                Inventory
                            </button>
                            <button
                                onClick={() => setActiveTab('Trips')}
                                className={`px-6 py-2 rounded-full font-bold text-sm transition inline-flex items-center gap-2 ${activeTab === 'Trips' ? 'bg-[#2563eb] text-white shadow' : 'text-[#5f665f] hover:text-[#111111]'}`}
                            >
                                Logistics
                                {tripAttention > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#d97706] text-white text-xs font-black inline-flex items-center justify-center" aria-label={`${tripAttention} need attention`}>{tripAttention}</span>}
                            </button>
                        </div>
                    </div>

                    {/* --- PICKUPS & DELIVERIES (same design and stages as the customer's screens) --- */}
                    <div className={activeTab === 'Trips' ? '' : 'hidden'}>
                        <StaffTripsBoard orders={adminOrders} luggEnabled={DELIVERY_ENABLED}
                            orderHref={orderId => `/dashboard/order/${orderId}`} onAttentionCount={setTripAttention} />
                    </div>

                    {/* --- PENDING APPROVAL QUEUE --- */}
                    {activeTab !== 'Trips' && pendingOrders.length > 0 && (
                        <div className="bg-white p-6 rounded-xl border border-red-200 shadow-sm">
                            <div className="text-xl font-bold text-[#eab308] mb-4 flex items-center gap-2">
                                <span>⚠️</span> Requires Approval ({pendingOrders.length})
                            </div>

                            <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
                                {pendingOrders.map(order => (
                                    <AdminOrderCard key={order.order_id} order={order} />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* --- THE GOOGLE CALENDAR COMPONENT --- */}
                    {activeTab === 'Calendar' && (
                        <div className="bg-white p-6 rounded-xl border border-[#d9dfda] shadow-sm h-[800px] flex flex-col">
                            <div className="flex justify-end mb-4 gap-4 text-xs font-medium text-[#5f665f] flex-wrap">
                                <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#111111] transition">
                                    <input type="checkbox" checked={calendarFilters.fortLox} onChange={(e) => setCalendarFilters(prev => ({ ...prev, fortLox: e.target.checked }))} className="accent-[#3b82f6] cursor-pointer" />
                                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-[#3b82f6] rounded-sm"></div> Fort Lox Delivery/Pick Up</div>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#111111] transition">
                                    <input type="checkbox" checked={calendarFilters.customer} onChange={(e) => setCalendarFilters(prev => ({ ...prev, customer: e.target.checked }))} className="accent-[#eab308] cursor-pointer" />
                                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-[#eab308] rounded-sm"></div> Customer Pick Up/Drop Off</div>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#111111] transition">
                                    <input type="checkbox" checked={calendarFilters.inTransit} onChange={(e) => setCalendarFilters(prev => ({ ...prev, inTransit: e.target.checked }))} className="accent-[#f97316] cursor-pointer" />
                                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-[#f97316] rounded-sm"></div> In Transit</div>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#111111] transition">
                                    <input type="checkbox" checked={calendarFilters.completed} onChange={(e) => setCalendarFilters(prev => ({ ...prev, completed: e.target.checked }))} className="accent-[#22c55e] cursor-pointer" />
                                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-[#22c55e] rounded-sm"></div> Completed</div>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#111111] transition">
                                    <input type="checkbox" checked={calendarFilters.pastDue} onChange={(e) => setCalendarFilters(prev => ({ ...prev, pastDue: e.target.checked }))} className="accent-[#ef4444] cursor-pointer" />
                                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-[#ef4444] rounded-sm"></div> Past Due</div>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#111111] transition">
                                    <input type="checkbox" checked={calendarFilters.cancelled} onChange={(e) => setCalendarFilters(prev => ({ ...prev, cancelled: e.target.checked }))} className="accent-[#9ca3af] cursor-pointer" />
                                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-[#9ca3af] rounded-sm"></div> <span className="line-through">Cancelled</span></div>
                                </label>
                            </div>
                            <div className="flex-1 min-h-0">
                                <Calendar
                                    localizer={localizer}
                                    events={scheduledEvents}
                                    startAccessor="start"
                                    endAccessor="end"
                                    views={['month', 'week', 'day']}
                                    defaultView="month"
                                    onSelectEvent={(event) => {
                                        setSelectedEvent(event.resource)
                                        setIsConfirmingCompletion(false)
                                        setCompletionError('')
                                    }}
                                    className="font-sans"
                                    view={currentView}
                                    onView={(newView) => setCurrentView(newView)}
                                    date={currentDate}
                                    onNavigate={(newDate) => setCurrentDate(newDate)}
                                    eventPropGetter={(event: any) => {
                                        const order = event.resource;
                                        const now = new Date();
                                        const eventStart = new Date(event.start);
                                        const isPast = eventStart < now;

                                        let backgroundColor = '#3174ad'; // default blue
                                        let textDecoration = 'none';
                                        let color = '#ffffff';

                                        if (order.status === 'Cancelled') {
                                            backgroundColor = '#9ca3af'; // Gray
                                            textDecoration = 'line-through';
                                            color = '#ffffff';
                                        } else if (order.status === 'Completed') {
                                            backgroundColor = '#22c55e'; // Green
                                        } else if (isPast && order.status !== 'Completed') {
                                            backgroundColor = '#ef4444'; // Red
                                        } else if (order.status === 'In Transit') {
                                            backgroundColor = '#f97316'; // Orange
                                        } else if (order.transport_method === 'Customer') {
                                            backgroundColor = '#eab308'; // Yellow
                                            color = '#111111'; // Dark text for yellow
                                        } else if (order.transport_method === 'Fort Lox') {
                                            backgroundColor = '#3b82f6'; // Blue
                                        }

                                        return {
                                            style: {
                                                backgroundColor,
                                                textDecoration,
                                                color,
                                                border: 'none',
                                                fontWeight: '600'
                                            }
                                        };
                                    }}
                                />
                            </div>
                        </div>
                    )}

                    {/* --- CUSTOMERS DIRECTORY --- */}
                    {activeTab === 'Customers' && (
                        <div className="bg-white p-6 rounded-xl border border-[#d9dfda] shadow-sm">
                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-2xl font-black text-[#111111]">Customer Directory</h2>
                                <input
                                    type="text"
                                    placeholder="Search by name..."
                                    value={customerSearchQuery}
                                    onChange={e => setCustomerSearchQuery(e.target.value)}
                                    className="p-2 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb] w-64 text-sm"
                                />
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#d9dfda] text-[#5f665f]">
                                            <th className="pb-3 font-bold">Name</th>
                                            <th className="pb-3 font-bold">Email</th>
                                            <th className="pb-3 font-bold">Phone Number</th>
                                            <th className="pb-3 font-bold">Boxes</th>
                                            <th className="pb-3 font-bold text-center">Security Deposit</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#f5f7f2]">
                                        {adminCustomers.filter(c => !customerSearchQuery || (c.name || 'Unknown').toLowerCase().includes(customerSearchQuery.toLowerCase())).map(customer => (
                                            <tr key={customer.user_id} className="hover:bg-[#f5f7f2] transition">
                                                <td className="py-4 font-bold text-[#111111]">{customer.name || 'Unknown'}</td>
                                                <td className="py-4 text-[#5f665f]">{customer.email}</td>
                                                <td className="py-4 text-[#5f665f]">{customer.phone_number || 'N/A'}</td>
                                                <td className="py-4 font-bold text-[#111111]"><span className="bg-[#f5f7f2] px-3 py-1 rounded-full border border-[#d9dfda]">{customer.boxes?.length || 0}</span></td>
                                                <td className="py-4 font-bold text-[#111111] whitespace-nowrap text-center">{customer.securityDepositCents === undefined ? 'Unavailable' : formatDepositUsd(customer.securityDepositCents)}</td>
                                                <td className="py-4">
                                                    <Link href={`/dashboard/customer/${customer.user_id}`} className="inline-block bg-[#eef8fb] text-[#1688c7] font-bold px-4 py-2 rounded-md border border-[#1688c7]/20 hover:bg-[#1688c7] hover:text-white transition text-sm">
                                                        View Profile
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                        {adminCustomers.filter(c => !customerSearchQuery || (c.name || 'Unknown').toLowerCase().includes(customerSearchQuery.toLowerCase())).length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="py-8 text-center text-[#5f665f]">No customers found.</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* --- INVENTORY VIEW --- */}
                    {activeTab === 'Inventory' && (
                        <div className="space-y-6">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                <h2 className="text-2xl font-black text-[#111111]">Inventory ({filteredBoxes.length} Boxes)</h2>
                                <div className="flex gap-4">
                                    <Link href="/dashboard/labels" className="p-2 px-4 rounded font-black text-sm text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition whitespace-nowrap">
                                        🏷️ Box Labels
                                    </Link>
                                    <select
                                        value={inventoryCustomerFilter}
                                        onChange={(e) => setInventoryCustomerFilter(e.target.value)}
                                        className="p-2 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb] text-sm"
                                    >
                                        <option value="All">All Customers</option>
                                        {uniqueCustomers.map(customer => (
                                            <option key={customer.user_id} value={customer.user_id}>{customer.name}</option>
                                        ))}
                                    </select>
                                    <select
                                        value={inventoryStatusFilter}
                                        onChange={(e) => setInventoryStatusFilter(e.target.value)}
                                        className="p-2 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb] text-sm"
                                    >
                                        <option value="All">All Statuses</option>
                                        {uniqueStatuses.map(status => (
                                            <option key={status} value={status}>{status.replace('_', ' ')}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {filteredBoxes.map(box => (
                                    <div key={box.box_id} className="bg-white border border-[#d9dfda] hover:border-[#2563eb] rounded-xl overflow-hidden shadow-sm hover:shadow-md transition relative group flex flex-col">
                                        <Link href={`/box/${box.box_id}`} className="block flex-1 w-full cursor-pointer group">
                                            <div className="bg-[#f5f7f2] aspect-square flex items-center justify-center p-4">
                                                <img
                                                    src={getBoxImageSrc(box.size)}
                                                    alt={`${box.size} box`}
                                                    className="max-h-full object-contain group-hover:scale-105 transition-transform"
                                                />
                                            </div>
                                            <div className="p-4 border-t border-[#d9dfda]">
                                                <div className="flex justify-between items-start mb-1">
                                                    <h3 className="font-bold text-[#111111] text-lg pr-2 leading-tight group-hover:text-[#2563eb] transition">{box.admin_name || 'Unnamed Box'}</h3>
                                                </div>
                                                <p className="text-sm text-[#5f665f]">{box.size || 'Unknown Size'}</p>
                                                <div className="flex flex-col gap-2 mt-3">
                                                    <span className={`px-2 py-1 text-xs font-bold rounded w-fit ${box.status === 'In Storage' ? 'bg-[#e6eff8] text-[#1b58a6]' :
                                                        box.status === 'With Customer' ? 'bg-[#eff6ff] text-[#1d3557]' :
                                                            'bg-[#f5f7f2] text-[#5f665f]'
                                                        }`}>
                                                        {box.status ? box.status.replace('_', ' ') : 'Unknown Status'}
                                                    </span>
                                                    {box.warehouse_storage && (
                                                        <span className="text-xs text-[#5f665f] font-medium flex items-center gap-1">
                                                            📍 {box.warehouse_storage}
                                                        </span>
                                                    )}
                                                    {box.profiles?.email && (
                                                        <span className="text-xs text-[#5f665f] font-medium flex items-center gap-1 truncate mt-1" title={box.profiles.email}>
                                                            📧 {box.profiles.email}
                                                        </span>
                                                    )}
                                                    {box.customer_name && (
                                                        <span className="text-xs text-[#5f665f] font-medium flex items-center gap-1 truncate mt-1" title={box.customer_name}>
                                                            👤 {box.customer_name}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </Link>
                                        <div className="p-4 bg-[#f5f7f2] border-t border-[#d9dfda] flex gap-2 mt-auto">
                                            <button
                                                onClick={(e) => openEditModal(e, box)}
                                                className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#2563eb] hover:border-[#2563eb] transition text-sm"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={(e) => openQrModal(e, box)}
                                                className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#111111] hover:border-[#111111] transition text-sm flex items-center justify-center gap-1"
                                            >
                                                🖨️ QR Code
                                            </button>
                                        </div>
                                    </div>
                                ))}
                                {filteredBoxes.length === 0 && (
                                    <div className="col-span-full py-12 text-center text-[#5f665f] bg-white rounded-xl border border-[#d9dfda]">
                                        No boxes match the selected filters.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                </div>

                {/* --- EVENT PREVIEW MODAL --- */}
                {selectedEvent && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                        <div className="bg-white rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
                            <div className="p-6 border-b border-[#d9dfda] flex justify-between items-center bg-[#f5f7f2]">
                                <div>
                                    <h3 className="text-xl font-black text-[#111111]">Order Details</h3>
                                </div>
                                <button onClick={() => setSelectedEvent(null)} disabled={isCompleting} className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
                            </div>

                            <div className="p-6 space-y-4">
                                <div className="flex justify-between border-b border-[#f5f7f2] pb-3">
                                    <span className="text-[#5f665f] font-medium">Type</span>
                                    <span className="font-bold text-[#111111]">{getOrderDisplayTitle(selectedEvent.type, selectedEvent.transport_method)}</span>
                                </div>
                                <div className="flex justify-between border-b border-[#f5f7f2] pb-3">
                                    <span className="text-[#5f665f] font-medium">Transport</span>
                                    <span className="font-bold text-[#111111]">{selectedEvent.transport_method}</span>
                                </div>
                                <div className="flex justify-between border-b border-[#f5f7f2] pb-3">
                                    <span className="text-[#5f665f] font-medium">Date & Time</span>
                                    <span className="font-bold text-[#111111]">{selectedEvent.scheduled_date} @ {formatTime(selectedEvent.scheduled_time)}</span>
                                </div>
                                <div className="flex justify-between border-b border-[#f5f7f2] pb-3">
                                    <span className="text-[#5f665f] font-medium">Status</span>
                                    <span className="bg-[#eff6ff] text-[#2563eb] px-3 py-1 rounded-full text-xs font-bold border border-[#2563eb]">
                                        {selectedEvent.status}
                                    </span>
                                </div>
                                {/* <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Signature Required</span>
                                    <span className="font-bold text-[#111111]">
                                        {selectedEvent.signature_required ? 'Yes' : 'No'}
                                    </span>
                                </div> */}
                                {selectedEvent.street && (
                                    <div className="mt-4 pt-4 border-t border-[#d9dfda] bg-[#f5f7f2] p-3 rounded-md">
                                        {(selectedEvent.type === 'Customer Retrieval' || selectedEvent.type == 'New Box') ?
                                            <span className="text-[#5f665f] font-bold block text-sm mb-1">Delivery Address:</span> :
                                            <span className="text-[#5f665f] font-bold block text-sm mb-1">Pick Up Address:</span>}
                                        <p className="text-[#111111] font-medium">
                                            {selectedEvent.street}<br />
                                            {selectedEvent.city}, {selectedEvent.state} {selectedEvent.zip_code}
                                        </p>
                                    </div>
                                )}
                                {selectedEvent.pickup_name && (
                                    <div className="flex justify-between border-b border-[#f5f7f2] pb-3 mt-3">
                                        <span className="text-[#5f665f] font-medium">Person Picking Up</span>
                                        <span className="font-bold text-[#111111]">{selectedEvent.pickup_name}</span>
                                    </div>
                                )}
                            </div>

                            <div className="p-6 bg-[#f5f7f2] border-t border-[#d9dfda]">
                                <Link href={`/dashboard/order/${selectedEvent.order_id}`}>
                                    <button className="w-full bg-[#1d3557] text-white py-3 rounded text-sm font-black hover:bg-[#eab308] hover:text-[#111111] transition shadow-md">
                                        View Full Request &rarr;
                                    </button>
                                </Link>
                                {canCompleteOrder(selectedEvent) && (
                                    <div className="mt-3">
                                        {isConfirmingCompletion ? (
                                            <div className="space-y-3">
                                                <p className="text-sm text-[#5f665f]">Are you sure you want to mark this request as completed?</p>
                                                <div className="flex gap-3">
                                                    <button type="button" disabled={isCompleting} onClick={() => setIsConfirmingCompletion(false)} className="flex-1 bg-white border border-[#d9dfda] py-3 rounded text-sm font-bold disabled:opacity-50">Cancel</button>
                                                    <button type="button" disabled={isCompleting} onClick={handleCompleteRequest} className="flex-1 bg-[#22c55e] hover:bg-[#16a34a] text-white py-3 rounded text-sm font-black transition disabled:opacity-50">
                                                        {isCompleting ? 'Completing...' : 'Yes, Complete'}
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <button type="button" onClick={() => setIsConfirmingCompletion(true)} className="w-full bg-[#22c55e] hover:bg-[#16a34a] text-white py-3 rounded text-sm font-black transition shadow-md">Mark as Completed ✓</button>
                                        )}
                                        {completionError && <p role="alert" className="mt-3 text-sm text-red-700">{completionError}</p>}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* --- EDIT BOX MODAL --- */}
                <EditBoxModal
                    isOpen={isEditModalOpen}
                    onClose={() => setIsEditModalOpen(false)}
                    box={boxToEdit}
                    onSuccess={(updatedBox) => {
                        setAdminBoxes(adminBoxes.map(b => b.box_id === updatedBox.box_id ? updatedBox : b))
                    }}
                />

                {/* --- QR CODE MODAL --- */}
                <QrCodeModal
                    isOpen={isQrModalOpen}
                    onClose={() => setIsQrModalOpen(false)}
                    box={qrBox}
                />

            </main>
        </>
    )
}
