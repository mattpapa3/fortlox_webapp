'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import PickupDeliveryFlow from '@/components/lugg/designA/PickupDeliveryFlow'

// Fort Lox pickup and delivery (design A) for signed-in customers. Opened from the dashboard
// (?mode=pickup|delivery), from "Track live" (?trip=<id>) and on return from Stripe checkout
// (?lugg_trip=<id>&lugg_checkout=success|cancelled). Off unless the delivery switch is on.

const DELIVERY_ENABLED = process.env.NEXT_PUBLIC_FORTLOX_DELIVERY_ENABLED === 'true'

const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
)

type Loaded = {
    savedAddress: { street: string, city: string, state: string, zip: string } | null
    initial: string
    mode: 'pickup' | 'delivery'
}

export default function DashboardTripPage() {
    const router = useRouter()
    const [loaded, setLoaded] = useState<Loaded | null>(null)

    useEffect(() => {
        if (!DELIVERY_ENABLED) { router.replace('/dashboard'); return }
        let cancelled = false
        ;(async () => {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) { router.replace('/login'); return }
            const { data: profile } = await supabase.from('profiles').select('name, address, city, state, zip').eq('user_id', user.id).maybeSingle()
            if (cancelled) return
            const full = profile?.address && profile.city && profile.state && profile.zip
            setLoaded({
                savedAddress: full ? { street: profile.address, city: profile.city, state: profile.state, zip: profile.zip } : null,
                initial: (profile?.name || user.email || '').trim().charAt(0).toUpperCase(),
                mode: new URLSearchParams(window.location.search).get('mode') === 'delivery' ? 'delivery' : 'pickup',
            })
        })()
        return () => { cancelled = true }
    }, [router])

    if (!loaded) return <div className="min-h-screen flex items-center justify-center text-[#5f665f]">Loading…</div>
    return <PickupDeliveryFlow savedAddress={loaded.savedAddress} customerInitial={loaded.initial} homeHref="/dashboard" initialMode={loaded.mode} />
}
