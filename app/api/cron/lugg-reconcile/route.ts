import { getLuggRuntime, luggAvailable } from '@/utils/lugg/runtime'
import { isLuggSchemaReady } from '@/utils/lugg/config'

export const maxDuration = 300

/** Every ~5 minutes: finish/expire abandoned checkouts, flag stuck bookings, poll Lugg for missed webhooks. */
export async function GET(request: Request) {
    const secret = process.env.CRON_SECRET
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }
    // Keeps running after delivery is switched off, so trips already booked still settle.
    if (!luggAvailable() && !isLuggSchemaReady()) return Response.json({ skipped: true })
    try {
        return Response.json(await getLuggRuntime().service.reconcile())
    } catch (error) {
        console.error('Lugg reconcile cron failed', error)
        return Response.json({ error: 'Unable to reconcile Lugg trips' }, { status: 500 })
    }
}
