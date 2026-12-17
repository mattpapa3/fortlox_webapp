import type { BookingSummary, CrewLocation, GeoPoint, TripNotice, TripPhase } from './bookingState'
import type { LuggOrderType, TripAddress, TripDirection } from './trip'

export type TripStatus =
    | 'pending_payment' // checkout opened, card not yet authorized
    | 'booking'         // claimed by one server process that is talking to Lugg right now
    | 'cancelling'      // Fort Lox cancel in progress (claimed before calling Lugg)
    | 'booked'          // Lugg accepted; order exists; payment captured (or covered by add-on)
    | 'completed'
    | 'cancelled'
    | 'failed'          // Lugg refused or something broke before booking; hold released

export type PaymentStatus = 'none' | 'pending' | 'authorized' | 'captured' | 'released' | 'refunded' | 'capture_failed'

export type LuggTrip = {
    id: string
    userId: string
    orderId: string | null
    orderType: LuggOrderType
    direction: TripDirection
    boxIds: string[]
    address: TripAddress
    product: string
    quoteId: string
    fareLowCents: number
    fareHighCents: number
    priceCents: number
    coveredByAddOn: boolean
    arrivalRef: 'origin' | 'destination'
    windowId: string
    windowStart: string
    windowEnd: string
    status: TripStatus
    failureReason: string | null
    paymentStatus: PaymentStatus
    stripeSessionId: string | null
    paymentIntentId: string | null
    luggBookingId: string | null
    luggHid: string | null
    luggState: BookingSummary['luggState'] | null
    dispatchState: string | null
    phase: TripPhase | null
    progress: number
    crewName: string | null
    crewPhone: string | null
    crewEta: string | null
    /** Last crew position Lugg reported (null until the crew shares it). */
    crewLocation: CrewLocation | null
    vehicleType: string | null
    finalFareCents: number | null
    proofPhotoUrls: string[]
    /** Geocoded by Lugg at quote time, for the map. */
    customerPoint: GeoPoint | null
    warehousePoint: GeoPoint | null
    /** Lugg's drive time between the two stops, in minutes. */
    driveMinutes: number | null
    /** Customer's 1-5 star rating of the crew, after completion. */
    rating: number | null
    ratingTags: string[]
    ratedAt: string | null
    noticesSent: TripNotice[]
    needsReview: boolean
    reviewReason: string | null
    /** Hook for the later recurring-pickup phase: trips generated from a plan will carry its id. */
    recurringPlanId: string | null
    createdAt: string
    updatedAt: string
}

export type CustomerProfile = {
    userId: string
    name: string | null
    email: string | null
    phone: string | null
    stripeCustomerId: string | null
    hasDeliveryAddOn: boolean
}

export type StoredBox = { box_id: string, size: string, status: string, customer_name?: string | null }

export type NewLuggOrder = {
    userId: string
    orderType: LuggOrderType | 'New Box'
    boxIds: string[]
    address: TripAddress
    scheduledDate: string
    scheduledTime: string
}

export interface LuggStore {
    readonly kind: 'supabase' | 'demo'
    // Trips
    createTrip(trip: LuggTrip): Promise<LuggTrip>
    getTrip(id: string): Promise<LuggTrip | null>
    findTripByBookingId(bookingId: string): Promise<LuggTrip | null>
    findTripByOrderId(orderId: string): Promise<LuggTrip | null>
    listTrips(limit?: number): Promise<LuggTrip[]>
    /** A customer's own trips, newest first. */
    listTripsForUser(userId: string, limit?: number): Promise<LuggTrip[]>
    /** Compare-and-set: applies only when the trip's status is one of `onlyIfStatus` (if given). */
    updateTrip(id: string, patch: Partial<LuggTrip>, onlyIfStatus?: TripStatus[]): Promise<LuggTrip | null>
    /** Applies a Lugg snapshot only if it is not older than what is stored (progress <= given). */
    updateTripIfNewer(id: string, patch: Partial<LuggTrip>, progress: number): Promise<LuggTrip | null>
    /** Saves a rating only if the trip is completed and not rated yet (two taps cannot both win). */
    rateTrip(id: string, patch: Pick<LuggTrip, 'rating' | 'ratingTags' | 'ratedAt'>): Promise<LuggTrip | null>
    /** Atomically records that a customer notice was sent. Returns the trip only for the first caller. */
    claimNotice(id: string, notice: LuggTrip['noticesSent'][number]): Promise<LuggTrip | null>
    /** Trips the reconcile job looks at: stuck mid-booking, or booked and waiting on Lugg updates. */
    listTripsToReconcile(limit?: number): Promise<LuggTrip[]>
    // Webhook idempotency
    claimWebhookEvent(eventId: string): Promise<boolean>
    releaseWebhookEvent(eventId: string): Promise<void>
    // Customer data (read)
    getCustomer(userId: string): Promise<CustomerProfile | null>
    getCustomerBoxes(userId: string, boxIds: string[]): Promise<StoredBox[]>
    /** All of a customer's boxes (read only), for the "which boxes" step. */
    listCustomerBoxes(userId: string): Promise<StoredBox[]>
    /** Boxes in another open request. Returns waiting for the customer to book a Fort Lox pickup don't count. */
    boxesInActiveOrders(userId: string, boxIds: string[]): Promise<string[]>
    /** Box Returns the customer chose Fort Lox (Lugg) for and has not booked yet: Box Return, provider lugg, no date. */
    pendingLuggReturns(userId: string): Promise<{ orderId: string, boxIds: string[] }[]>
    /** Pending Lugg returns (any customer) started before `createdBeforeIso` and not yet flagged for staff. */
    staleLuggReturns(createdBeforeIso: string): Promise<{ orderId: string, userId: string }[]>
    /** Boxes already in another trip, created since `sinceIso`, that is still being paid for or booked. */
    boxesInOpenTrips(userId: string, boxIds: string[], sinceIso: string, excludeTripId?: string): Promise<string[]>
    // Orders (write)
    createOrder(order: NewLuggOrder): Promise<string>
    /** Books a pending Lugg Box Return: sets its date, time and address and marks it Scheduled. False if no longer pending. */
    scheduleReturnOrder(orderId: string, details: Omit<NewLuggOrder, 'userId' | 'orderType' | 'boxIds'>): Promise<boolean>
    /** The Lugg booking for a return fell through: back to waiting for the customer to book. */
    reopenReturnOrder(orderId: string): Promise<void>
    deleteOrder(orderId: string): Promise<void>
    getOrderStatus(orderId: string): Promise<string | null>
    setOrderStatus(orderId: string, to: string, fromAny: string[]): Promise<boolean>
    completeOrderWithPartnerProof(orderId: string, proofPhotoUrls: string[]): Promise<void>
    flagOrderForReview(orderId: string, reason: string): Promise<void>
    clearOrderReview(orderId: string): Promise<void>
}

export function newTripDefaults(): Pick<LuggTrip,
    'orderId' | 'status' | 'failureReason' | 'paymentStatus' | 'stripeSessionId' | 'paymentIntentId' | 'luggBookingId' | 'luggHid' |
    'luggState' | 'dispatchState' | 'phase' | 'progress' | 'crewName' | 'crewPhone' | 'crewEta' | 'vehicleType' | 'finalFareCents' |
    'proofPhotoUrls' | 'noticesSent' | 'needsReview' | 'reviewReason' | 'recurringPlanId' | 'crewLocation' | 'rating' | 'ratingTags' | 'ratedAt' |
    'customerPoint' | 'warehousePoint' | 'driveMinutes'> {
    return {
        orderId: null, status: 'pending_payment', failureReason: null, paymentStatus: 'none', stripeSessionId: null, paymentIntentId: null,
        luggBookingId: null, luggHid: null, luggState: null, dispatchState: null, phase: null, progress: -1, crewName: null, crewPhone: null,
        crewEta: null, vehicleType: null, finalFareCents: null, proofPhotoUrls: [], noticesSent: [], needsReview: false, reviewReason: null,
        recurringPlanId: null, crewLocation: null, rating: null, ratingTags: [], ratedAt: null,
        customerPoint: null, warehousePoint: null, driveMinutes: null,
    }
}

/** The crew's position is shown only while they are heading to, or at, the customer's door. */
const LIVE_LOCATION_PHASES = ['on_the_way', 'arrived']

/** Proof photos go through our own server, so the browser never sees the partner's URLs. */
export function proofPhotoPath(tripId: string, index: number) {
    return `/api/lugg/trips/${encodeURIComponent(tripId)}/photo?n=${index}`
}

/** What the browser/app may see. Never includes payment intent ids or Lugg's tracking URL. */
export function publicTrip(trip: LuggTrip) {
    return {
        id: trip.id,
        orderId: trip.orderId,
        orderType: trip.orderType,
        direction: trip.direction,
        boxCount: trip.boxIds.length,
        boxIds: trip.boxIds,
        address: trip.address,
        product: trip.product,
        priceCents: trip.priceCents,
        coveredByAddOn: trip.coveredByAddOn,
        windowStart: trip.windowStart,
        windowEnd: trip.windowEnd,
        status: trip.status,
        failureReason: trip.failureReason,
        paymentStatus: trip.paymentStatus,
        confirmationCode: trip.luggHid,
        phase: trip.phase,
        crewName: trip.crewName,
        crewPhone: trip.crewPhone,
        crewEta: trip.crewEta,
        crewLocation: trip.status === 'booked' && LIVE_LOCATION_PHASES.includes(trip.phase ?? '') ? trip.crewLocation ?? null : null,
        vehicleType: trip.vehicleType,
        proofPhotos: (trip.proofPhotoUrls ?? []).map((_, index) => proofPhotoPath(trip.id, index)),
        customerPoint: trip.customerPoint ?? null,
        warehousePoint: trip.warehousePoint ?? null,
        driveMinutes: trip.driveMinutes ?? null,
        rating: trip.rating ?? null,
        ratingTags: trip.ratingTags ?? [],
        updatedAt: trip.updatedAt,
    }
}

/** Staff view adds partner cost, review flags and ids useful for support. */
export function adminTrip(trip: LuggTrip) {
    return {
        ...publicTrip(trip),
        userId: trip.userId,
        fareLowCents: trip.fareLowCents,
        fareHighCents: trip.fareHighCents,
        finalFareCents: trip.finalFareCents,
        proofPhotoUrls: trip.proofPhotoUrls,
        luggBookingId: trip.luggBookingId,
        luggState: trip.luggState,
        dispatchState: trip.dispatchState,
        needsReview: trip.needsReview,
        reviewReason: trip.reviewReason,
        noticesSent: trip.noticesSent,
        createdAt: trip.createdAt,
    }
}
