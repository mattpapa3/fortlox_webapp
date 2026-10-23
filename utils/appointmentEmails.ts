import type { SupabaseClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { notifyAdminsOfAppointment } from './mobilePush'
import { buildAppointmentEmails, buildMissedAppointmentEmail, type AppointmentOrder } from './appointmentEmailTemplates'

// Only imported by server routes. Each recipient gets one attempt per submission.
export async function notifyAppointment(supabase: SupabaseClient, orderId: string) {
    await notifyAdminsOfAppointment(supabase, orderId)
    try {
        const from = process.env.RESEND_FROM_EMAIL
        if (!process.env.RESEND_API_KEY || !from) throw new Error('Missing Resend email configuration')
        const { data: order, error: orderError } = await supabase.from('orders')
            .select('order_id, user_id, type, transport_method, scheduled_date, scheduled_time').eq('order_id', orderId).single()
        if (orderError || !order) throw new Error('Could not load appointment')
        const { data: profile, error: profileError } = await supabase.from('profiles')
            .select('name, email, phone_number').eq('user_id', order.user_id).single()
        if (profileError || !profile) throw new Error('Could not load appointment customer')
        const { count, error: boxesError } = await supabase.from('order_boxes')
            .select('box_id', { count: 'exact', head: true }).eq('order_id', orderId)
        if (boxesError || count === null) throw new Error('Could not count appointment boxes')
        const templates = buildAppointmentEmails(order, profile, count)
        const adminEmail = process.env.REQUEST_NOTIFICATION_EMAIL || 'fortloxstorage@gmail.com'
        const messages = [
            { audience: 'customer', recipient: profile.email?.trim(), ...templates.customer },
            { audience: 'admin', recipient: adminEmail, ...templates.admin },
        ]
        if (!profile.email?.trim()) console.error('Appointment customer email missing', { orderId })
        const resend = new Resend(process.env.RESEND_API_KEY)
        for (const message of messages) {
            if (!message.recipient) continue
            try {
                const result = await resend.emails.send({
                    from, to: [message.recipient], replyTo: adminEmail,
                    subject: message.subject, html: message.html, text: message.text,
                }, {
                    idempotencyKey: 'appointment/' + orderId + '/' + message.audience,
                    signal: AbortSignal.timeout(10000),
                })
                if (result.error || !result.data?.id) throw new Error(result.error?.message || 'Resend did not accept email')
            } catch (error) {
                // Still attempt the other recipient; no retry is scheduled.
                console.error('Appointment email failed', { orderId, audience: message.audience, error })
            }
        }
    } catch (error) {
        // Email failures must not turn a saved/paid appointment into a failed booking.
        console.error('Appointment notification failed', { orderId, error })
    }
}

export async function notifyMissedAppointment(supabase: SupabaseClient, order: AppointmentOrder & { order_id: string; user_id: string }) {
    try {
        const from = process.env.RESEND_FROM_EMAIL
        if (!process.env.RESEND_API_KEY || !from) throw new Error('Missing Resend email configuration')
        const { data: customer, error } = await supabase.from('profiles')
            .select('name, email').eq('user_id', order.user_id).single()
        if (error || !customer?.email?.trim()) throw new Error('Customer email unavailable')
        const message = buildMissedAppointmentEmail(order, customer.name)
        const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
            from, to: [customer.email.trim()], replyTo: process.env.REQUEST_NOTIFICATION_EMAIL || 'fortloxstorage@gmail.com',
            ...message,
        }, { idempotencyKey: `missed-appointment/${order.order_id}/customer`, signal: AbortSignal.timeout(10000) })
        if (result.error || !result.data?.id) throw new Error(result.error?.message || 'Resend did not accept email')
        return true
    } catch (error) {
        console.error('Missed appointment email failed', { orderId: order.order_id, error })
        return false
    }
}
