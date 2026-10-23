import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { cancelMissedAppointments } from '@/utils/missedAppointments'

export const maxDuration = 300

export async function GET(request: Request) {
    const secret = process.env.CRON_SECRET
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }
    try {
        const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })
        return Response.json(await cancelMissedAppointments(supabase, stripe))
    } catch (error) {
        console.error('Missed appointment cron failed', error)
        return Response.json({ error: 'Unable to process missed appointments' }, { status: 500 })
    }
}
