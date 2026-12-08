import type { SupabaseClient } from '@supabase/supabase-js'
import { getAppointmentDetails } from './appointmentEmailTemplates'
import { getEasternClock } from './time'

type Device = { token: string; user_id: string }
const headers = () => ({ 'Content-Type': 'application/json', ...(process.env.EXPO_PUSH_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_PUSH_ACCESS_TOKEN}` } : {}) })

async function sendEvent(db: SupabaseClient, key: string, devices: Device[], title: string, body: string, data: Record<string, string>) {
    if (!devices.length) return
    const errors: string[] = []
    try {
        for (let offset = 0; offset < devices.length; offset += 100) {
            const batch = devices.slice(offset, offset + 100)
            const response = await fetch('https://exp.host/--/api/v2/push/send', {
                method: 'POST', headers: headers(), signal: AbortSignal.timeout(10000),
                body: JSON.stringify(batch.map(device => ({ to: device.token, sound: 'default', channelId: 'appointments', title, body, data }))),
            })
            if (!response.ok) throw new Error(`Expo push HTTP ${response.status}`)
            const result = await response.json()
            if (!Array.isArray(result.data) || result.data.length !== batch.length) throw new Error('Invalid Expo push response')
            for (let i = 0; i < result.data.length; i++) {
                const ticket = result.data[i]
                if (ticket.status !== 'ok') {
                    errors.push(ticket.details?.error || ticket.message || 'Expo push rejected')
                    if (ticket.details?.error === 'DeviceNotRegistered') {
                        await db.from('mobile_push_devices').delete().eq('token', batch[i].token).eq('user_id', batch[i].user_id)
                    }
                }
            }
        }
    } catch (error) { errors.push(error instanceof Error ? error.message : 'Push failed') }
    if (errors.length) console.error('Mobile push attempt failed', { key, errors })
}

/** Push to every registered device of the given users. Never throws. */
export async function notifyUsers(db: SupabaseClient, userIds: string[], key: string, title: string, body: string, data: Record<string, string>) {
    try {
        if (!userIds.length) return
        const { data: devices, error } = await db.from('mobile_push_devices').select('token, user_id').in('user_id', userIds)
        if (error) throw error
        await sendEvent(db, key, devices ?? [], title, body, data)
    } catch (error) { console.error('Mobile push failed', { key, error }) }
}

export async function notifyAdminsOfAppointment(db: SupabaseClient, orderId: string) {
    try {
        const { data: admins, error: adminError } = await db.from('profiles').select('user_id').eq('role', 'Admin')
        if (adminError) throw adminError
        if (!admins?.length) return
        const { data: devices, error: deviceError } = await db.from('mobile_push_devices').select('token, user_id').in('user_id', admins.map(admin => admin.user_id))
        if (deviceError) throw deviceError
        if (!devices?.length) return
        const { data: order, error } = await db.from('orders').select('*').eq('order_id', orderId).single()
        if (error || !order) throw new Error('Appointment unavailable for admin push')
        const { requestType, appointmentDate, window } = getAppointmentDetails(order)
        await sendEvent(db, `new-appointment/${orderId}`, devices, `New ${requestType} Request`, `${appointmentDate}, ${window}. Open Fort Lox to review.`, { kind: 'admin_request', orderId })
    } catch (error) { console.error('Admin appointment push failed', { orderId, error }) }
}

export function reminderDue(order: { scheduled_date: string; scheduled_time: string }, now: Date) {
    const eastern = getEasternClock(now)
    if (order.scheduled_date !== eastern.date || !/^\d{2}:\d{2}(?::00)?$/.test(order.scheduled_time || '')) return false
    const millisecondsUntilStart = Date.parse(`${order.scheduled_date}T${order.scheduled_time.slice(0, 5)}:00Z`) - Date.parse(`${eastern.date}T${eastern.time}Z`)
    // One five-minute cron window: from 60 minutes before the appointment up to (not including) 55 minutes before.
    return millisecondsUntilStart > 55 * 60000 && millisecondsUntilStart <= 60 * 60000
}

export async function sendCustomerReminders(db: SupabaseClient, now = new Date()) {
    const date = getEasternClock(now).date
    let cursor: string | undefined
    let eligible = 0
    while (true) {
        let query = db.from('orders').select('*').eq('scheduled_date', date)
            .in('status', ['Waiting for Approval', 'Scheduled', 'Ready']).order('order_id').limit(100)
        if (cursor) query = query.gt('order_id', cursor)
        const { data: orders, error } = await query
        if (error) throw error
        for (const order of orders ?? []) {
            if (!reminderDue(order, now)) continue
            const { data: devices, error: deviceError } = await db.from('mobile_push_devices').select('token, user_id').eq('user_id', order.user_id)
            if (deviceError) throw deviceError
            if (!devices?.length) continue
            // Recheck after loading devices so a saved cancellation/reschedule is respected.
            const { data: current, error: currentError } = await db.from('orders').select('*').eq('order_id', order.order_id).single()
            if (currentError) throw currentError
            if (!current || !['Waiting for Approval', 'Scheduled', 'Ready'].includes(current.status) || !reminderDue(current, now)) continue
            const { requestType, window } = getAppointmentDetails(current)
            await sendEvent(db, `reminder/${current.order_id}/${current.scheduled_date}/${current.scheduled_time}`, devices,
                `Upcoming ${requestType} Appointment`, `Your Fort Lox appointment is at ${window}. Please arrive within your 30-minute window.`,
                { kind: 'customer_reminder', userId: current.user_id, orderId: current.order_id })
            eligible++
        }
        if (!orders || orders.length < 100) break
        cursor = orders[orders.length - 1].order_id
    }
    return { eligible }
}

