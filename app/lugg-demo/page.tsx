import { notFound } from 'next/navigation'
import { isDemoMode } from '@/utils/lugg/config'
import LuggDemoClient from './LuggDemoClient'

export const dynamic = 'force-dynamic'

// LOCAL DEMO ONLY (LUGG_DEMO_MODE=true, sandbox keys, Stripe test mode). 404 everywhere else.
export default function LuggDemoPage() {
    if (!isDemoMode()) notFound()
    return <LuggDemoClient />
}
