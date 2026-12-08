'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import LuggTripPlanner from '@/components/lugg/LuggTripPlanner'
import LuggTripStatus from '@/components/lugg/LuggTripStatus'
import type { PublicTrip } from '@/components/lugg/luggApi'
import { abandonReturnedCheckout } from '@/components/lugg/luggApi'

type DemoBox = { box_id: string, size: string, status: string, customer_name: string }
type DemoMessage = { at: string, channel: string, audience: string, to: string, subject: string, body: string }
type DemoState = {
    customer: { name: string, email: string, hasDeliveryAddOn: boolean }
    boxes: DemoBox[]
    orders: { order_id: string, type: string, status: string, scheduled_date: string, scheduled_time: string, needs_review: boolean }[]
    trips: PublicTrip[]
    messages: DemoMessage[]
}

export function DemoBanner({ view }: { view: 'customer' | 'admin' }) {
    return (
        <div className="bg-[#1d3557] text-white">
            <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div><b>Fort Lox × Lugg · local demo</b> — Lugg sandbox with a simulated crew, Stripe test mode, local demo data (no live database).</div>
                <div className="flex gap-3">
                    <Link href="/lugg-demo" className={view === 'customer' ? 'font-bold underline' : 'hover:underline'}>Customer view</Link>
                    <Link href="/lugg-demo/admin" className={view === 'admin' ? 'font-bold underline' : 'hover:underline'}>Staff view</Link>
                </div>
            </div>
        </div>
    )
}

export default function LuggDemoClient() {
    const [state, setState] = useState<DemoState | null>(null)
    const [orderType, setOrderType] = useState<'Fort Lox Retrieval' | 'Customer Retrieval'>('Fort Lox Retrieval')
    const [selected, setSelected] = useState<string[]>([])
    const [notice, setNotice] = useState<string | null>(null)

    const refresh = useCallback(async () => {
        const response = await fetch('/api/lugg/demo', { cache: 'no-store' })
        if (response.ok) setState(await response.json())
    }, [])

    useEffect(() => {
        const first = setTimeout(() => {
            refresh()
            const params = new URLSearchParams(window.location.search)
            if (params.get('lugg_checkout') === 'success') setNotice('Payment authorized. Booking your crew now — your card is charged only once Lugg confirms.')
            if (params.get('lugg_checkout') === 'cancelled') {
                setNotice('Checkout cancelled. Nothing was charged.')
                abandonReturnedCheckout('customer').then(refresh)
            }
        }, 0)
        const timer = setInterval(refresh, 4000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [refresh])

    async function demoAction(body: object) {
        await fetch('/api/lugg/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        setSelected([])
        await refresh()
    }

    if (!state) return <div className="p-8 text-[#5f665f]">Loading demo…</div>

    const eligibleStatus = orderType === 'Fort Lox Retrieval' ? 'With Customer' : 'In Storage'
    const lockedBoxes = new Set(state.orders.filter(order => !['Completed', 'Cancelled'].includes(order.status)).flatMap(order => (order as unknown as { box_ids: string[] }).box_ids ?? []))
    const eligible = state.boxes.filter(box => box.status === eligibleStatus && !lockedBoxes.has(box.box_id))

    return (
        <div className="min-h-screen bg-[#f5f7f2]">
            <DemoBanner view="customer" />
            <main className="max-w-5xl mx-auto px-4 py-8 grid gap-6 lg:grid-cols-[1fr_340px]">
                <section className="space-y-6">
                    {notice && <div className="rounded border border-[#bfdbfe] bg-[#eff6ff] p-3 text-sm text-[#1d3557]">{notice}</div>}

                    <div className="bg-white rounded-lg border border-[#d9dfda] p-5 space-y-4">
                        <h1 className="text-xl font-bold text-[#111111]">Hi {state.customer.name}, need a pickup or delivery?</h1>
                        <div className="flex gap-3">
                            {(['Fort Lox Retrieval', 'Customer Retrieval'] as const).map(type => (
                                <button key={type} type="button" onClick={() => { setOrderType(type); setSelected([]) }}
                                    className={`flex-1 p-3 rounded border font-bold ${orderType === type ? 'border-[#2563eb] bg-[#eff6ff] text-[#1d3557]' : 'border-[#d9dfda] bg-white'}`}>
                                    {type === 'Fort Lox Retrieval' ? 'Send boxes to storage' : 'Bring boxes back'}
                                </button>
                            ))}
                        </div>
                        <div>
                            <div className="font-bold text-[#111111] mb-2">Select boxes</div>
                            {eligible.length === 0 ? (
                                <div className="p-3 rounded bg-[#f5f7f2] border border-[#d9dfda] text-sm text-[#5f665f]">No boxes available for this. Try the other option, or reset the demo.</div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {eligible.map(box => (
                                        <button key={box.box_id} type="button" onClick={() => setSelected(prev => prev.includes(box.box_id) ? prev.filter(id => id !== box.box_id) : [...prev, box.box_id])}
                                            className={`p-3 rounded border text-left ${selected.includes(box.box_id) ? 'border-[#2563eb] bg-[#eff6ff]' : 'border-[#d9dfda] bg-white'}`}>
                                            <div className="font-bold text-sm">{box.customer_name}</div>
                                            <div className="text-xs text-[#5f665f]">{box.size}</div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        {selected.length > 0 && (
                            <LuggTripPlanner key={`${orderType}:${selected.join(',')}`} orderType={orderType} boxIds={selected} demoRole="customer"
                                initialAddress={{ street: '2000 NE 15th St', city: 'Fort Lauderdale', state: 'FL', zip: '33304' }}
                                onBooked={() => { setSelected([]); setNotice('Booked with your delivery add-on. No charge.'); refresh() }} />
                        )}
                    </div>

                    <div className="space-y-3">
                        <h2 className="font-bold text-[#111111]">Your trips</h2>
                        {state.trips.length === 0 && <div className="text-sm text-[#5f665f]">No trips yet.</div>}
                        {state.trips.map(trip => <LuggTripStatus key={trip.id} tripId={trip.id} demoRole="customer" />)}
                    </div>

                    <div className="bg-white rounded-lg border border-[#d9dfda] p-5">
                        <h2 className="font-bold text-[#111111] mb-2">Your boxes</h2>
                        <ul className="grid grid-cols-2 gap-2 text-sm">
                            {state.boxes.map(box => (
                                <li key={box.box_id} className="flex justify-between rounded border border-[#d9dfda] p-2">
                                    <span>{box.customer_name} <span className="text-[#5f665f]">({box.size})</span></span>
                                    <span className={box.status === 'In Storage' ? 'text-[#15803d] font-bold' : 'text-[#1d3557] font-bold'}>{box.status}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                <aside className="space-y-4">
                    <div className="bg-white rounded-lg border border-[#d9dfda] p-4 space-y-3 text-sm">
                        <div className="font-bold text-[#111111]">Demo controls</div>
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={state.customer.hasDeliveryAddOn} onChange={e => demoAction({ action: 'addon', enabled: e.target.checked })} />
                            Customer has the $25/mo delivery add-on (trips covered)
                        </label>
                        <div className="text-[#5f665f]">Test card: <b>4242 4242 4242 4242</b>, any future date, any CVC, any ZIP.</div>
                        <div className="text-[#5f665f]">A simulated Lugg crew runs each booking in about 3–4 minutes. This page polls Lugg for updates.</div>
                        <button type="button" onClick={() => demoAction({ action: 'reset' })} className="w-full py-2 rounded border border-[#d9dfda] font-bold hover:bg-[#f5f7f2]">Reset demo data</button>
                    </div>
                    <div className="bg-white rounded-lg border border-[#d9dfda] p-4">
                        <div className="font-bold text-[#111111] mb-2">Messages Fort Lox sent</div>
                        <div className="text-xs text-[#5f665f] mb-2">Recorded, not delivered. Lugg sends nothing to the customer.</div>
                        <ul className="space-y-2 max-h-[480px] overflow-y-auto">
                            {state.messages.length === 0 && <li className="text-sm text-[#5f665f]">None yet.</li>}
                            {state.messages.map((message, index) => (
                                <li key={index} className="rounded border border-[#d9dfda] p-2 text-xs">
                                    <div className="flex justify-between"><b className="uppercase">{message.channel} · {message.audience}</b><span className="text-[#5f665f]">{new Date(message.at).toLocaleTimeString()}</span></div>
                                    <div className="font-bold mt-1">{message.subject}</div>
                                    <div className="text-[#5f665f]">{message.body}</div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </aside>
            </main>
        </div>
    )
}
