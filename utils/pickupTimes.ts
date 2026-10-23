// Half-hour appointments during facility hours; the final slot ends at 5 PM.
export const PICKUP_TIME_SLOTS = Array.from({ length: 16 }, (_, index) => {
    const minutes = 9 * 60 + index * 30
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
})

export function formatPickupTime(time: string): string {
    if (!time) return ''
    const [hour, minute] = time.split(':')
    if (!hour || !minute) return time
    const hours = Number(hour)
    return `${hours % 12 || 12}:${minute} ${hours >= 12 ? 'PM' : 'AM'}`
}

export function getAppointmentWindowNotice(action: 'pick up' | 'drop off'): string {
    return `* If you do not ${action} your boxes during your scheduled 30-minute window, your appointment will be cancelled and you will need to reschedule.`
}
