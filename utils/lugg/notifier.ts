import type { SupabaseClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { notifyUsers } from '../mobilePush'
import { noticeCopy, noticeHtml, type CustomerNoticeKind } from './notices'
import type { CustomerProfile, LuggTrip } from './store'

// One interface for every channel. Failures are logged, never thrown: a notification
// problem must not undo a paid, booked trip.

export interface SmsSender {
    send(to: string, body: string, key: string): Promise<void>
}

/** No SMS provider is chosen yet. Logs what would be sent (phone masked). Swap in Twilio etc. later. */
export const loggingSmsSender: SmsSender = {
    async send(to, body, key) {
        console.info('[lugg][sms-stub] would send SMS', { to: maskPhone(to), key, body })
    },
}

export function maskPhone(phone: string) {
    return phone.length > 4 ? `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}` : '****'
}

export interface TripNotifier {
    customer(kind: CustomerNoticeKind, trip: LuggTrip, customer: CustomerProfile | null): Promise<void>
    staff(subject: string, body: string, trip: LuggTrip): Promise<void>
}

export function createProductionNotifier(db: SupabaseClient, sms: SmsSender = loggingSmsSender): TripNotifier {
    const from = process.env.RESEND_FROM_EMAIL
    const adminEmail = process.env.REQUEST_NOTIFICATION_EMAIL || 'fortloxstorage@gmail.com'
    const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null

    async function email(to: string, subject: string, html: string, text: string, key: string) {
        if (!resend || !from) return console.error('[lugg] email skipped: Resend not configured', { key })
        try {
            const result = await resend.emails.send({ from, to: [to], replyTo: adminEmail, subject, html, text }, { idempotencyKey: key, signal: AbortSignal.timeout(10000) })
            if (result.error) throw new Error(result.error.message)
        } catch (error) {
            console.error('[lugg] email failed', { key, error })
        }
    }

    return {
        async customer(kind, trip, customer) {
            const copy = noticeCopy(kind, trip)
            const key = `lugg/${trip.id}/${kind}`
            await Promise.all([
                customer?.email ? email(customer.email, copy.subject, noticeHtml(copy), copy.text, key) : Promise.resolve(),
                notifyUsers(db, [trip.userId], key, copy.pushTitle, copy.pushBody, { kind: 'lugg_trip', tripId: trip.id, ...(trip.orderId ? { orderId: trip.orderId } : {}) }),
                customer?.phone ? sms.send(customer.phone, copy.sms, key).catch(error => console.error('[lugg] sms failed', { key, error })) : Promise.resolve(),
            ])
        },
        async staff(subject, body, trip) {
            const key = `lugg/${trip.id}/staff/${subject}`
            const { data: admins } = await db.from('profiles').select('user_id').eq('role', 'Admin')
            await Promise.all([
                email(adminEmail, `[Fort Lox] ${subject}`, `<p>${body.replace(/[<>&]/g, '')}</p>`, body, key),
                notifyUsers(db, (admins ?? []).map(admin => admin.user_id), key, subject, body, { kind: 'admin_request', ...(trip.orderId ? { orderId: trip.orderId } : {}) }),
            ])
        },
    }
}

/** Demo notifier: records every message in the demo store so the demo UI can show them. Sends nothing. */
export function createRecordingNotifier(record: (message: { channel: 'email' | 'push' | 'sms', audience: 'customer' | 'admin', to: string, subject: string, body: string }) => Promise<void>): TripNotifier {
    return {
        async customer(kind, trip, customer) {
            const copy = noticeCopy(kind, trip)
            if (customer?.email) await record({ channel: 'email', audience: 'customer', to: customer.email, subject: copy.subject, body: copy.text })
            await record({ channel: 'push', audience: 'customer', to: 'customer devices', subject: copy.pushTitle, body: copy.pushBody })
            if (customer?.phone) {
                await loggingSmsSender.send(customer.phone, copy.sms, `lugg/${trip.id}/${kind}`)
                await record({ channel: 'sms', audience: 'customer', to: `${maskPhone(customer.phone)} (stub, not sent)`, subject: 'SMS', body: copy.sms })
            }
        },
        async staff(subject, body) {
            await record({ channel: 'push', audience: 'admin', to: 'Fort Lox team phones', subject, body })
            await record({ channel: 'email', audience: 'admin', to: 'Fort Lox staff', subject, body })
        },
    }
}
