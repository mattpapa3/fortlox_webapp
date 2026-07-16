'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'
import AdminDashboard from './AdminDashboard'
import CustomerDashboard from './CustomerDashboard'

const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
)

export default function DashboardPage() {
    const router = useRouter()
    const [user, setUser] = useState<any>(null)
    const [role, setRole] = useState<string>('Customer')
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchUserAndRole = async () => {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) {
                router.push('/')
                return
            }
            setUser(session.user)

            const { data: profile } = await supabase
                .from('profiles')
                .select('role')
                .eq('user_id', session.user.id)
                .single()

            if (profile?.role === 'Admin') {
                setRole('Admin')
            }

            setLoading(false)
        }

        fetchUserAndRole()
    }, [router])

    if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#f5f7f2]">Loading...</div>

    if (role === 'Admin') {
        return <AdminDashboard user={user} />
    }

    return <CustomerDashboard user={user} />
}
