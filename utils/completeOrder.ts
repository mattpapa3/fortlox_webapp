import type { SupabaseClient } from '@supabase/supabase-js'
import { remainingSubscriptionCounts } from './boxSizes'

type CompletionOrder = {
    order_id: string
    user_id: string
    type: string
    status: string
    transport_method: string
    image_url?: string | null
    signature_required?: boolean
    signature_url?: string | null
}

export function canCompleteOrder(order: CompletionOrder, partnerCompletion = false): boolean {
    // Lugg can finish a job before every intermediate webhook arrives, so a Lugg
    // completion may come straight from Scheduled.
    if (partnerCompletion) return ['Scheduled', 'In Transit'].includes(order.status)
    return order.status === 'In Transit' ||
        (order.transport_method === 'Customer' && ['Scheduled', 'Ready'].includes(order.status))
}

export type CompleteOrderOptions = {
    /** Set only by the Lugg integration: Lugg's completion photos replace the staff photo/signature check. */
    partnerProofPhotoUrls?: string[]
}

export async function completeOrder(supabase: SupabaseClient, orderId: string, signatureUrl?: string, options: CompleteOrderOptions = {}) {
    // Refresh before completing so a stale preview cannot repeat a completed return.
    const { data: order, error: orderError } = await supabase.from('orders').select('*').eq('order_id', orderId).single()
    if (orderError || !order) throw new Error('Could not load this request.')
    if (order.status === 'Completed') return
    const partnerCompletion = options.partnerProofPhotoUrls !== undefined && order.fulfillment_provider === 'lugg'
    if (!canCompleteOrder(order, partnerCompletion)) throw new Error('This request is not ready to be completed.')
    if (order.transport_method !== 'Customer' && !partnerCompletion) {
        if (!order.image_url) throw new Error('Open the full request to add the required delivery photo.')
        if (order.signature_required && !order.signature_url && !signatureUrl) {
            throw new Error('Open the full request to collect the required signature.')
        }
    }

    const { data: linkedBoxes, error: boxesError } = await supabase.from('order_boxes').select('boxes (*)').eq('order_id', orderId)
    if (boxesError) throw new Error('Could not load the boxes for this request.')
    const boxes = (linkedBoxes ?? []).map(link => link.boxes).flat().filter(Boolean)
    const boxIds = boxes.map(box => box.box_id)

    if (boxIds.length > 0) {
        if (order.type === 'Fort Lox Retrieval') {
            const { error } = await supabase.from('boxes').update({ status: 'In Storage' }).in('box_id', boxIds)
            if (error) throw error
        } else if (order.type === 'Box Return') {
            const { data: subscription, error: fetchError } = await supabase.from('subscriptions')
                .select('number_of_small_boxes, number_of_medium_boxes, number_of_large_boxes, number_of_extra_large_boxes, delivery_add_on')
                .eq('user_id', order.user_id).single()
            if (fetchError || !subscription) throw new Error('Could not find subscription to update.')

            const remaining = remainingSubscriptionCounts(subscription, boxes)
            const { error: itemsError } = await supabase.from('items').delete().in('box_id', boxIds)
            if (itemsError) throw itemsError
            const { error: recycleError } = await supabase.from('boxes').update({
                user_id: null, subscription_id: null, customer_name: null, status: 'Empty_Inventory', updated_at: new Date().toISOString(),
            }).in('box_id', boxIds)
            if (recycleError) throw recycleError
            const { error: subscriptionError } = await supabase.from('subscriptions').update({
                ...remaining,
                delivery_add_on: Object.values(remaining).every(quantity => quantity === 0) ? false : subscription.delivery_add_on,
            }).eq('user_id', order.user_id)
            if (subscriptionError) throw subscriptionError
        } else {
            const { error } = await supabase.from('boxes').update({ status: 'With Customer', warehouse_storage: '' }).in('box_id', boxIds)
            if (error) throw error
        }
    }

    const partnerPhoto = partnerCompletion && !order.image_url ? options.partnerProofPhotoUrls?.[0] : undefined
    const { error } = await supabase.from('orders').update({
        status: 'Completed', updated_at: new Date().toISOString(),
        ...(signatureUrl ? { signature_url: signatureUrl } : {}),
        ...(partnerPhoto ? { image_url: partnerPhoto } : {}),
    }).eq('order_id', orderId)
    if (error) throw error
}
