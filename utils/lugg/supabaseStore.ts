import type { SupabaseClient } from '@supabase/supabase-js'
import { completeOrder } from '../completeOrder'
import { findBoxesInActiveOrders } from '../activeOrderBoxes'
import type { LuggStore, LuggTrip, NewLuggOrder, TripStatus } from './store'

// Production store. Requires supabase/migrations/202612070001_lugg_integration.sql.

const COLUMNS: Record<keyof LuggTrip, string> = {
    id: 'id', userId: 'user_id', orderId: 'order_id', orderType: 'order_type', direction: 'direction', boxIds: 'box_ids',
    address: 'address', product: 'product', quoteId: 'quote_id', fareLowCents: 'fare_low_cents', fareHighCents: 'fare_high_cents',
    priceCents: 'price_cents', coveredByAddOn: 'covered_by_add_on', arrivalRef: 'arrival_ref', windowId: 'window_id',
    windowStart: 'window_start', windowEnd: 'window_end', status: 'status', failureReason: 'failure_reason',
    paymentStatus: 'payment_status', stripeSessionId: 'stripe_session_id', paymentIntentId: 'payment_intent_id',
    luggBookingId: 'lugg_booking_id', luggHid: 'lugg_hid', luggState: 'lugg_state', dispatchState: 'dispatch_state', phase: 'phase',
    progress: 'progress', crewName: 'crew_name', crewPhone: 'crew_phone', crewEta: 'crew_eta', vehicleType: 'vehicle_type',
    finalFareCents: 'final_fare_cents', proofPhotoUrls: 'proof_photo_urls', noticesSent: 'notices_sent', needsReview: 'needs_review',
    reviewReason: 'review_reason', recurringPlanId: 'recurring_plan_id', createdAt: 'created_at', updatedAt: 'updated_at',
    crewLocation: 'crew_location', customerPoint: 'customer_point', warehousePoint: 'warehouse_point', driveMinutes: 'drive_minutes',
    rating: 'rating', ratingTags: 'rating_tags', ratedAt: 'rated_at',
}

export function tripToRow(trip: Partial<LuggTrip>) {
    const row: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(trip)) {
        const column = COLUMNS[key as keyof LuggTrip]
        if (column) row[column] = value
    }
    return row
}

export function rowToTrip(row: Record<string, unknown>): LuggTrip {
    const trip: Record<string, unknown> = {}
    for (const [key, column] of Object.entries(COLUMNS)) trip[key] = row[column]
    trip.proofPhotoUrls = trip.proofPhotoUrls ?? []
    trip.noticesSent = trip.noticesSent ?? []
    trip.ratingTags = trip.ratingTags ?? []
    return trip as LuggTrip
}

export function createSupabaseLuggStore(db: SupabaseClient): LuggStore {
    async function pendingLuggReturnOrders(userId: string) {
        const { data, error } = await db.from('orders').select('order_id, order_boxes(box_id)')
            .eq('user_id', userId).eq('type', 'Box Return').eq('fulfillment_provider', 'lugg').is('scheduled_date', null)
            .not('status', 'in', '("Completed","Cancelled")')
        if (error) throw new Error(error.message)
        return (data ?? []).map(row => ({ orderId: row.order_id as string, boxIds: ((row.order_boxes ?? []) as { box_id: string }[]).map(link => link.box_id) }))
    }
    const one = async (query: PromiseLike<{ data: unknown, error: { message: string } | null }>) => {
        const { data, error } = await query
        if (error) throw new Error(error.message)
        return data ? rowToTrip(data as Record<string, unknown>) : null
    }
    return {
        kind: 'supabase',
        async createTrip(trip) {
            const created = await one(db.from('lugg_trips').insert(tripToRow(trip)).select('*').single())
            return created!
        },
        getTrip: id => one(db.from('lugg_trips').select('*').eq('id', id).maybeSingle()),
        findTripByBookingId: bookingId => one(db.from('lugg_trips').select('*').eq('lugg_booking_id', bookingId).maybeSingle()),
        findTripByOrderId: orderId => one(db.from('lugg_trips').select('*').eq('order_id', orderId).maybeSingle()),
        async listTrips(limit = 50) {
            const { data, error } = await db.from('lugg_trips').select('*').order('created_at', { ascending: false }).limit(limit)
            if (error) throw new Error(error.message)
            return (data ?? []).map(rowToTrip)
        },
        async listTripsForUser(userId, limit = 20) {
            const { data, error } = await db.from('lugg_trips').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)
            if (error) throw new Error(error.message)
            return (data ?? []).map(rowToTrip)
        },
        updateTrip(id, patch, onlyIfStatus?: TripStatus[]) {
            let query = db.from('lugg_trips').update({ ...tripToRow(patch), updated_at: new Date().toISOString() }).eq('id', id)
            if (onlyIfStatus) query = query.in('status', onlyIfStatus)
            return one(query.select('*').maybeSingle())
        },
        updateTripIfNewer(id, patch, progress) {
            return one(db.from('lugg_trips').update({ ...tripToRow(patch), updated_at: new Date().toISOString() })
                .eq('id', id).lte('progress', progress).select('*').maybeSingle())
        },
        rateTrip(id, patch) {
            return one(db.from('lugg_trips').update({ ...tripToRow(patch), updated_at: new Date().toISOString() })
                .eq('id', id).eq('status', 'completed').is('rating', null).select('*').maybeSingle())
        },
        async claimNotice(id, notice) {
            const current = await one(db.from('lugg_trips').select('*').eq('id', id).maybeSingle())
            if (!current || current.noticesSent.includes(notice)) return null
            // Only matches while the notice is still absent, so two callers cannot both claim it.
            return one(db.from('lugg_trips').update({ notices_sent: [...current.noticesSent, notice], updated_at: new Date().toISOString() })
                .eq('id', id).not('notices_sent', 'cs', `{${notice}}`).select('*').maybeSingle())
        },
        async listTripsToReconcile(limit = 200) {
            const { data, error } = await db.from('lugg_trips').select('*').in('status', ['booking', 'booked', 'pending_payment', 'cancelling'])
                .order('updated_at', { ascending: true }).limit(limit)
            if (error) throw new Error(error.message)
            return (data ?? []).map(rowToTrip)
        },
        async claimWebhookEvent(eventId) {
            const { error } = await db.from('lugg_webhook_events').insert({ id: eventId })
            if (error?.code === '23505') return false
            if (error) throw new Error(error.message)
            return true
        },
        async releaseWebhookEvent(eventId) {
            await db.from('lugg_webhook_events').delete().eq('id', eventId)
        },
        async getCustomer(userId) {
            const [{ data: profile }, { data: subscription }] = await Promise.all([
                db.from('profiles').select('name, email, phone_number').eq('user_id', userId).maybeSingle(),
                db.from('subscriptions').select('delivery_add_on, stripe_customer_id, status').eq('user_id', userId).maybeSingle(),
            ])
            if (!profile) return null
            return {
                userId,
                name: profile.name ?? null,
                email: profile.email ?? null,
                phone: profile.phone_number ?? null,
                stripeCustomerId: subscription?.stripe_customer_id ?? null,
                hasDeliveryAddOn: subscription?.delivery_add_on === true && subscription?.status === 'Active',
            }
        },
        async listCustomerBoxes(userId) {
            const { data, error } = await db.from('boxes').select('box_id, size, status, customer_name').eq('user_id', userId).order('box_id').limit(200)
            if (error) throw new Error(error.message)
            return data ?? []
        },
        async getCustomerBoxes(userId, boxIds) {
            if (!boxIds.length) return []
            const { data, error } = await db.from('boxes').select('box_id, size, status, customer_name').eq('user_id', userId).in('box_id', boxIds)
            if (error) throw new Error(error.message)
            return data ?? []
        },
        async boxesInActiveOrders(userId, boxIds) {
            const pending = new Set((await pendingLuggReturnOrders(userId)).map(order => order.orderId))
            if (!pending.size) return findBoxesInActiveOrders(db, userId, boxIds)
            const { data, error } = await db.from('order_boxes').select('box_id, orders!inner(order_id, user_id, status)')
                .in('box_id', boxIds).eq('orders.user_id', userId).not('orders.status', 'in', '("Completed","Cancelled")')
            if (error) throw new Error(error.message)
            return [...new Set((data ?? []).filter(row => !pending.has((row.orders as unknown as { order_id: string }).order_id)).map(row => row.box_id as string))]
        },
        pendingLuggReturns: userId => pendingLuggReturnOrders(userId),
        async staleLuggReturns(createdBeforeIso) {
            const { data, error } = await db.from('orders').select('order_id, user_id')
                .eq('type', 'Box Return').eq('fulfillment_provider', 'lugg').is('scheduled_date', null).eq('needs_review', false)
                .not('status', 'in', '("Completed","Cancelled")').lt('created_at', createdBeforeIso).limit(50)
            if (error) throw new Error(error.message)
            return (data ?? []).map(row => ({ orderId: row.order_id as string, userId: row.user_id as string }))
        },
        async boxesInOpenTrips(userId, boxIds, sinceIso, excludeTripId) {
            if (!boxIds.length) return []
            let query = db.from('lugg_trips').select('id, box_ids').eq('user_id', userId).in('status', ['pending_payment', 'booking'])
                .gte('created_at', sinceIso).overlaps('box_ids', boxIds)
            if (excludeTripId) query = query.neq('id', excludeTripId)
            const { data, error } = await query
            if (error) throw new Error(error.message)
            return (data ?? []).flatMap(row => row.box_ids as string[]).filter(id => boxIds.includes(id))
        },
        async createOrder(order: NewLuggOrder) {
            const { data, error } = await db.from('orders').insert({
                user_id: order.userId,
                status: 'Scheduled', // Lugg already accepted the job; no manual approval step.
                type: order.orderType,
                transport_method: 'Fort Lox',
                fulfillment_provider: 'lugg',
                scheduled_date: order.scheduledDate,
                scheduled_time: order.scheduledTime,
                street: [order.address.street, order.address.unit].filter(Boolean).join(', '),
                city: order.address.city,
                state: order.address.state,
                zip_code: order.address.zip,
                signature_required: false,
            }).select('order_id').single()
            if (error || !data) throw new Error(error?.message || 'Could not create order')
            const { error: joinError } = await db.from('order_boxes').insert(order.boxIds.map(box_id => ({ order_id: data.order_id, box_id })))
            if (joinError) {
                await db.from('orders').delete().eq('order_id', data.order_id)
                throw new Error(joinError.message)
            }
            return data.order_id as string
        },
        async scheduleReturnOrder(orderId, details) {
            const { data, error } = await db.from('orders').update({
                status: 'Scheduled', transport_method: 'Fort Lox', fulfillment_provider: 'lugg',
                scheduled_date: details.scheduledDate, scheduled_time: details.scheduledTime,
                street: [details.address.street, details.address.unit].filter(Boolean).join(', '),
                city: details.address.city, state: details.address.state, zip_code: details.address.zip,
                signature_required: false, updated_at: new Date().toISOString(),
            }).eq('order_id', orderId).eq('type', 'Box Return').eq('fulfillment_provider', 'lugg').is('scheduled_date', null)
                .not('status', 'in', '("Completed","Cancelled")').select('order_id').maybeSingle()
            if (error) throw new Error(error.message)
            return Boolean(data)
        },
        async reopenReturnOrder(orderId) {
            const { error } = await db.from('orders').update({ status: 'Waiting for Approval', scheduled_date: null, scheduled_time: null, updated_at: new Date().toISOString() })
                .eq('order_id', orderId).eq('type', 'Box Return').eq('fulfillment_provider', 'lugg').not('status', 'in', '("Completed","Cancelled")')
            if (error) throw new Error(error.message)
        },
        async deleteOrder(orderId) {
            await db.from('order_boxes').delete().eq('order_id', orderId)
            await db.from('orders').delete().eq('order_id', orderId)
        },
        async getOrderStatus(orderId) {
            const { data } = await db.from('orders').select('status').eq('order_id', orderId).maybeSingle()
            return data?.status ?? null
        },
        async setOrderStatus(orderId, to, fromAny) {
            const { data, error } = await db.from('orders').update({ status: to, updated_at: new Date().toISOString() })
                .eq('order_id', orderId).in('status', fromAny).select('order_id').maybeSingle()
            if (error) throw new Error(error.message)
            return Boolean(data)
        },
        async completeOrderWithPartnerProof(orderId, proofPhotoUrls) {
            await completeOrder(db, orderId, undefined, { partnerProofPhotoUrls: proofPhotoUrls })
        },
        async flagOrderForReview(orderId, reason) {
            const { error } = await db.from('orders').update({ needs_review: true, review_reason: reason, updated_at: new Date().toISOString() }).eq('order_id', orderId)
            if (error) throw new Error(error.message)
        },
        async clearOrderReview(orderId) {
            const { error } = await db.from('orders').update({ needs_review: false, review_reason: null, updated_at: new Date().toISOString() }).eq('order_id', orderId)
            if (error) throw new Error(error.message)
        },
    }
}
