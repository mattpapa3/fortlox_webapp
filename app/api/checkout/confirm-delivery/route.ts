import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { authenticateRequest } from '@/utils/requestAuthorization'
import { fulfillBoxSubscription } from '@/utils/fulfillBoxSubscription'

export async function POST(request: Request) {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const auth = await authenticateRequest(request, db)
    if (auth.error) return auth.error
    const body = await request.json().catch(() => null)
    if (typeof body?.sessionId !== 'string' || !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(body.sessionId)) {
        return Response.json({ error: 'Invalid checkout.' }, { status: 400 })
    }
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })
    const session = await stripe.checkout.sessions.retrieve(body.sessionId)
    if (session.status !== 'complete' || session.mode !== 'subscription' || session.metadata?.user_id !== auth.user!.id
        || session.metadata.order_type !== 'New Box' || !session.metadata.delivery_0) {
        return Response.json({ error: 'Delivery checkout was not found.' }, { status: 404 })
    }
    return fulfillBoxSubscription(stripe, db, session)
}
