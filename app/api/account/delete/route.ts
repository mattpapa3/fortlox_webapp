import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { authenticateRequest } from '@/utils/requestAuthorization'
import { AccountDeletionBlocked, deleteEligibleAccount, getAccountDeletionEligibility } from '@/utils/accountDeletion'

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-06-24.dahlia', maxNetworkRetries: 0 })
export const maxDuration = 60

async function authenticateCustomer(request: Request) {
    const auth = await authenticateRequest(request, db)
    if (auth.error) return auth
    const { data: profile, error } = await db.from('profiles').select('role').eq('user_id', auth.user!.id).maybeSingle()
    if (error) return { user: null, error: NextResponse.json({ error: 'Unable to verify your account. Please try again.' }, { status: 503 }) }
    if (profile?.role && profile.role !== 'Customer') {
        return { user: null, error: NextResponse.json({ error: 'This deletion option is for customer accounts.' }, { status: 403 }) }
    }
    return auth
}

export async function GET(request: Request) {
    const auth = await authenticateCustomer(request)
    if (auth.error) return auth.error
    try {
        await getAccountDeletionEligibility(db, auth.user!.id)
        return NextResponse.json({ eligible: true }, { headers: { 'Cache-Control': 'no-store' } })
    } catch (error) {
        if (error instanceof AccountDeletionBlocked) {
            return NextResponse.json({ eligible: false, message: error.message }, { headers: { 'Cache-Control': 'no-store' } })
        }
        console.error('Account deletion eligibility check failed:', error)
        return NextResponse.json({ error: 'Unable to verify your account. Please try again.' }, { status: 503 })
    }
}

export async function DELETE(request: Request) {
    const auth = await authenticateCustomer(request)
    if (auth.error) return auth.error
    const body = await request.json().catch(() => null)
    if (body?.confirmation !== 'DELETE' || typeof body.password !== 'string' || !body.password) {
        return NextResponse.json({ error: 'Confirm deletion and enter your current password.' }, { status: 400 })
    }
    const user = auth.user!
    if (!user.email) return NextResponse.json({ error: 'Please sign in with your email and password to delete your account.' }, { status: 403 })
    try {
        await getAccountDeletionEligibility(db, user.id)
        // Use a separate client: password verification must not replace the privileged
        // client's session, or persist a second login on the customer's device.
        const verifier = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
            (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
            { auth: { persistSession: false, autoRefreshToken: false } })
        const verification = await verifier.auth.signInWithPassword({ email: user.email, password: body.password })
        if (verification.data.session) await verifier.auth.signOut({ scope: 'local' })
        if (verification.error || verification.data.user?.id !== user.id) {
            return NextResponse.json({ error: 'Your password could not be verified. Please try again.' }, { status: 401 })
        }
        await deleteEligibleAccount(db, stripe, user.id)
        return NextResponse.json({ success: true })
    } catch (error) {
        if (error instanceof AccountDeletionBlocked) return NextResponse.json({ error: error.message }, { status: 409 })
        console.error('Account deletion failed:', error)
        return NextResponse.json({ error: 'Unable to finish account deletion. Please try again or contact Fort Lox if the issue continues.' }, { status: 503 })
    }
}
