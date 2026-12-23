import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { authenticateRequest, isAdmin } from '@/utils/requestAuthorization'
import { parseLabelCode, type LabelAddress, type LabelDetails } from '@/utils/qrLabels'

export const dynamic = 'force-dynamic'

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })

type Ctx = { params: Promise<{ code: string }> }
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

async function findLabel(ctx: Ctx) {
    const code = parseLabelCode(decodeURIComponent((await ctx.params).code))
    if (!code) return null
    const { data } = await db.from('qr_labels').select('code, box_id, linked_at').eq('code', code).maybeSingle()
    return data
}

function splitName(name: string | null | undefined) {
    const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
    return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') }
}

const hasAddress = (a: LabelAddress) => Boolean(a.street || a.city || a.zip)

// The Stripe customer's address (full when Checkout collected it); else the card's billing details.
async function billingAddress(stripeCustomerId: string | null): Promise<LabelAddress | null> {
    if (!stripeCustomerId) return null
    const toAddress = (a: Stripe.Address | null | undefined): LabelAddress | null => {
        if (!a) return null
        const address = { street: [a.line1, a.line2].filter(Boolean).join(', ') || null, city: a.city, state: a.state, zip: a.postal_code }
        return hasAddress(address) ? address : null
    }
    try {
        const customer = await stripe.customers.retrieve(stripeCustomerId)
        if (customer.deleted) return null
        const fromCustomer = toAddress(customer.address)
        if (fromCustomer?.street) return fromCustomer
        const methods = await stripe.paymentMethods.list({ customer: stripeCustomerId, limit: 1 })
        return toAddress(methods.data[0]?.billing_details?.address) ?? fromCustomer
    } catch (error) {
        console.error('Stripe billing address lookup failed:', error)
        return null
    }
}

async function subscriptionCustomer(subscriptionId: string | null): Promise<string | null> {
    if (!subscriptionId) return null
    const { data } = await db.from('subscriptions').select('stripe_customer_id').eq('subscription_id', subscriptionId).maybeSingle()
    return data?.stripe_customer_id ?? null
}

async function details(label: { code: string; box_id: string | null; linked_at: string | null }): Promise<LabelDetails> {
    const empty: LabelDetails = { code: label.code, linkedAt: label.linked_at, box: null, customer: null, shipping: null, billing: null }
    if (!label.box_id) return empty
    const { data: box } = await db.from('boxes')
        .select('box_id, user_id, subscription_id, admin_name, customer_name, size, status, warehouse_storage, notes, profiles(name, email, phone_number, stripe_customer_id, address, city, state, zip)')
        .eq('box_id', label.box_id).maybeSingle()
    if (!box) return empty
    const profile: any = Array.isArray(box.profiles) ? box.profiles[0] : box.profiles

    // Shipping: the address on the latest order this box went out or came back on, else the profile's.
    const { data: orders } = await db.from('order_boxes')
        .select('orders(street, city, state, zip_code, created_at)')
        .eq('box_id', box.box_id)
    const latest = (orders ?? [])
        .map((row: any) => row.orders)
        .filter((o: any) => o?.street)
        .sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)))[0]
    const fromProfile = { street: profile?.address ?? null, city: profile?.city ?? null, state: profile?.state ?? null, zip: profile?.zip ?? null }
    const shipping = latest
        ? { street: latest.street, city: latest.city, state: latest.state, zip: latest.zip_code, source: 'order' as const }
        : hasAddress(fromProfile) ? { ...fromProfile, source: 'profile' as const } : null

    return {
        ...empty,
        box: {
            id: box.box_id,
            name: box.admin_name || box.customer_name || `${box.size ?? ''} Box`.trim(),
            size: box.size,
            status: box.status,
            slot: box.warehouse_storage,
            notes: box.notes,
        },
        customer: profile ? {
            id: box.user_id,
            ...splitName(profile.name),
            email: profile.email ?? null,
            phone: profile.phone_number ?? null,
        } : null,
        shipping,
        billing: await billingAddress(profile?.stripe_customer_id ?? await subscriptionCustomer(box.subscription_id)),
    }
}

// Scan lookup. Admins get the full record; a customer scanning their own box is sent to its page.
export async function GET(request: Request, ctx: Ctx) {
    const auth = await authenticateRequest(request, db)
    if (auth.error) return auth.error
    const label = await findLabel(ctx)
    if (await isAdmin(db, auth.user)) {
        if (!label) return fail('That is not a Fort Lox label.', 404)
        return NextResponse.json({ label: await details(label) })
    }
    if (label?.box_id) {
        const { data: box } = await db.from('boxes').select('box_id').eq('box_id', label.box_id).eq('user_id', auth.user.id).maybeSingle()
        if (box) return NextResponse.json({ ownBoxId: box.box_id })
    }
    return fail('This label is not on one of your boxes.', 403)
}

// Link the label to a box: { boxId }.
export async function POST(request: Request, ctx: Ctx) {
    const auth = await authenticateRequest(request, db, true)
    if (auth.error) return auth.error
    const body = await request.json().catch(() => null)
    if (typeof body?.boxId !== 'string' || !body.boxId) return fail('Choose a box to link.', 400)
    const label = await findLabel(ctx)
    if (!label) return fail('That is not a Fort Lox label.', 404)
    if (label.box_id === body.boxId) return NextResponse.json({ label: await details(label) })
    if (label.box_id) return fail(`${label.code} is already on another box. Unlink it first.`, 409)

    const { data: box } = await db.from('boxes').select('box_id').eq('box_id', body.boxId).maybeSingle()
    if (!box) return fail('Box not found.', 404)
    const { data: current } = await db.from('qr_labels').select('code').eq('box_id', body.boxId).maybeSingle()
    if (current) return fail(`This box already has label ${current.code}. Unlink it first.`, 409)

    const { data: linked, error } = await db.from('qr_labels')
        .update({ box_id: body.boxId, linked_at: new Date().toISOString(), linked_by: auth.user.id })
        .eq('code', label.code).is('box_id', null)
        .select('code, box_id, linked_at').maybeSingle()
    if (error?.code === '23505') return fail('This box was just given another label. Please refresh.', 409)
    if (error) {
        console.error('Label link failed:', error)
        return fail('Unable to link this label.', 500)
    }
    if (!linked) return fail(`${label.code} was just linked to another box. Please refresh.`, 409)
    return NextResponse.json({ label: await details(linked) })
}

// Free the label (a damaged sticker, or a box leaving service).
export async function DELETE(request: Request, ctx: Ctx) {
    const auth = await authenticateRequest(request, db, true)
    if (auth.error) return auth.error
    const label = await findLabel(ctx)
    if (!label) return fail('That is not a Fort Lox label.', 404)
    const { error } = await db.from('qr_labels').update({ box_id: null, linked_at: null, linked_by: null }).eq('code', label.code)
    if (error) {
        console.error('Label unlink failed:', error)
        return fail('Unable to unlink this label.', 500)
    }
    return NextResponse.json({ success: true })
}

// Set the warehouse slot of the labelled box: { slot }.
export async function PATCH(request: Request, ctx: Ctx) {
    const auth = await authenticateRequest(request, db, true)
    if (auth.error) return auth.error
    const body = await request.json().catch(() => null)
    if (typeof body?.slot !== 'string' || body.slot.length > 100) return fail('Enter a slot number.', 400)
    const label = await findLabel(ctx)
    if (!label?.box_id) return fail('This label is not on a box yet.', 409)
    const { error } = await db.from('boxes')
        .update({ warehouse_storage: body.slot.trim() || null, updated_at: new Date().toISOString() })
        .eq('box_id', label.box_id)
    if (error) {
        console.error('Slot update failed:', error)
        return fail('Unable to save the slot.', 500)
    }
    return NextResponse.json({ label: await details(label) })
}
