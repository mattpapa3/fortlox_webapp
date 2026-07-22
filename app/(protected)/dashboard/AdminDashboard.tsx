'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import Link from 'next/link'
import 'react-big-calendar/lib/css/react-big-calendar.css'
import { enUS } from 'date-fns/locale'
import { Calendar, dateFnsLocalizer, Views, type View } from 'react-big-calendar'
import { format, parse, startOfWeek, getDay } from 'date-fns'
import Navbar from '@/components/Navbar'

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

// Helper to convert '14:37:00' to '2:37 PM' or block windows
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

const getOrderDisplayTitle = (type: string, transportMethod: string) => {
    const titles: Record<string, Record<string, string>> = {
        'New Box': { 'Fort Lox': 'New Box Delivery', 'Customer': 'New Box Pick Up' },
        'Customer Retrieval': { 'Fort Lox': 'Fort Lox Delivery', 'Customer': 'Customer Pick Up' },
        'Fort Lox Retrieval': { 'Fort Lox': 'Fort Lox Pick Up', 'Customer': 'Customer Drop Off' },
        'Box Return': { 'Fort Lox': 'Box Return Fort Lox Pick Up', 'Customer': 'Box Return Customer Drop Off' }
    };
    return titles[type]?.[transportMethod] || type;
};

export default function AdminDashboard({ user }: { user: any }) {
    const [adminOrders, setAdminOrders] = useState<any[]>([])
    const [adminCustomers, setAdminCustomers] = useState<any[]>([])
    const [adminBoxes, setAdminBoxes] = useState<any[]>([])
    const [activeTab, setActiveTab] = useState<'Calendar' | 'Customers' | 'Inventory'>(() => {
        if (typeof window !== 'undefined') {
            const saved = sessionStorage.getItem('adminActiveTab')
            if (saved === 'Calendar' || saved === 'Customers' || saved === 'Inventory') {
                return saved
            }
        }
        return 'Calendar'
    })

    useEffect(() => {
        if (typeof window !== 'undefined') {
            sessionStorage.setItem('adminActiveTab', activeTab)
        }
    }, [activeTab])

    const [pendingOrders, setPendingOrders] = useState<any[]>([])
    const [scheduledEvents, setScheduledEvents] = useState<any[]>([])
    const [selectedEvent, setSelectedEvent] = useState<any | null>(null)
    const [loading, setLoading] = useState(true)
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

    // Rename Box States
    const [isRenameModalOpen, setIsRenameModalOpen] = useState(false)
    const [boxToRename, setBoxToRename] = useState<any>(null)
    const [newBoxName, setNewBoxName] = useState('')
    const [isRenaming, setIsRenaming] = useState(false)

    useEffect(() => {
        const scheduled = adminOrders.filter(o => o.status !== 'Waiting for Approval')

        const filteredScheduled = scheduled.filter(order => {
            const now = new Date();
            const eventStart = new Date(`${order.scheduled_date}T${order.scheduled_time || '12:00:00'}`);
            const isPast = eventStart < now;

            if (order.status === 'Cancelled') return calendarFilters.cancelled;
            if (order.status === 'Completed') return calendarFilters.completed;
            if (isPast && order.status !== 'Completed') return calendarFilters.pastDue;
            if (order.status === 'In Transit') return calendarFilters.inTransit;

            if (order.status === 'Scheduled' || order.status === 'Ready') {
                if (order.transport_method === 'Fort Lox') return calendarFilters.fortLox;
                if (order.transport_method === 'Customer') return calendarFilters.customer;
            }

            return true;
        });

        const formattedEvents = filteredScheduled.map(order => {
            const startDate = new Date(`${order.scheduled_date}T${order.scheduled_time || '12:00:00'}`)
            const endDate = new Date(startDate)
            endDate.setHours(startDate.getHours() + 3)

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

    const fetchAdminData = async () => {
        setLoading(true)
        // Fetch active orders and join the customer's profile data
        const { data: ordersData } = await supabase
            .from('orders')
            .select(`
                    *,
                    profiles ( name, email ),
                    order_boxes ( box_id )
                `)
            .in('status', ['Waiting for Approval', 'Scheduled', 'Ready', 'In Transit', 'Completed', 'Cancelled'])
            .order('updated_at', { ascending: true })


        if (ordersData) setAdminOrders(ordersData)
        const currentOrders = ordersData || [];


        // Split into Pending vs Scheduled
        const pending = currentOrders.filter(o => o.status === 'Waiting for Approval')
        const scheduled = currentOrders.filter(o => o.status !== 'Waiting for Approval')

        setPendingOrders(pending)

        // Scheduled events are now computed and set via a useEffect listening to adminOrders and calendarFilters

        // Fetch customers and join their boxes to see who is active
        const { data: customersData } = await supabase
            .from('profiles')
            .select(`
                    *,
                    boxes ( box_id )
                `)
            .eq('role', 'Customer')

        if (customersData) {
            const activeCustomers = customersData.filter((c: any) => c.boxes && c.boxes.length > 0)
            setAdminCustomers(activeCustomers)
        }

        // Fetch Inventory Boxes
        const { data: boxesData } = await supabase
            .from('boxes')
            .select('*, profiles(email)')
            .not('user_id', 'is', null)

        if (boxesData) {
            setAdminBoxes(boxesData)
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchAdminData()
    }, [supabase])

    const openRenameModal = (e: React.MouseEvent, box: any) => {
        e.preventDefault()
        setBoxToRename(box)
        setNewBoxName(box.admin_name || `${box.size} Box`)
        setIsRenameModalOpen(true)
    }

    const handleRenameSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!boxToRename) return
        setIsRenaming(true)
        try {
            const { error } = await supabase
                .from('boxes')
                .update({ admin_name: newBoxName, updated_at: new Date().toISOString() })
                .eq('box_id', boxToRename.box_id)

            if (error) throw error

            setAdminBoxes(adminBoxes.map(b =>
                b.box_id === boxToRename.box_id ? { ...b, admin_name: newBoxName } : b
            ))

            setIsRenameModalOpen(false)
        } catch (error) {
            console.error("Rename failed", error)
        } finally {
            setIsRenaming(false)
        }
    }

    const handleApprove = async (orderId: string) => {
        const { error } = await supabase
            .from('orders')
            .update({ status: 'Scheduled' })
            .eq('order_id', orderId)

        if (error) return alert("Failed to approve order.")
        fetchAdminData()
    }

    const handleReject = async (orderId: string) => {
        if (!confirm("Are you sure you want to reject this request?")) return
        const { error } = await supabase
            .from('orders')
            .update({ status: 'Cancelled' })
            .eq('order_id', orderId)

        if (error) return alert("Failed to reject order.")
        fetchAdminData()
    }

    if (loading && adminOrders.length === 0) return <div className="min-h-screen flex items-center justify-center bg-[#f5f7f2]">Loading...</div>

    const AdminOrderCard = ({ order }: { order: any }) => (
        <Link
            href={`/dashboard/order/${order.order_id}`}
            className="bg-white border border-[#d9dfda] hover:border-[#087a4c] rounded-lg p-5 shadow-sm hover:shadow-md transition block group min-w-[300px] shrink-0"
        >
            <div className="flex justify-between items-start mb-3">
                <div>
                    <h3 className="font-black text-[#111111] text-lg group-hover:text-[#087a4c] transition">{order.profiles?.name || 'Unknown Customer'}</h3>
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
                            ? "Customer Drop Off"
                            : order.transport_method === "Fort Lox"
                                ? "Fort Lox"
                                : order.transport_method
                        : order.transport_method}</span>
                </p>
                {(order.scheduled_date || order.scheduled_time) && (
                    <p className="text-[#c91e2d] text-sm font-bold">
                        {order.transport_method === "Customer" ?
                            ("Pick Up Date: " + order.scheduled_date + " @ " + formatTime(order.scheduled_time))
                            : ("Delivery Date: " + order.scheduled_date + " @ " + formatTime(order.scheduled_time))}
                    </p>
                )}
            </div>
            <div className="flex gap-2 mt-4 pt-4 border-t border-[#d9dfda]">
                <button onClick={(e) => { e.preventDefault(); handleReject(order.order_id); }} className="flex-1 bg-white border border-[#c91e2d] text-[#c91e2d] py-2 rounded text-sm font-bold hover:bg-red-50 transition">
                    Reject
                </button>
                <button onClick={(e) => { e.preventDefault(); handleApprove(order.order_id); }} className="flex-1 bg-[#087a4c] text-white py-2 rounded text-sm font-bold hover:bg-[#063f2b] transition">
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
                                className={`px-6 py-2 rounded-full font-bold text-sm transition ${activeTab === 'Calendar' ? 'bg-[#087a4c] text-white shadow' : 'text-[#5f665f] hover:text-[#111111]'}`}
                            >
                                Calendar
                            </button>
                            <button
                                onClick={() => setActiveTab('Customers')}
                                className={`px-6 py-2 rounded-full font-bold text-sm transition ${activeTab === 'Customers' ? 'bg-[#087a4c] text-white shadow' : 'text-[#5f665f] hover:text-[#111111]'}`}
                            >
                                Customers
                            </button>
                            <button
                                onClick={() => setActiveTab('Inventory')}
                                className={`px-6 py-2 rounded-full font-bold text-sm transition ${activeTab === 'Inventory' ? 'bg-[#087a4c] text-white shadow' : 'text-[#5f665f] hover:text-[#111111]'}`}
                            >
                                Inventory
                            </button>
                        </div>
                    </div>

                    {/* --- PENDING APPROVAL QUEUE --- */}
                    {pendingOrders.length > 0 && (
                        <div className="bg-white p-6 rounded-xl border border-red-200 shadow-sm">
                            <div className="text-xl font-bold text-[#c91e2d] mb-4 flex items-center gap-2">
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
                                {/* <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#111111] transition">
                                    <input type="checkbox" checked={calendarFilters.customer} onChange={(e) => setCalendarFilters(prev => ({ ...prev, customer: e.target.checked }))} className="accent-[#eab308] cursor-pointer" />
                                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-[#eab308] rounded-sm"></div> Customer Pick Up/Drop Off</div>
                                </label> */}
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
                                    onSelectEvent={(event) => setSelectedEvent(event.resource)}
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
                                        } else if (order.status === 'Scheduled' || order.status === 'Ready') {
                                            if (order.transport_method === 'Fort Lox') {
                                                backgroundColor = '#3b82f6'; // Blue
                                            } else if (order.transport_method === 'Customer') {
                                                backgroundColor = '#eab308'; // Yellow
                                                color = '#111111'; // Dark text for yellow
                                            }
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
                                    className="p-2 border border-[#d9dfda] rounded focus:outline-none focus:border-[#087a4c] w-64 text-sm"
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
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#f5f7f2]">
                                        {adminCustomers.filter(c => !customerSearchQuery || (c.name || 'Unknown').toLowerCase().includes(customerSearchQuery.toLowerCase())).map(customer => (
                                            <tr key={customer.user_id} className="hover:bg-[#f5f7f2] transition">
                                                <td className="py-4 font-bold text-[#111111]">{customer.name || 'Unknown'}</td>
                                                <td className="py-4 text-[#5f665f]">{customer.email}</td>
                                                <td className="py-4 text-[#5f665f]">{customer.phone_number || 'N/A'}</td>
                                                <td className="py-4 font-bold text-[#111111]"><span className="bg-[#f5f7f2] px-3 py-1 rounded-full border border-[#d9dfda]">{customer.boxes?.length || 0}</span></td>
                                                <td className="py-4">
                                                    <Link href={`/dashboard/customer/${customer.user_id}`} className="inline-block bg-[#eef8fb] text-[#1688c7] font-bold px-4 py-2 rounded-md border border-[#1688c7]/20 hover:bg-[#1688c7] hover:text-white transition text-sm">
                                                        View Profile
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                        {adminCustomers.filter(c => !customerSearchQuery || (c.name || 'Unknown').toLowerCase().includes(customerSearchQuery.toLowerCase())).length === 0 && (
                                            <tr>
                                                <td colSpan={5} className="py-8 text-center text-[#5f665f]">No customers found.</td>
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
                            <h2 className="text-2xl font-black text-[#111111]">Inventory ({adminBoxes.length} Boxes)</h2>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {adminBoxes.map(box => (
                                    <div key={box.box_id} className="bg-white border border-[#d9dfda] hover:border-[#087a4c] rounded-xl overflow-hidden shadow-sm hover:shadow-md transition relative group block">
                                        <Link href={`/box/${box.box_id}`} className="block h-full w-full">
                                            <div className="bg-[#f5f7f2] aspect-square flex items-center justify-center p-4">
                                                <img
                                                    src={box.size === 'Small' ? '/assets/Images/24 x 20 x 12 box.png' : '/assets/Images/36 x 24 x 16 box.png'}
                                                    alt={`${box.size} box`}
                                                    className="max-h-full object-contain group-hover:scale-105 transition-transform"
                                                />
                                            </div>
                                            <div className="p-4 border-t border-[#d9dfda]">
                                                <div className="flex justify-between items-start mb-1">
                                                    <h3 className="font-bold text-[#111111] text-lg pr-2 leading-tight">{box.admin_name || 'Unnamed Box'}</h3>
                                                    <button
                                                        onClick={(e) => openRenameModal(e, box)}
                                                        className="p-1 hover:bg-[#e6f4ea] text-[#5f665f] hover:text-[#087a4c] rounded-md opacity-0 group-hover:opacity-100 transition-opacity z-10 -mt-1 -mr-1"
                                                        title="Rename Box"
                                                    >
                                                        ✏️
                                                    </button>
                                                </div>
                                                <div className="flex flex-col gap-2 mt-3">
                                                    <span className={`px-2 py-1 text-xs font-bold rounded w-fit ${box.status === 'In Storage' ? 'bg-[#e6f4ea] text-[#087a4c]' :
                                                        box.status === 'With Customer' ? 'bg-[#eef8fb] text-[#1688c7]' :
                                                            'bg-[#f5f7f2] text-[#5f665f]'
                                                        }`}>
                                                        {box.status || 'Unknown Status'}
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
                                                </div>
                                            </div>
                                        </Link>
                                    </div>
                                ))}
                                {adminBoxes.length === 0 && (
                                    <div className="col-span-full py-12 text-center text-[#5f665f] bg-white rounded-xl border border-[#d9dfda]">
                                        No boxes found in inventory.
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
                                <button onClick={() => setSelectedEvent(null)} className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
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
                                    <span className="bg-[#e6f4ea] text-[#087a4c] px-3 py-1 rounded-full text-xs font-bold border border-[#087a4c]">
                                        {selectedEvent.status}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[#5f665f] font-medium">Signature Required</span>
                                    <span className="font-bold text-[#111111]">
                                        {selectedEvent.signature_required ? 'Yes' : 'No'}
                                    </span>
                                </div>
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
                            </div>

                            <div className="p-6 bg-[#f5f7f2] border-t border-[#d9dfda]">
                                <Link href={`/dashboard/order/${selectedEvent.order_id}`}>
                                    <button className="w-full bg-[#087a4c] text-white py-3 rounded text-sm font-black hover:bg-[#063f2b] transition shadow-md">
                                        View Full Request &rarr;
                                    </button>
                                </Link>
                            </div>
                        </div>
                    </div>
                )}

                {/* --- RENAME BOX MODAL --- */}
                {isRenameModalOpen && (
                    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                        <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-2xl font-black text-[#063f2b]">Rename Box</h3>
                                <button onClick={() => setIsRenameModalOpen(false)} className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
                            </div>

                            <form onSubmit={handleRenameSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-[#111111] font-bold mb-2">Admin Box Name</label>
                                    <input
                                        type="text"
                                        required
                                        maxLength={30}
                                        value={newBoxName}
                                        onChange={e => setNewBoxName(e.target.value)}
                                        className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#087a4c]"
                                        placeholder="e.g., Rack A1"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={isRenaming}
                                    className="w-full py-3 rounded font-black text-white bg-[#087a4c] hover:bg-[#063f2b] transition mt-2 shadow-md"
                                >
                                    {isRenaming ? 'Saving...' : 'Save Name'}
                                </button>
                            </form>
                        </div>
                    </div>
                )}

            </main>
        </>
    )
}
