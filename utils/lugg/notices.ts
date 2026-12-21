import type { CustomerTripNotice } from './bookingState'
import type { LuggTrip } from './store'
import { formatWindowLabel } from './schedule'
import { formatUsd } from './pricing'

// Fort Lox-branded copy for every trip moment. Lugg's own texts/emails are switched off
// (customer_notifications_enabled: false) and its tracking link is never shown.

export type CustomerNoticeKind = CustomerTripNotice | 'booking_failed'

export type NoticeCopy = { subject: string, text: string, pushTitle: string, pushBody: string, sms: string }

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!))

export function noticeCopy(kind: CustomerNoticeKind, trip: LuggTrip, timeZone = 'America/New_York'): NoticeCopy {
    const isReturn = trip.orderType === 'Box Return'
    const what = isReturn ? 'box return pickup' : trip.direction === 'to_storage' ? 'pickup' : 'delivery'
    const boxes = `${trip.boxIds.length} box${trip.boxIds.length === 1 ? '' : 'es'}`
    const was = trip.boxIds.length === 1 ? 'was' : 'were'
    const isAre = trip.boxIds.length === 1 ? 'is' : 'are'
    const one = trip.boxIds.length === 1
    const when = formatWindowLabel(trip.windowStart, trip.windowEnd, timeZone)
    const crew = trip.crewName ? `${trip.crewName}, your delivery crew,` : 'Your delivery crew'
    const eta = trip.crewEta ? ` (about ${new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(trip.crewEta))})` : ''
    switch (kind) {
        case 'booked': {
            const paid = trip.coveredByAddOn ? 'Covered by your delivery add-on.' : `Charged: ${formatUsd(trip.priceCents)}.`
            return {
                subject: `Your Fort Lox ${what} is booked`,
                text: `Your ${what} of ${boxes} is booked for ${when}. ${paid} We'll email you and send an app notification when your crew is assigned and on the way.`,
                pushTitle: `Fort Lox ${what} booked`, pushBody: `${when}. We'll let you know when your crew is on the way.`,
                sms: `Fort Lox: your ${what} is booked for ${when}.`,
            }
        }
        case 'crew_assigned':
            return {
                subject: `A crew is assigned to your Fort Lox ${what}`,
                text: `${crew} will handle your ${what} on ${when}. They may call or text you from a masked number on the day.`,
                pushTitle: 'Crew assigned', pushBody: `${crew} will handle your ${what} on ${when}.`,
                sms: `Fort Lox: a crew is assigned to your ${what} (${when}). They may call from a masked number.`,
            }
        case 'on_the_way': {
            // Deliveries are branded "Lox Box"; pickups and returns say the crew is coming to collect.
            if (trip.direction === 'to_customer') {
                const lox = one ? 'Lox Box is' : 'Lox Boxes are'
                return {
                    subject: `Your ${lox} on the way`,
                    text: `Your ${lox} on the way${eta}. ${crew} is bringing your ${boxes}.`,
                    pushTitle: `Your ${lox} on the way`, pushBody: `${crew} is bringing your ${boxes}${eta}.`,
                    sms: `Fort Lox: your ${lox} on the way${eta}.`,
                }
            }
            const lox = one ? 'Lox Box' : 'Lox Boxes'
            return {
                subject: `Your Fort Lox crew is on the way`,
                text: `${crew} is on the way to collect your ${lox} for your ${what}${eta}. Please have your ${boxes} ready.`,
                pushTitle: 'Your Fort Lox crew is on the way', pushBody: `Coming to collect your ${lox}${eta}.`,
                sms: `Fort Lox: your crew is on the way to collect your ${lox}${eta}.`,
            }
        }
        case 'completed':
            if (isReturn) return {
                subject: one ? 'Your Fort Lox box was returned' : 'Your Fort Lox boxes were returned',
                text: `We picked up your returned ${boxes}. ${one ? 'It has' : 'They have'} been removed from your plan. Thanks for storing with Fort Lox!`,
                pushTitle: 'Return complete',
                pushBody: `We picked up your returned ${boxes}.`,
                sms: `Fort Lox: we picked up your returned ${boxes}.`,
            }
            return {
                subject: trip.direction === 'to_storage' ? (one ? 'Your box is safely in Fort Lox storage' : 'Your boxes are safely in Fort Lox storage') : (one ? 'Your Fort Lox box was delivered' : 'Your Fort Lox boxes were delivered'),
                text: trip.direction === 'to_storage'
                    ? `Your ${boxes} ${was} picked up and ${isAre} on ${one ? 'its' : 'their'} way into storage. You can see ${one ? 'it' : 'them'} in your Fort Lox account.`
                    : `Your ${boxes} ${was} delivered. Thanks for using Fort Lox!`,
                pushTitle: trip.direction === 'to_storage' ? 'Pickup complete' : 'Delivery complete',
                pushBody: trip.direction === 'to_storage' ? `Your ${boxes} ${isAre} headed into storage.` : `Your ${boxes} ${was} delivered.`,
                sms: trip.direction === 'to_storage' ? `Fort Lox: your ${boxes} ${was} picked up.` : `Fort Lox: your ${boxes} ${was} delivered.`,
            }
        case 'cancelled': {
            // We cancelled it (the customer online, or Fort Lox staff).
            const money = trip.coveredByAddOn || trip.priceCents === 0 ? 'There was no charge.'
                : trip.paymentStatus === 'refunded' ? `Your ${formatUsd(trip.priceCents)} is refunded to your card (it can take 5 to 10 days to show).`
                : trip.needsReview && trip.reviewReason?.includes('refund') ? 'Our team will review your delivery refund.'
                : 'It was cancelled within 24 hours of the time, so it is not refunded. Questions? Call Fort Lox.'
            const title = `${what[0].toUpperCase() + what.slice(1)} cancelled`
            return {
                subject: `Your Fort Lox ${what} is cancelled`,
                text: `Your ${what} of ${boxes} for ${when} is cancelled. ${money}`,
                pushTitle: title, pushBody: `${when}. ${trip.paymentStatus === 'refunded' ? 'You have been refunded.' : 'Nothing else to do.'}`,
                sms: `Fort Lox: your ${what} for ${when} is cancelled.${trip.paymentStatus === 'refunded' ? ' You have been refunded.' : ''}`,
            }
        }
        case 'cancelled_by_partner':
            return {
                subject: `We need to reschedule your Fort Lox ${what}`,
                text: `Our crew could not complete your ${what} for ${when}. The Fort Lox team will contact you shortly to reschedule.`,
                pushTitle: `${what[0].toUpperCase() + what.slice(1)} needs rescheduling`, pushBody: 'The Fort Lox team will contact you shortly.',
                sms: `Fort Lox: we need to reschedule your ${what}. Our team will contact you shortly.`,
            }
        case 'booking_failed':
            if (trip.needsReview && trip.failureReason) return {
                subject: 'Your Fort Lox delivery needs attention', text: trip.failureReason,
                pushTitle: 'Delivery needs attention', pushBody: trip.failureReason, sms: trip.failureReason,
            }
            return {
                subject: `We couldn't book your Fort Lox ${what}`,
                text: `We couldn't confirm a crew for ${when}, so your card was not charged. Please choose another time in your Fort Lox account.`,
                pushTitle: 'Please pick another time', pushBody: 'We could not confirm that time. Your card was not charged.',
                sms: `Fort Lox: we couldn't confirm your ${what} time. You were not charged. Please pick another time.`,
            }
    }
}

export function noticeHtml(copy: NoticeCopy) {
    return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111"><h2 style="color:#1d3557">${escapeHtml(copy.subject)}</h2><p>${escapeHtml(copy.text)}</p><p style="color:#5f665f;font-size:13px">Fort Lox Storage · 1331 S. Dixie Hwy, Unit 5-A, Pompano Beach, FL</p></div>`
}
