import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'
import { getEasternClock } from './time'
import { isLuggSchemaReady } from './lugg/config'
import { notifyMissedAppointment } from './appointmentEmails'
import { getAppointmentDetails, type AppointmentOrder } from './appointmentEmailTemplates'
import { BOX_SIZES, countBoxesBySize } from './boxSizes'
import { buildBoxItemUpdates, getBoxPriceItems } from './boxPricing'

type Order = AppointmentOrder & { order_id: string; user_id: string; status: string }

// fulfillment_provider exists only after the Lugg migration. Keyed on LUGG_MIGRATION_APPLIED (not the
// delivery flag) so switching delivery off never exposes existing paid Lugg orders to auto-cancel.
const ORDER_COLUMNS = (): string => 'order_id, user_id, type, transport_method, scheduled_date, scheduled_time, status' + (isLuggSchemaReady() ? ', fulfillment_provider' : '')

export function withinMissedAppointmentHours(now: Date) {
    const { time } = getEasternClock(now)
    const minute = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
    return minute >= 570 && minute <= 1020 // 9:30 AM through 5:00 PM Eastern, including the final minute.
}

export function isMissedAppointment(order: Order & { fulfillment_provider?: string | null }, now: Date) {
    if (['Cancelled', 'Completed'].includes(order.status)) return false
    // Lugg trips run on Lugg's schedule and webhooks; a late crew must not auto-cancel a paid trip.
    if (order.fulfillment_provider === 'lugg') return false
    try { getAppointmentDetails(order) } catch { return false }
    const eastern = getEasternClock(now)
    const start = Date.parse(`${order.scheduled_date}T${order.scheduled_time.slice(0, 5)}:00Z`)
    const localNow = Date.parse(`${eastern.date}T${eastern.time}Z`)
    return start + 30 * 60000 <= localNow
}

async function restoreReturnSubscription(supabase: SupabaseClient, stripe: Stripe, order: Order) {
    const { data: sub, error: subError } = await supabase.from('subscriptions')
        .select('stripe_subscription_id').eq('user_id', order.user_id).single()
    if (subError || !sub?.stripe_subscription_id) throw new Error('Subscription unavailable for missed return')
    const { data: boxes, error: boxesError } = await supabase.from('boxes').select('size').eq('user_id', order.user_id)
    if (boxesError || !boxes) throw new Error('Could not count customer boxes')
    const counts = countBoxesBySize(boxes)
    const subscription = await stripe.subscriptions.retrieve(sub.stripe_subscription_id)
    await stripe.subscriptions.update(sub.stripe_subscription_id, {
        cancel_at_period_end: false,
        items: buildBoxItemUpdates(subscription.items.data, getBoxPriceItems(counts)),
        proration_behavior: 'none',
    })
    const { error } = await supabase.from('subscriptions').update({
        ...Object.fromEntries(BOX_SIZES.map(size => [size.countColumn, counts[size.key]])),
        status: 'Active', updated_at: new Date().toISOString(),
    }).eq('user_id', order.user_id)
    if (error) throw error
}

export async function cancelMissedAppointments(supabase: SupabaseClient, stripe: Stripe, now = new Date()) {
    const summary = { cancelled: 0, notified: 0, failed: 0, deferred: false }
    if (!withinMissedAppointmentHours(now)) return { ...summary, skipped: 'Outside facility hours' }
    const eastern = getEasternClock(now)
    const deadline = Date.now() + 240000
    let cursor: string | undefined
    while (true) {
        let query = supabase.from('orders')
            .select(ORDER_COLUMNS())
            .not('status', 'in', '(Cancelled,Completed)').lte('scheduled_date', eastern.date)
            .order('order_id').limit(100)
        if (cursor) query = query.gt('order_id', cursor)
        const { data, error } = await query
        if (error) throw error
        const orders = (data ?? []) as unknown as (Order & { fulfillment_provider?: string | null })[]
        for (const order of orders) {
            if (Date.now() >= deadline) return { ...summary, deferred: true }
            if (!isMissedAppointment(order, now)) continue
            const cancelledAt = new Date().toISOString()
            // Only one cron invocation can claim a given appointment. An edit or completion wins if it was saved first.
            const { data: claimed, error: claimError } = await supabase.from('orders')
                .update({ status: 'Cancelled', updated_at: cancelledAt })
                .eq('order_id', order.order_id).eq('status', order.status)
                .eq('scheduled_date', order.scheduled_date).eq('scheduled_time', order.scheduled_time)
                .select('order_id').maybeSingle()
            if (claimError) { summary.failed++; console.error('Missed appointment cancellation failed', { orderId: order.order_id, claimError }); continue }
            if (!claimed) continue
            if (order.type === 'Box Return') {
                try {
                    await restoreReturnSubscription(supabase, stripe, order)
                } catch (error) {
                    // Leave the appointment eligible for a subsequent run if billing restoration fails.
                    const { error: rollbackError } = await supabase.from('orders').update({ status: order.status })
                        .eq('order_id', order.order_id).eq('status', 'Cancelled').eq('updated_at', cancelledAt)
                    summary.failed++
                    console.error('Missed return restoration failed', { orderId: order.order_id, error, rollbackError })
                    continue
                }
            }
            summary.cancelled++
            if (await notifyMissedAppointment(supabase, order)) summary.notified++
        }
        if (orders.length < 100) break
        cursor = orders[orders.length - 1].order_id
    }
    return summary
}
