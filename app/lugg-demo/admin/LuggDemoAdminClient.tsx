'use client'

import { useCallback, useEffect, useState } from 'react'
import LuggAdminPanel from '@/components/lugg/LuggAdminPanel'
import type { PublicTrip } from '@/components/lugg/luggApi'
import { DemoBanner } from '../LuggDemoClient'

type DemoOrder = { order_id: string, type: string, status: string, scheduled_date: string, scheduled_time: string, needs_review: boolean, review_reason: string | null, street: string, box_ids: string[] }

export default function LuggDemoAdminClient() {
    const [trips, setTrips] = useState<PublicTrip[] | null>(null)
    const [orders, setOrders] = useState<DemoOrder[]>([])

    const refresh = useCallback(async () => {
        const response = await fetch('/api/lugg/demo', { cache: 'no-store' })
        if (!response.ok) return
        const state = await response.json()
        setTrips(state.trips)
        setOrders(state.orders)
    }, [])

    useEffect(() => {
        const first = setTimeout(refresh, 0)
        const timer = setInterval(refresh, 5000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [refresh])

    return (
        <div className="min-h-screen bg-[#f5f7f2]">
            <DemoBanner view="admin" />
            <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
                <section className="bg-white rounded-lg border border-[#d9dfda] p-5">
                    <h1 className="text-xl font-bold text-[#111111] mb-3">Orders (calendar feed)</h1>
                    {orders.length === 0 ? <div className="text-sm text-[#5f665f]">No orders yet. Book a trip in the customer view.</div> : (
                        <table className="w-full text-sm">
                            <thead><tr className="text-left text-[#5f665f]"><th className="py-1">When (ET)</th><th>Type</th><th>Boxes</th><th>Status</th><th>Review</th></tr></thead>
                            <tbody>
                                {orders.map(order => (
                                    <tr key={order.order_id} className="border-t border-[#eef0ec]">
                                        <td className="py-2">{order.scheduled_date} {order.scheduled_time}</td>
                                        <td>{order.type === 'Fort Lox Retrieval' ? 'Fort Lox Pick Up' : 'Fort Lox Delivery'} · Lugg</td>
                                        <td>{order.box_ids.length}</td>
                                        <td><b>{order.status}</b></td>
                                        <td>{order.needs_review ? <span className="text-[#92400e] font-bold" title={order.review_reason ?? ''}>Needs review</span> : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </section>
                <section className="space-y-4">
                    <h2 className="font-bold text-[#111111]">Lugg trips</h2>
                    {trips?.length === 0 && <div className="text-sm text-[#5f665f]">No trips yet.</div>}
                    {trips?.map(trip => <LuggAdminPanel key={trip.id} tripId={trip.id} initialTrip={trip} demoRole="admin" />)}
                </section>
            </main>
        </div>
    )
}
