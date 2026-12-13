'use client'

import StaffTripsBoard from '@/components/lugg/staff/StaffTripsBoard'
import { DemoBanner } from '../LuggDemoClient'

// LOCAL DEMO staff view: the same Pickups & deliveries board staff get on the admin dashboard.
export default function LuggDemoAdminClient() {
    return (
        <div className="min-h-screen bg-[#f5f7f2]">
            <DemoBanner view="admin" />
            <main className="max-w-6xl mx-auto px-4 py-8">
                <StaffTripsBoard demoRole="admin" />
            </main>
        </div>
    )
}
