import { NextResponse } from 'next/server'
import { authenticateCaller, customerIdFor, errorResponse, getLuggRuntime, luggAvailable, notAvailable } from '@/utils/lugg/runtime'

export const dynamic = 'force-dynamic'

// GET ?userId= (admins only) -> the customer's boxes, with which can be picked up or delivered now.
export async function GET(request: Request) {
    if (!luggAvailable()) return notAvailable()
    try {
        const runtime = getLuggRuntime()
        const { caller, error } = await authenticateCaller(request, runtime)
        if (error) return error
        const userId = customerIdFor(caller!, new URL(request.url).searchParams.get('userId'))
        return NextResponse.json({ boxes: await runtime.service.boxesFor(userId) })
    } catch (error) {
        return errorResponse(error)
    }
}
