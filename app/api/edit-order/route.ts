import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { authenticateRequest, authorizeCustomer, authorizeResource } from '@/utils/requestAuthorization'
import { editOrder } from '@/utils/editOrder'

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const body = await request.json()
        const accessError = await authorizeResource(supabaseAdmin, auth.user!, 'orders', 'order_id', body.orderId)
        if (accessError) return accessError
        if (body.userId !== undefined) {
            const customerError = await authorizeCustomer(supabaseAdmin, auth.user!, body.userId)
            if (customerError) return customerError
        }
        return editOrder(body)
    } catch {
        return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }
}
