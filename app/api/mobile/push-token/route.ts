import { createClient } from '@supabase/supabase-js'

async function handle(request: Request, remove: boolean) {
    try {
        const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
        if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
        const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
        const { data: { user }, error } = await db.auth.getUser(token)
        if (error || !user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
        const body = await request.json().catch(() => null)
        if (!body || typeof body.token !== 'string' || !/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/.test(body.token)) {
            return Response.json({ error: 'Invalid Expo push token' }, { status: 400 })
        }
        const result = remove
            ? await db.from('mobile_push_devices').delete().eq('token', body.token).eq('user_id', user.id)
            : await db.from('mobile_push_devices').upsert({ token: body.token, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: 'token' })
        if (result.error) throw result.error
        return Response.json({ success: true })
    } catch (error) {
        console.error('Push device registration failed', error)
        return Response.json({ error: 'Unable to update notification device' }, { status: 500 })
    }
}
export const POST = (request: Request) => handle(request, false)
export const DELETE = (request: Request) => handle(request, true)
