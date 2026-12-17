// Shapes of the Lugg API objects this integration reads (API version 2, docs.lugg.com).
// Only the fields we use are typed; Lugg may send more.

export type LuggFare = {
    total: number
    base?: number
    labor?: number
    stops?: number
    travel_distance?: number
    billed_miles?: number
    adjustments?: { kind: string, amount: number, name?: string }[]
}

/** Lugg geocodes every stop; coordinates are [longitude, latitude]. */
export type LuggLocation = { name?: string, coordinates?: [number, number] | null }

export type LuggQuote = {
    id: string
    product: string
    travel_distance?: number
    /** Seconds, warehouse to customer. */
    travel_duration?: number
    origin?: LuggLocation
    destination?: LuggLocation
    fare_estimate: LuggFare[]
}

export type LuggArrivalWindow = {
    id: string
    available: boolean
    ondemand: boolean
    start_at: string | null
    end_at: string | null
    label?: string
}

export type LuggSchedule = {
    arrival_windows: LuggArrivalWindow[]
    product?: string
    ref?: 'origin' | 'destination'
    time_zone?: string
}

export type LuggBookingState = 'created' | 'dispatched' | 'cancelled' | 'completed'

export type LuggDispatchState =
    | 'origin_pending' | 'origin_driving' | 'origin_at' | 'origin_done'
    | 'stop_pending' | 'stop_driving' | 'stop_at' | 'stop_done'
    | 'destination_pending' | 'destination_driving' | 'destination_at' | 'destination_done'

export type LuggCrew = {
    eta?: string | null
    phone_number?: string | null
    vehicle_type?: string
    rating?: number
    /** Live crew position (sent with booking.crew_location_changed, up to every 10 seconds). Shape not yet confirmed by Lugg. */
    location?: [number, number] | { coordinates?: [number, number], latitude?: number, longitude?: number, lat?: number, lng?: number } | null
    location_recorded_at?: string | null
    heading?: number | null
    members?: { first_name?: string, avatar_url?: string }[]
}

export type LuggDispatchEvent = {
    state: LuggDispatchState
    route_position: number
    triggered_at: string
    photo_urls?: string[]
}

export type LuggBooking = {
    id: string
    hid?: string
    state: LuggBookingState
    cancellation_type?: 'cancelled' | 'failed' | 'unfulfilled' | null
    dispatch_state?: LuggDispatchState
    dispatch?: { state?: LuggDispatchState, route_position?: number, events?: LuggDispatchEvent[] } | null
    arrival_window?: LuggArrivalWindow | null
    product?: string
    crew?: LuggCrew | null
    quote?: { fare_estimate?: LuggFare[] } | null
    fare?: LuggFare | null
    photo_urls?: string[]
    metadata?: Record<string, unknown> | null
    order_number?: string | null
    share_url?: string
    updated_at?: string
}

export type LuggWebhookEvent = {
    id: string
    type: string
    triggered_at?: string
    data?: { object?: LuggBooking }
}

export type LuggItem = { dimensions: [number, number, number], weight: number }
export type LuggStop = { location: string, address2?: string, instructions?: string, floor?: number, elevator?: boolean }
