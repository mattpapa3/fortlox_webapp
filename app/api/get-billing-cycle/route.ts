import { authenticateRequest, authorizeCustomer } from '@/utils/requestAuthorization'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia' })
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const { userId } = await request.json()
        const accessError = await authorizeCustomer(supabaseAdmin, auth.user!, userId)
        if (accessError) return accessError
        if (!userId) throw new Error("Missing user ID")

        // 1. Get the subscription ID from Supabase
        const { data: subData, error } = await supabaseAdmin
            .from('subscriptions')
            .select('stripe_subscription_id')
            .eq('user_id', userId)
            .single()

        if (error || !subData) throw new Error("Subscription not found")

        // 2. Fetch the Stripe Subscription
        const stripeSub = await stripe.subscriptions.retrieve(subData.stripe_subscription_id)

        // 3. Calculate: Current End Date + 5 Days (Grace Period)
        const currentPeriodEnd = stripeSub.items.data[0]?.current_period_end;
        if (!currentPeriodEnd) throw new Error("Subscription has no items to determine period end");
        const maxAllowedUnix = currentPeriodEnd + (5 * 24 * 60 * 60)
        const maxAllowedDate = new Date(maxAllowedUnix * 1000)

        // 4. Format strictly as YYYY-MM-DD for the HTML date input
        const formattedMaxDate = maxAllowedDate.toISOString().split('T')[0]

        return NextResponse.json({ maxDate: formattedMaxDate })

    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}