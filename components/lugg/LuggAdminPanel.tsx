'use client'

import { useCallback, useEffect, useState } from 'react'
import StaffTripDetail from './staff/StaffTripDetail'
import { luggFetch, type DemoRole, type PublicTrip } from './luggApi'

type Props = { tripId?: string, orderId?: string, demoRole?: DemoRole, initialTrip?: PublicTrip }

/** Staff view of one trip on the order page: the same detail as the Pickups & deliveries board, kept live. */
export default function LuggAdminPanel({ tripId, orderId, demoRole = null, initialTrip }: Props) {
    const [trip, setTrip] = useState<PublicTrip | null>(initialTrip ?? null)
    const [error, setError] = useState<string | null>(null)
    const id = tripId ?? trip?.id

    const load = useCallback(async () => {
        try {
            const result = id
                ? await luggFetch<{ trip: PublicTrip }>(`/api/lugg/trips/${encodeURIComponent(id)}?sync=1`, { demoRole })
                : await luggFetch<{ trip: PublicTrip | null }>(`/api/lugg/trips?orderId=${encodeURIComponent(orderId!)}`, { demoRole })
            const loaded = result.trip
            if (loaded) setTrip(current => ({ ...loaded, customer: current?.customer, boxes: current?.boxes }))
        } catch (err) {
            setError((err as Error).message)
        }
    }, [id, orderId, demoRole])

    useEffect(() => {
        const first = setTimeout(load, 0)
        const timer = setInterval(load, 6000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [load])

    if (!trip) return error ? <div className="text-sm text-[#b91c1c]">{error}</div> : null
    return <div data-testid="lugg-admin-panel"><StaffTripDetail trip={trip} demoRole={demoRole} onChange={setTrip} /></div>
}
