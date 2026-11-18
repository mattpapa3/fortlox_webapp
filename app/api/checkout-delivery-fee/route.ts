import { authenticateRequest, authorizeCustomer, authorizeBoxes } from '@/utils/requestAuthorization'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { mobileCheckoutReturnUrl } from '@/utils/mobileCheckoutReturnUrl'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-06-24.dahlia',
})

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Helper to chunk strings into 500 character pieces for Stripe metadata
function chunkString(str: string, size: number): string[] {
    const numChunks = Math.ceil(str.length / size)
    const chunks = new Array(numChunks)
    for (let i = 0, o = 0; i < numChunks; ++i, o += size) {
        chunks[i] = str.substring(o, o + size)
    }
    return chunks
}

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const body = await request.json()
        const { userId, selectedBoxes, logistics, returnUrl, quantity = 1 } = body
        const accessError = await authorizeCustomer(supabaseAdmin, auth.user!, userId)
        if (accessError) return accessError

        const boxError = await authorizeBoxes(supabaseAdmin, userId, Array.isArray(selectedBoxes) ? selectedBoxes.map((box: any) => box?.box_id) : null)
        if (boxError) return boxError

        // 1. Get the customer ID
        const { data: existingCustomer, error } = await supabaseAdmin
            .from('subscriptions')
            .select('stripe_customer_id')
            .eq('user_id', userId)
            .single()
            
        if (error || !existingCustomer) {
            throw new Error("Could not find subscription for user.")
        }

        // 2. Prepare metadata
        const metadata: any = {
            type: 'cancellation_fee',
            userId: userId,
            logistics: JSON.stringify(logistics),
        }

        // Chunk selectedBoxes to bypass Stripe's 500 character limit per key
        const boxesString = JSON.stringify(selectedBoxes)
        const boxChunks = chunkString(boxesString, 450) // 450 to be safe
        
        boxChunks.forEach((chunk, index) => {
            metadata[`selectedBoxes_part_${index}`] = chunk
        })
        metadata[`selectedBoxes_chunks`] = boxChunks.length.toString()

        // 3. Create the Checkout Session
        const sessionConfig: Stripe.Checkout.SessionCreateParams = {
            payment_method_types: ['card'],
            mode: 'payment', // One-time payment
            customer: existingCustomer.stripe_customer_id,
            line_items: [
                {
                    price: process.env.STRIPE_PRICE_DELIVERY_FEE_ONE_OFF,
                    quantity: quantity,
                }
            ],
            success_url: mobileCheckoutReturnUrl(returnUrl, 'account', 'success') || `${process.env.NEXT_PUBLIC_SITE_URL}/account?cancellation_success=true&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: mobileCheckoutReturnUrl(returnUrl, 'account', 'cancelled') || `${process.env.NEXT_PUBLIC_SITE_URL}/account`,
            metadata: metadata
        }

        const session = await stripe.checkout.sessions.create(sessionConfig)

        return NextResponse.json({ url: session.url })

    } catch (error: any) {
        console.error('Stripe Checkout Error:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
