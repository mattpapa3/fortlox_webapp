import type { WorkingHours } from './config'
import type { LuggArrivalWindow } from './types'

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }

export function localParts(iso: string, timeZone: string) {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) throw new Error(`Invalid date-time "${iso}"`)
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date)
    const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? ''
    const hour = value('hour') === '24' ? 0 : Number(value('hour'))
    return {
        date: `${value('year')}-${value('month')}-${value('day')}`,
        weekday: WEEKDAYS[value('weekday')],
        minute: hour * 60 + Number(value('minute')),
        time: `${String(hour).padStart(2, '0')}:${value('minute')}`,
    }
}

/**
 * Fort Lox-local dates (YYYY-MM-DD) of the working days from today through `horizonDays` ahead.
 * Lugg's schedule is asked one day at a time for these (like Lugg's own day picker).
 */
export function upcomingWorkingDates(hours: WorkingHours, now = new Date(), horizonDays = 14): string[] {
    const dates: string[] = []
    for (let day = 0; day < horizonDays; day++) {
        const local = localParts(new Date(now.getTime() + day * 86400000).toISOString(), hours.timeZone)
        if (hours.days.includes(local.weekday) && !dates.includes(local.date)) dates.push(local.date)
    }
    return dates
}

/** A window qualifies only if it starts and ends on the same working day, inside working hours. */
export function isWithinWorkingHours(window: Pick<LuggArrivalWindow, 'start_at' | 'end_at'>, hours: WorkingHours) {
    if (!window.start_at || !window.end_at) return false
    const start = localParts(window.start_at, hours.timeZone)
    const end = localParts(window.end_at, hours.timeZone)
    if (new Date(window.end_at) <= new Date(window.start_at)) return false
    // A window ending exactly at midnight would show as the next day; working hours never reach that.
    if (start.date !== end.date) return false
    return hours.days.includes(start.weekday) && start.minute >= hours.startMinute && end.minute <= hours.endMinute
}

export type OfferedWindow = { id: string, startAt: string, endAt: string, label: string, date: string }

/** Lugg windows we are willing to offer: available, scheduled (not on-demand), in working hours, far enough ahead. */
export function offerableWindows(windows: LuggArrivalWindow[], hours: WorkingHours, now = new Date(), minLeadMinutes = 120): OfferedWindow[] {
    const earliest = now.getTime() + minLeadMinutes * 60000
    return windows
        .filter(window => window.available && !window.ondemand && window.start_at && window.end_at)
        .filter(window => new Date(window.start_at!).getTime() >= earliest)
        .filter(window => isWithinWorkingHours(window, hours))
        .sort((a, b) => Date.parse(a.start_at!) - Date.parse(b.start_at!))
        .map(window => ({
            id: window.id,
            startAt: window.start_at!,
            endAt: window.end_at!,
            date: localParts(window.start_at!, hours.timeZone).date,
            label: formatWindowLabel(window.start_at!, window.end_at!, hours.timeZone),
        }))
}

export function formatWindowLabel(startAt: string, endAt: string, timeZone: string) {
    const day = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(startAt))
    const time = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(iso)).replace(':00', '')
    return `${day}, ${time(startAt)} to ${time(endAt)}`
}

/** The orders table stores the Eastern date and HH:MM start, so Lugg orders appear on the existing calendar. */
export function orderSlotFromWindow(startAt: string, timeZone: string) {
    const parts = localParts(startAt, timeZone)
    return { scheduled_date: parts.date, scheduled_time: parts.time }
}
