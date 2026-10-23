// All facility appointments use Eastern Time, matching the mobile app.
export function getEasternClock(now = new Date()): { date: string, time: string } {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(now)
    const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? '00'
    const hour = value('hour') === '24' ? '00' : value('hour')
    return {
        date: `${value('year')}-${value('month')}-${value('day')}`,
        time: `${hour}:${value('minute')}:${value('second')}`,
    }
}

/** An appointment is closed once Eastern Time reaches its start. */
export function isTimeSlotPast(selectedDate: string, slotTime: string, now = new Date()): boolean {
    if (!selectedDate || !slotTime) return false
    const eastern = getEasternClock(now)
    if (selectedDate > eastern.date) return false
    if (selectedDate < eastern.date) return true
    const start = slotTime.length === 5 ? `${slotTime}:00` : slotTime.slice(0, 8)
    return start <= eastern.time
}
