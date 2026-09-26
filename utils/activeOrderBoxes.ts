import { SupabaseClient } from '@supabase/supabase-js'

export const BOXES_ALREADY_IN_ACTIVE_ORDER_MESSAGE =
    'Sorry, one or more of these boxes already exist in an order/request.'

export async function findBoxesInActiveOrders(
    supabase: SupabaseClient,
    userId: string,
    boxIds: string[],
    excludeOrderId?: string
): Promise<string[]> {
    const uniqueBoxIds = [...new Set(boxIds.filter(Boolean))]
    if (!userId || uniqueBoxIds.length === 0) return []

    const { data: activeOrders, error: ordersError } = await supabase
        .from('orders')
        .select('order_id')
        .eq('user_id', userId)
        .not('status', 'in', '("Completed","Cancelled")')

    if (ordersError) throw new Error('Could not verify existing orders')

    let activeOrderIds = (activeOrders ?? []).map((order) => order.order_id)
    if (excludeOrderId) {
        activeOrderIds = activeOrderIds.filter((id) => id !== excludeOrderId)
    }
    if (activeOrderIds.length === 0) return []

    const { data: orderBoxes, error: boxesError } = await supabase
        .from('order_boxes')
        .select('box_id')
        .in('order_id', activeOrderIds)
        .in('box_id', uniqueBoxIds)

    if (boxesError) throw new Error('Could not verify boxes on existing orders')

    return [...new Set((orderBoxes ?? []).map((row) => row.box_id).filter(Boolean))]
}
