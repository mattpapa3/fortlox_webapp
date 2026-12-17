import { NextResponse } from 'next/server'
import { authenticateCaller, customerIdFor, errorResponse, getLuggRuntime, luggAvailable, notAvailable } from '@/utils/lugg/runtime'

export const dynamic = 'force-dynamic'

// POST { userId?, orderType, address } -> address checked by Lugg (geocode + service area), map points, drive time.
export async function POST(request: Request) {
    if (!luggAvailable()) return notAvailable()
    try {
        const runtime = getLuggRuntime()
        const { caller, error } = await authenticateCaller(request, runtime)
        if (error) return error
        const body = await request.json().catch(() => null)
        if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
        return NextResponse.json(await runtime.service.locate({ userId: customerIdFor(caller!, body.userId), orderType: body.orderType, address: body.address }))
    } catch (error) {
        return errorResponse(error)
    }
}
