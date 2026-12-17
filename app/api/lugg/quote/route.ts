import { NextResponse } from 'next/server'
import { newBoxSizes } from '@/utils/lugg/newBoxDelivery'
import { authenticateCaller, customerIdFor, errorResponse, getLuggRuntime, luggAvailable, notAvailable } from '@/utils/lugg/runtime'

export const dynamic = 'force-dynamic'

// POST { userId?, orderType, boxIds, address } -> live Lugg price (with markup) + bookable windows + signed quote
export async function POST(request: Request) {
    if (!luggAvailable()) return notAvailable()
    try {
        const runtime = getLuggRuntime()
        const { caller, error } = await authenticateCaller(request, runtime)
        if (error) return error
        const body = await request.json().catch(() => null)
        if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
        if (body.returnWizard === true) {
            if (runtime.mode === 'demo') return notAvailable()
            return NextResponse.json(await runtime.service.quoteReturn(caller!.userId, body.orderType, body.boxIds, body.address))
        }
        if (body.orderType === 'New Box') {
            if (runtime.mode === 'demo') return notAvailable()
            return NextResponse.json(await runtime.service.quoteNewBoxes(caller!.userId, newBoxSizes(body.counts), body.address))
        }
        const result = await runtime.service.quote({
            userId: customerIdFor(caller!, body.userId),
            orderType: body.orderType,
            boxIds: body.boxIds,
            address: body.address,
        })
        return NextResponse.json(result)
    } catch (error) {
        return errorResponse(error)
    }
}
