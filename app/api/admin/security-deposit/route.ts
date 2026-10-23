import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { parseDepositUsd } from '@/utils/securityDeposit'

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function PATCH(request: Request) {
    try {
        const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
        if (!token) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

        const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)
        if (authError || !user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

        const { data: profile, error: roleError } = await supabaseAdmin
            .from('profiles').select('role').eq('user_id', user.id).single()
        if (roleError || profile?.role !== 'Admin') {
            return NextResponse.json({ error: 'Only admins can edit security deposits.' }, { status: 403 })
        }

        let body
        try {
            body = await request.json()
        } catch {
            return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
        }
        const { customerId, amountUsd, previousDepositCents } = body ?? {}
        const cents = parseDepositUsd(amountUsd)
        if (typeof customerId !== 'string' || !customerId.trim() || cents === null ||
            !Number.isSafeInteger(previousDepositCents) || previousDepositCents < 0) {
            return NextResponse.json({ error: 'Enter a valid non-negative USD amount with up to two decimal places.' }, { status: 400 })
        }

        const { data: subscription, error: lookupError } = await supabaseAdmin
            .from('subscriptions').select('subscription_id, total_security_deposit_cents')
            .eq('user_id', customerId).maybeSingle()
        if (lookupError) throw lookupError
        if (!subscription) return NextResponse.json({ error: 'This customer has no subscription.' }, { status: 404 })

        const conflict = () => NextResponse.json({ error: 'The deposit has changed. Refresh the profile before editing it again.' }, { status: 409 })
        if (Number(subscription.total_security_deposit_cents ?? 0) !== previousDepositCents) return conflict()

        // Preserve a deposit added by another action while the admin was editing.
        let update = supabaseAdmin.from('subscriptions')
            .update({ total_security_deposit_cents: cents })
            .eq('subscription_id', subscription.subscription_id).eq('user_id', customerId)
        update = subscription.total_security_deposit_cents === null
            ? update.is('total_security_deposit_cents', null)
            : update.eq('total_security_deposit_cents', subscription.total_security_deposit_cents)
        const { data: updated, error: updateError } = await update
            .select('subscription_id, total_security_deposit_cents').maybeSingle()
        if (updateError) throw updateError
        if (!updated) return conflict()

        return NextResponse.json({ subscription: updated })
    } catch (error) {
        console.error('Security deposit update failed:', error)
        return NextResponse.json({ error: 'Unable to save the security deposit. Please try again.' }, { status: 500 })
    }
}
