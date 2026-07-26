import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    try {
        const body = await request.json()
        const { orderId, logistics, selectedBoxes } = body

        // 1. Update the Order Details
        const { error: orderError } = await supabaseAdmin
            .from('orders')
            .update({
                transport_method: logistics.transportMethod,
                scheduled_date: logistics.scheduledDate,
                scheduled_time: logistics.scheduledTime,
                street: logistics.transportMethod === 'Fort Lox' ? logistics.street : null,
                city: logistics.transportMethod === 'Fort Lox' ? logistics.city : null,
                state: logistics.transportMethod === 'Fort Lox' ? logistics.state : null,
                zip_code: logistics.transportMethod === 'Fort Lox' ? logistics.zip : null,
                signature_required: logistics.transportMethod === 'Fort Lox' ? logistics.signatureRequired : null,
                updated_at: new Date().toISOString()
            })
            .eq('order_id', orderId)

        if (orderError) throw new Error("Failed to update order logistics")

        // 2. Only modify boxes if this IS NOT a "New Box" order
        if (selectedBoxes && Array.isArray(selectedBoxes)) {
            // Remove existing box links
            await supabaseAdmin
                .from('order_boxes')
                .delete()
                .eq('order_id', orderId)

            // Insert the newly selected box links
            if (selectedBoxes.length > 0) {
                const orderBoxesToInsert = selectedBoxes.map((boxId: string) => ({
                    order_id: orderId,
                    box_id: boxId
                }))

                const { error: joinError } = await supabaseAdmin
                    .from('order_boxes')
                    .insert(orderBoxesToInsert)

                if (joinError) throw new Error("Failed to update order boxes")
            }
        }

        return NextResponse.json({ success: true })

    } catch (error: any) {
        console.error('Edit Order Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}