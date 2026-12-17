// When the warehouse team is needed, worked out from how Lugg schedules a trip.
//
// The arrival window the customer picks is anchored to the CUSTOMER's stop (Lugg `ref`: origin for
// pickups, destination for deliveries), so it is always "crew at the customer's door".
// - Delivery (to_customer): the crew collects at storage first, so the boxes must be ready before
//   the window: window start - drive time - LOAD_MINUTES - SAFETY_MINUTES.
// - Pickup (to_storage): the crew loads at the customer inside the window, then drives to storage:
//   expected at storage between window start and window end, plus LOAD_MINUTES and the drive time.
// The drive time is Lugg's own estimate from the quote (route duration). Live ETAs come later
// from Lugg's booking updates (crew.eta) and replace these estimates on the staff screens.

export const LOAD_MINUTES = 15
export const SAFETY_MINUTES = 15
export const DEFAULT_DRIVE_MINUTES = 30

type TripTimes = { direction: 'to_storage' | 'to_customer', windowStart: string, windowEnd: string, driveMinutes?: number | null }

export type WarehouseTiming =
    | { kind: 'ready_by', at: string }
    | { kind: 'arrives', from: string, to: string }

const shift = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60000).toISOString()

export function warehouseTiming(trip: TripTimes): WarehouseTiming {
    const drive = trip.driveMinutes != null && trip.driveMinutes >= 0 ? trip.driveMinutes : DEFAULT_DRIVE_MINUTES
    if (trip.direction === 'to_customer') return { kind: 'ready_by', at: shift(trip.windowStart, -(drive + LOAD_MINUTES + SAFETY_MINUTES)) }
    return { kind: 'arrives', from: shift(trip.windowStart, LOAD_MINUTES + drive), to: shift(trip.windowEnd, LOAD_MINUTES + drive) }
}

const clock = (iso: string, timeZone: string) =>
    new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

/** "Have the boxes ready at storage by 8:15 AM" / "Crew expected at storage about 9:45 to 10:45 AM" */
export function warehouseTimingText(trip: TripTimes, timeZone = 'America/New_York') {
    const timing = warehouseTiming(trip)
    if (timing.kind === 'ready_by') return `Have the boxes ready at storage by ${clock(timing.at, timeZone)}`
    const a = clock(timing.from, timeZone), b = clock(timing.to, timeZone)
    return `Crew expected at storage about ${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`
}
