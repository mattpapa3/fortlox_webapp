import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { CustomerProfile, LuggStore, LuggTrip, NewLuggOrder, StoredBox, TripStatus } from './store'

// LOCAL DEMO ONLY. A JSON file stands in for Supabase so the demo never touches the live
// database. Guarded by isDemoMode(); the file lives in .lugg-demo/ (git-ignored).

export const DEMO_CUSTOMER_ID = 'demo-customer'
export const DEMO_ADMIN_ID = 'demo-admin'

export type DemoOrder = {
    order_id: string
    user_id: string
    type: string
    status: string
    transport_method: 'Fort Lox' | 'Customer'
    fulfillment_provider: 'lugg' | null
    scheduled_date: string | null
    scheduled_time: string | null
    street: string
    city: string
    state: string
    zip_code: string
    box_ids: string[]
    image_url: string | null
    needs_review: boolean
    review_reason: string | null
    created_at: string
    updated_at: string
}

export type DemoMessage = { at: string, channel: 'email' | 'push' | 'sms', audience: 'customer' | 'admin', to: string, subject: string, body: string }

type DemoBox = StoredBox & { user_id: string }

export type DemoState = {
    customer: CustomerProfile
    boxes: DemoBox[]
    orders: DemoOrder[]
    trips: LuggTrip[]
    webhookEvents: string[]
    messages: DemoMessage[]
}

function seed(): DemoState {
    return {
        customer: {
            userId: DEMO_CUSTOMER_ID, name: 'Demo Customer', email: 'demo.customer@example.com', phone: '+15555550123',
            stripeCustomerId: null, hasDeliveryAddOn: false,
        },
        boxes: [
            { box_id: 'demo-box-1', user_id: DEMO_CUSTOMER_ID, size: 'Medium', status: 'With Customer', customer_name: 'Winter clothes' },
            { box_id: 'demo-box-2', user_id: DEMO_CUSTOMER_ID, size: 'Large', status: 'With Customer', customer_name: 'Camping gear' },
            { box_id: 'demo-box-3', user_id: DEMO_CUSTOMER_ID, size: 'Small', status: 'In Storage', customer_name: 'Documents' },
            { box_id: 'demo-box-4', user_id: DEMO_CUSTOMER_ID, size: 'Extra Large', status: 'In Storage', customer_name: 'Holiday decorations' },
            { box_id: 'demo-box-5', user_id: DEMO_CUSTOMER_ID, size: 'Large', status: 'With Customer', customer_name: 'Kitchen extras' },
            { box_id: 'demo-box-6', user_id: DEMO_CUSTOMER_ID, size: 'Small', status: 'With Customer', customer_name: 'Books' },
            { box_id: 'demo-box-7', user_id: DEMO_CUSTOMER_ID, size: 'Medium', status: 'In Storage', customer_name: 'Summer clothes' },
        ],
        orders: [], trips: [], webhookEvents: [], messages: [],
    }
}

const ACTIVE_ORDER = (order: DemoOrder) => !['Completed', 'Cancelled'].includes(order.status)
/** A Box Return the customer chose Fort Lox (Lugg) for and has not booked yet. */
const PENDING_LUGG_RETURN = (order: DemoOrder) => order.type === 'Box Return' && order.fulfillment_provider === 'lugg' && !order.scheduled_date && ACTIVE_ORDER(order)

export function createDemoStore(file = path.join(process.cwd(), '.lugg-demo', 'store.json'), clock: () => Date = () => new Date()) {
    let queue: Promise<unknown> = Promise.resolve()

    async function read(): Promise<DemoState> {
        try {
            return JSON.parse(await fs.readFile(file, 'utf8'))
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return seed()
            throw error
        }
    }

    async function write(state: DemoState) {
        await fs.mkdir(path.dirname(file), { recursive: true })
        const temp = `${file}.${process.pid}.tmp`
        await fs.writeFile(temp, JSON.stringify(state, null, 2))
        await fs.rename(temp, file)
    }

    /** Serializes every read-modify-write so concurrent requests cannot lose updates. */
    function mutate<T>(fn: (state: DemoState) => T | Promise<T>): Promise<T> {
        const run = queue.then(async () => {
            const state = await read()
            const result = await fn(state)
            await write(state)
            return result
        })
        queue = run.catch(() => undefined)
        return run
    }

    const view = <T>(fn: (state: DemoState) => T) => queue.then(async () => fn(await read()))
    const now = () => clock().toISOString()

    const store: LuggStore & {
        state(): Promise<DemoState>
        reset(): Promise<void>
        setAddOn(enabled: boolean): Promise<void>
        recordMessage(message: Omit<DemoMessage, 'at'>): Promise<void>
    } = {
        kind: 'demo',
        state: () => view(state => state),
        reset: () => mutate(state => { Object.assign(state, seed()) }),
        setAddOn: enabled => mutate(state => { state.customer.hasDeliveryAddOn = enabled }),
        recordMessage: message => mutate(state => { state.messages.unshift({ at: now(), ...message }); state.messages = state.messages.slice(0, 200) }),

        createTrip: trip => mutate(state => { state.trips.unshift(trip); return trip }),
        getTrip: id => view(state => state.trips.find(trip => trip.id === id) ?? null),
        findTripByBookingId: bookingId => view(state => state.trips.find(trip => trip.luggBookingId === bookingId) ?? null),
        findTripByOrderId: orderId => view(state => state.trips.find(trip => trip.orderId === orderId) ?? null),
        listTrips: (limit = 50) => view(state => state.trips.slice(0, limit)),
        listTripsForUser: (userId, limit = 20) => view(state => state.trips.filter(trip => trip.userId === userId).slice(0, limit)),
        updateTrip: (id, patch, onlyIfStatus?: TripStatus[]) => mutate(state => {
            const trip = state.trips.find(candidate => candidate.id === id)
            if (!trip || (onlyIfStatus && !onlyIfStatus.includes(trip.status))) return null
            Object.assign(trip, patch, { updatedAt: now() })
            return { ...trip }
        }),

        rateTrip: (id, patch) => mutate(state => {
            const trip = state.trips.find(candidate => candidate.id === id)
            if (!trip || trip.status !== 'completed' || trip.rating) return null
            Object.assign(trip, patch, { updatedAt: now() })
            return { ...trip }
        }),

        updateTripIfNewer: (id, patch, progress) => mutate(state => {
            const trip = state.trips.find(candidate => candidate.id === id)
            if (!trip || trip.progress > progress) return null
            Object.assign(trip, patch, { updatedAt: now() })
            return { ...trip }
        }),
        claimNotice: (id, notice) => mutate(state => {
            const trip = state.trips.find(candidate => candidate.id === id)
            if (!trip || trip.noticesSent.includes(notice)) return null
            trip.noticesSent = [...trip.noticesSent, notice]
            trip.updatedAt = now()
            return { ...trip }
        }),
        listTripsToReconcile: (limit = 200) => view(state => state.trips.filter(trip => ['booking', 'booked', 'pending_payment', 'cancelling'].includes(trip.status)).slice(0, limit)),

        claimWebhookEvent: eventId => mutate(state => {
            if (state.webhookEvents.includes(eventId)) return false
            state.webhookEvents.push(eventId)
            return true
        }),
        releaseWebhookEvent: eventId => mutate(state => { state.webhookEvents = state.webhookEvents.filter(id => id !== eventId) }),

        getCustomer: userId => view(state => state.customer.userId === userId ? state.customer : null),
        listCustomerBoxes: userId => view(state => state.boxes.filter(box => box.user_id === userId).map(box => ({ box_id: box.box_id, size: box.size, status: box.status, customer_name: box.customer_name }))),
        getCustomerBoxes: (userId, boxIds) => view(state => state.boxes.filter(box => box.user_id === userId && boxIds.includes(box.box_id))),
        boxesInActiveOrders: (userId, boxIds) => view(state => state.orders
            .filter(order => order.user_id === userId && ACTIVE_ORDER(order) && !PENDING_LUGG_RETURN(order))
            .flatMap(order => order.box_ids).filter(id => boxIds.includes(id))),

        pendingLuggReturns: userId => view(state => state.orders
            .filter(order => order.user_id === userId && PENDING_LUGG_RETURN(order))
            .map(order => ({ orderId: order.order_id, boxIds: order.box_ids }))),

        staleLuggReturns: createdBeforeIso => view(state => state.orders
            .filter(order => PENDING_LUGG_RETURN(order) && !order.needs_review && Date.parse(order.created_at) < Date.parse(createdBeforeIso))
            .map(order => ({ orderId: order.order_id, userId: order.user_id }))),

        boxesInOpenTrips: (userId, boxIds, sinceIso, excludeTripId) => view(state => {
            const since = Date.parse(sinceIso)
            return state.trips
                .filter(trip => trip.userId === userId && trip.id !== excludeTripId && ['pending_payment', 'booking'].includes(trip.status) && Date.parse(trip.createdAt) >= since)
                .flatMap(trip => trip.boxIds).filter(id => boxIds.includes(id))
        }),

        createOrder: (order: NewLuggOrder) => mutate(state => {
            const id = randomUUID()
            state.orders.unshift({
                order_id: id, user_id: order.userId, type: order.orderType, status: 'Scheduled', transport_method: 'Fort Lox',
                fulfillment_provider: 'lugg', scheduled_date: order.scheduledDate, scheduled_time: order.scheduledTime,
                street: [order.address.street, order.address.unit].filter(Boolean).join(', '), city: order.address.city,
                state: order.address.state, zip_code: order.address.zip, box_ids: order.boxIds, image_url: null,
                needs_review: false, review_reason: null, created_at: now(), updated_at: now(),
            })
            return id
        }),
        scheduleReturnOrder: (orderId, details) => mutate(state => {
            const order = state.orders.find(candidate => candidate.order_id === orderId)
            if (!order || !PENDING_LUGG_RETURN(order)) return false
            Object.assign(order, {
                status: 'Scheduled', transport_method: 'Fort Lox', scheduled_date: details.scheduledDate, scheduled_time: details.scheduledTime,
                street: [details.address.street, details.address.unit].filter(Boolean).join(', '), city: details.address.city,
                state: details.address.state, zip_code: details.address.zip, updated_at: now(),
            })
            return true
        }),
        reopenReturnOrder: orderId => mutate(state => {
            const order = state.orders.find(candidate => candidate.order_id === orderId)
            if (order && order.type === 'Box Return' && ACTIVE_ORDER(order)) Object.assign(order, { status: 'Waiting for Approval', scheduled_date: null, scheduled_time: null, updated_at: now() })
        }),
        deleteOrder: orderId => mutate(state => { state.orders = state.orders.filter(order => order.order_id !== orderId) }),
        getOrderStatus: orderId => view(state => state.orders.find(order => order.order_id === orderId)?.status ?? null),
        setOrderStatus: (orderId, to, fromAny) => mutate(state => {
            const order = state.orders.find(candidate => candidate.order_id === orderId)
            if (!order || !fromAny.includes(order.status)) return false
            order.status = to; order.updated_at = now()
            return true
        }),
        completeOrderWithPartnerProof: (orderId, proofPhotoUrls) => mutate(state => {
            const order = state.orders.find(candidate => candidate.order_id === orderId)
            if (!order) throw new Error('Order not found')
            if (order.status === 'Completed') return
            if (order.status === 'Cancelled') throw new Error('A cancelled order cannot be completed')
            if (order.type === 'Box Return') {
                // Same as the real completion: returned boxes leave the customer and go back to empty stock.
                for (const box of state.boxes) if (order.box_ids.includes(box.box_id)) Object.assign(box, { status: 'Empty_Inventory', user_id: null, customer_name: null })
            } else {
                const boxStatus = order.type === 'Fort Lox Retrieval' ? 'In Storage' : 'With Customer'
                for (const box of state.boxes) if (order.box_ids.includes(box.box_id)) box.status = boxStatus
            }
            order.status = 'Completed'
            order.image_url = proofPhotoUrls[0] ?? order.image_url
            order.updated_at = now()
        }),
        flagOrderForReview: (orderId, reason) => mutate(state => {
            const order = state.orders.find(candidate => candidate.order_id === orderId)
            if (order) { order.needs_review = true; order.review_reason = reason; order.updated_at = now() }
        }),
        clearOrderReview: orderId => mutate(state => {
            const order = state.orders.find(candidate => candidate.order_id === orderId)
            if (order) { order.needs_review = false; order.review_reason = null; order.updated_at = now() }
        }),
    }
    return store
}

export type DemoStore = ReturnType<typeof createDemoStore>
