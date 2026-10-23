import { createClient } from '@supabase/supabase-js'
import { sendCustomerReminders } from '@/utils/mobilePush'

export const maxDuration = 300
export async function GET(request: Request) {
    if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    try {
        const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
        const result = await sendCustomerReminders(db)
        return Response.json(result)
    } catch (error) {
        console.error('Mobile notification cron failed', error)
        return Response.json({ error: 'Mobile notifications failed' }, { status: 500 })
    }
}
