export type AppointmentOrder = { type: string; transport_method: string; scheduled_date: string; scheduled_time: string }
type Customer = { name: string | null; email: string | null; phone_number: string | null }

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!))

export function getAppointmentDetails(order: AppointmentOrder) {
    const returning = ['Fort Lox Retrieval', 'Box Return'].includes(order.type)
    const requestType = order.transport_method === 'Customer'
        ? (returning ? 'Drop Off' : 'Pick Up')
        : (returning ? 'Fort Lox Pick Up' : 'Delivery')
    // Dates and times are facility-local values, not UTC timestamps.
    const date = new Date(`${order.scheduled_date}T12:00:00Z`)
    const match = /^(\d{2}):(\d{2})(?::00)?$/.exec(order.scheduled_time || '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(order.scheduled_date || '') || !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== order.scheduled_date || !match || Number(match[1]) > 23 || Number(match[2]) > 59) {
        throw new Error('Invalid appointment date or time')
    }
    const minutes = Number(match[1]) * 60 + Number(match[2])
    const time = (value: number) => {
        const hours = Math.floor(value / 60) % 24
        return `${hours % 12 || 12}:${String(value % 60).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
    }
    const appointmentDate = date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    const window = `${time(minutes)} – ${time(minutes + 30)} (Eastern Time)`
    return { requestType, appointmentDate, window }
}

export function buildAppointmentEmails(order: AppointmentOrder, customer: Customer, boxCount: number) {
    const { requestType, appointmentDate, window } = getAppointmentDetails(order)
    const name = customer.name?.trim() || 'Customer'
    const email = customer.email?.trim() || 'Not provided'
    const phone = customer.phone_number?.trim() || 'Not provided'
    const wrap = (content: string) => `<div style="font-family:Arial,sans-serif;color:#1d3557;line-height:1.6;max-width:600px;margin:auto;padding:24px">${content}</div>`
    const details = `<p><strong>Date:</strong> ${escapeHtml(appointmentDate)}<br><strong>Time:</strong> ${escapeHtml(window)}</p>`
    return {
        customer: {
            subject: `Fort Lox — ${requestType} Appointment Confirmed`,
            text: `Hi ${name},\n\nYour ${requestType} appointment with Fort Lox has been confirmed!\n\nAppointment Details\nDate: ${appointmentDate}\nTime: ${window}\n\nImportant Reminder: Please arrive within your scheduled 30-minute appointment window. If you miss this window, you will need to reschedule your appointment.\n\nThank you for choosing Fort Lox!\n\nBest,\nThe Fort Lox Team`,
            html: wrap(`<p>Hi ${escapeHtml(name)},</p><p>Your <strong>${requestType} appointment</strong> with Fort Lox has been confirmed!</p><h3>Appointment Details</h3>${details}<p><strong>Important Reminder:</strong> Please arrive within your scheduled 30-minute appointment window. If you miss this window, you will need to reschedule your appointment.</p><p>Thank you for choosing Fort Lox!</p><p>Best,<br><strong>The Fort Lox Team</strong></p>`),
        },
        admin: {
            subject: `Fort Lox — New ${requestType} Appointment`,
            text: `A new ${requestType} appointment has been scheduled.\n\nCustomer Information\nName: ${name}\nEmail: ${email}\nPhone: ${phone}\n\nAppointment Details\nRequest Type: ${requestType}\nNumber of Boxes: ${boxCount}\nDate: ${appointmentDate}\nTime: ${window}\n\nPlease review the appointment and prepare accordingly.\n\nFort Lox Automated Notification`,
            html: wrap(`<p>A new <strong>${requestType} appointment</strong> has been scheduled.</p><h3>Customer Information</h3><p><strong>Name:</strong> ${escapeHtml(name)}<br><strong>Email:</strong> ${escapeHtml(email)}<br><strong>Phone:</strong> ${escapeHtml(phone)}</p><h3>Appointment Details</h3><p><strong>Request Type:</strong> ${requestType}<br><strong>Number of Boxes:</strong> ${boxCount}</p>${details}<p>Please review the appointment and prepare accordingly.</p><p><strong>Fort Lox Automated Notification</strong></p>`),
        },
    }
}

export function buildMissedAppointmentEmail(order: AppointmentOrder, customerName: string | null) {
    const { requestType, appointmentDate, window } = getAppointmentDetails(order)
    const name = customerName?.trim() || 'Customer'
    return {
        subject: `Fort Lox — ${requestType} Appointment Cancelled`,
        text: `Hi ${name},\n\nYour ${requestType} appointment on ${appointmentDate}, ${window}, has been cancelled because the scheduled 30-minute appointment window has ended.\n\nPlease sign in to Fort Lox and reschedule your appointment for a new date and time.\n\nThank you,\nThe Fort Lox Team`,
        html: `<div style="font-family:Arial,sans-serif;color:#1d3557;line-height:1.6;max-width:600px;margin:auto;padding:24px"><p>Hi ${escapeHtml(name)},</p><p>Your <strong>${requestType} appointment</strong> has been cancelled because the scheduled 30-minute appointment window has ended.</p><p><strong>Date:</strong> ${escapeHtml(appointmentDate)}<br><strong>Time:</strong> ${escapeHtml(window)}</p><p>Please sign in to Fort Lox and <strong>reschedule your appointment for a new date and time.</strong></p><p>Thank you,<br><strong>The Fort Lox Team</strong></p></div>`,
    }
}
