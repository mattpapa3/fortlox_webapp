import { NextResponse } from 'next/server'
import { isDemoMode } from '@/utils/lugg/config'
import { getLuggRuntime } from '@/utils/lugg/runtime'
import { adminTrip } from '@/utils/lugg/store'

export const dynamic = 'force-dynamic'

// LOCAL DEMO ONLY: inspect and reset the file-backed demo data. 404 everywhere else.

export async function GET() {
    if (!isDemoMode()) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const state = await getLuggRuntime().demoStore!.state()
    return NextResponse.json({ ...state, trips: state.trips.map(adminTrip), webhookEvents: state.webhookEvents.length })
}

export async function POST(request: Request) {
    if (!isDemoMode()) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const body = await request.json().catch(() => ({}))
    const demo = getLuggRuntime().demoStore!
    if (body.action === 'reset') await demo.reset()
    else if (body.action === 'addon') await demo.setAddOn(body.enabled === true)
    else return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    return NextResponse.json({ ok: true })
}
