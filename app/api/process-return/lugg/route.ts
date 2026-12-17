import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { authenticateRequest } from '@/utils/requestAuthorization'
import { errorResponse } from '@/utils/lugg/runtime'
import { confirmReturn, startReturn } from '@/utils/lugg/returnWizard'

export async function POST(request: Request) {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const auth = await authenticateRequest(request, db)
    if (auth.error) return auth.error
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })
    try {
        const body = await request.json()
        const result = body.sessionId
            ? await confirmReturn(db, stripe, await stripe.checkout.sessions.retrieve(body.sessionId), auth.user!.id)
            : await startReturn(db, stripe, auth.user!.id, body)
        return Response.json(result)
    } catch (error) { return errorResponse(error) }
}
