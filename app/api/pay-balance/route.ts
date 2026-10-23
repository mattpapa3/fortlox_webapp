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
        const body = await request.json()
        const { userId } = body
        const accessError = await authorizeCustomer(supabaseAdmin, auth.user!, userId)
        if (accessError) return accessError

        if (!userId) throw new Error("Missing user ID")

        // 1. Get the user's Stripe Customer ID and Subscription ID from Supabase
        const { data: subData, error: subError } = await supabaseAdmin
            .from('subscriptions')
            .select('stripe_customer_id, stripe_subscription_id')
            .eq('user_id', userId)
            .single()

        if (subError || !subData) throw new Error("Could not find subscription records")

        // 2. Fetch the customer's latest open invoice from Stripe
        const invoices = await stripe.invoices.list({
            customer: subData.stripe_customer_id,
            subscription: subData.stripe_subscription_id,
            status: 'open',
            limit: 1,
        })

        const openInvoice = invoices.data[0]
        if (!openInvoice) {
            return NextResponse.json({ settled: true })
        }

        // 3. THE MATH: Calculate Days Late and Penalties
        // Stripe stores dates in Unix seconds, so we convert Date.now() to seconds
        const currentUnixTime = Math.floor(Date.now() / 1000)
        const secondsLate = currentUnixTime - openInvoice.created
        const daysLate = Math.floor(secondsLate / (60 * 60 * 24))

        const baseAmount = openInvoice.amount_due // Amount in cents
        let lateFee = 0
        let interestPenalty = 0

        // If it's more than 5 days late, apply the hammer
        if (daysLate > 5) {
            lateFee = 1000 // $10.00 flat fee in cents
            interestPenalty = Math.round(baseAmount * 0.28) // 28% flat interest on the base amount
        }

        if (baseAmount === 0 && lateFee === 0 && interestPenalty === 0) {
            return NextResponse.json({ settled: true })
        }

        // 4. Build the Custom Line Items for the Checkout
        const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
            {
                price_data: {
                    currency: 'usd',
                    product_data: { name: 'Past Due Storage Balance' },
                    unit_amount: baseAmount,
                },
                quantity: 1,
            }
        ]

        if (lateFee > 0) {
            lineItems.push({
                price_data: {
                    currency: 'usd',
                    product_data: { name: `Late Fee (Over 5 Days Late)` },
                    unit_amount: lateFee,
                },
                quantity: 1,
            })
            lineItems.push({
                price_data: {
                    currency: 'usd',
                    product_data: { name: `28% Interest Penalty` },
                    unit_amount: interestPenalty,
                },
                quantity: 1,
            })
        }

        // 5. Generate the Custom Checkout Session
        const session = await stripe.checkout.sessions.create({
            customer: subData.stripe_customer_id,
            payment_method_types: ['card'],
            mode: 'payment', // This is a one-time payment to settle debt, NOT a new subscription!
            payment_intent_data: {
                setup_future_usage: 'off_session',
            },
            line_items: lineItems,
            success_url: `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?payment_success=true&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?payment_cancelled=true`,
            metadata: {
                // WE MUST PASS THESE SO OUR WEBHOOK KNOWS WHAT TO FIX LATER
                type: 'debt_settlement',
                userId: userId,
                invoiceId: openInvoice.id,
                subscriptionId: subData.stripe_subscription_id,
            }
        })

        return NextResponse.json({ url: session.url })

    } catch (error: any) {
        console.error('Pay Balance Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}