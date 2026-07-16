import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    try {
        const body = await request.json()
        const { userId, requestType, selectedBoxes, logistics } = body

        // 1. Insert the Order and get the ID back
        const { data: newOrder, error: orderError } = await supabaseAdmin
            .from('orders')
            .insert([{
                user_id: userId,
                status: 'Waiting for Approval',
                type: requestType,
                transport_method: logistics.transportMethod,
                scheduled_date: logistics.scheduledDate,
                scheduled_time: logistics.scheduledTime,
                street: logistics.street || null,
                city: logistics.city || null,
                state: logistics.state || null,
                zip_code: logistics.zip || null,
            }])
            .select('order_id')
            .single()

        if (orderError) throw orderError

        // 2. Build the Join Table Array
        const orderBoxesToInsert = selectedBoxes.map((boxId: string) => ({
            order_id: newOrder.order_id,
            box_id: boxId
        }))

        // 3. Bulk Insert into order_boxes
        const { error: joinError } = await supabaseAdmin
            .from('order_boxes')
            .insert(orderBoxesToInsert)

        if (joinError) throw new Error("Failed to insert order_boxes")

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Request Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}