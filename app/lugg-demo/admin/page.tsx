import { notFound } from 'next/navigation'
import { isDemoMode } from '@/utils/lugg/config'
import LuggDemoAdminClient from './LuggDemoAdminClient'

export const dynamic = 'force-dynamic'

export default function LuggDemoAdminPage() {
    if (!isDemoMode()) notFound()
    return <LuggDemoAdminClient />
}
