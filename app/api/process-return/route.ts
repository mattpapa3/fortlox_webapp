import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { authenticateRequest, authorizeCustomer } from '@/utils/requestAuthorization'
import { processReturn } from '@/utils/processReturn'

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

export async function POST(request: Request) {
    const auth = await authenticateRequest(request, supabaseAdmin)
    if (auth.error) return auth.error
    try {
        const body = await request.json()
        const accessError = await authorizeCustomer(supabaseAdmin, auth.user!, body.userId)
        if (accessError) return accessError
        return processReturn(body)
    } catch {
        return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }
}
