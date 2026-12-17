import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { authenticateRequest } from '@/utils/requestAuthorization'
import { completeOrder } from '@/utils/completeOrder'

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

const transitions: Record<string, string[]> = {
    'Waiting for Approval': ['Scheduled', 'Cancelled'],
    Preparing: ['Ready'],
    Scheduled: ['In Transit'],
    Ready: ['In Transit'],
}

export async function PATCH(request: Request) {
    const auth = await authenticateRequest(request, db, true)
    if (auth.error) return auth.error
    const body = await request.json().catch(() => null)
    if (!body || typeof body.orderId !== 'string' || typeof body.status !== 'string' ||
        (body.signatureUrl !== undefined && typeof body.signatureUrl !== 'string')) {
        return NextResponse.json({ error: 'Invalid status update.' }, { status: 400 })
    }
    try {
        const { data: order, error } = await db.from('orders').select('*').eq('order_id', body.orderId).single()
        if (error || !order) return NextResponse.json({ error: 'Request not found.' }, { status: 404 })
        if (body.status === 'Completed') {
            await completeOrder(db, body.orderId, body.signatureUrl)
        } else {
            if (body.status === 'Scheduled' && order.type === 'Box Return' && order.fulfillment_provider === 'lugg' && !order.scheduled_date) {
                return NextResponse.json({ error: 'The customer books this Fort Lox pickup in the app. It is scheduled automatically when they book.' }, { status: 409 })
            }
            if (!transitions[order.status]?.includes(body.status) ||
                (body.status === 'In Transit' && order.transport_method !== 'Fort Lox')) {
                return NextResponse.json({ error: 'This request can no longer be moved to that status. Please refresh.' }, { status: 409 })
            }
            const { data: updated, error: updateError } = await db.from('orders')
                .update({ status: body.status, updated_at: new Date().toISOString() })
                .eq('order_id', body.orderId).eq('status', order.status).select('order_id').maybeSingle()
            if (updateError) throw updateError
            if (!updated) return NextResponse.json({ error: 'This request has changed. Please refresh.' }, { status: 409 })
        }
        return NextResponse.json({ success: true })
    } catch (error) {
        console.error('Admin order status update failed:', error)
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to update this request.' }, { status: 400 })
    }
}
