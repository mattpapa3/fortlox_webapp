import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

const denied = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function isAdmin(db: SupabaseClient, user: User): Promise<boolean> {
    const { data, error } = await db.from('profiles').select('role').eq('user_id', user.id).single()
    return !error && data?.role === 'Admin'
}

// Browser requests use the existing session cookie; native clients send their access token.
// An invalid bearer token must never fall back to a browser session.
export async function authenticateRequest(request: Request, db: SupabaseClient, adminOnly = false) {
    let user: User | null = null
    try {
        const authorization = request.headers.get('authorization')
        if (authorization !== null) {
            const token = authorization.match(/^Bearer\s+(\S+)$/i)?.[1]
            if (!token) return { user: null, error: denied('Please sign in again.', 401) }
            const result = await db.auth.getUser(token)
            if (!result.error) user = result.data.user
        } else {
            const origin = request.headers.get('origin')
            if (origin && origin !== new URL(request.url).origin) {
                return { user: null, error: denied('Request origin is not allowed.', 403) }
            }
            const store = await cookies()
            const client = createServerClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL!,
                (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
                { cookies: {
                    getAll: () => store.getAll(),
                    setAll: values => values.forEach(({ name, value, options }) => store.set(name, value, options)),
                } },
            )
            const result = await client.auth.getUser()
            if (!result.error) user = result.data.user
        }
    } catch {
        return { user: null, error: denied('Please sign in again.', 401) }
    }
    if (!user) return { user: null, error: denied('Please sign in again.', 401) }
    if (adminOnly && !await isAdmin(db, user)) {
        return { user: null, error: denied('Only admins can perform this action.', 403) }
    }
    return { user, error: null }
}

export async function authorizeCustomer(db: SupabaseClient, user: User, customerId: unknown) {
    if (typeof customerId !== 'string' || !customerId.trim()) return denied('A customer ID is required.', 400)
    if (user.id === customerId || await isAdmin(db, user)) return null
    return denied('You do not have permission to access this customer.', 403)
}

export async function authorizeResource(db: SupabaseClient, user: User, table: 'orders' | 'subscriptions', column: string, id: unknown) {
    if (typeof id !== 'string' || !id.trim()) return denied('A valid resource ID is required.', 400)
    const { data, error } = await db.from(table).select('user_id').eq(column, id).single()
    if (error || !data) return denied('Record not found.', 404)
    return authorizeCustomer(db, user, data.user_id)
}

export async function authorizeBoxes(db: SupabaseClient, customerId: string, ids: unknown) {
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id)) {
        return denied('Invalid box selection.', 400)
    }
    const uniqueIds = [...new Set(ids)]
    if (!uniqueIds.length) return null
    const { data, error } = await db.from('boxes').select('box_id').eq('user_id', customerId).in('box_id', uniqueIds)
    if (error || data?.length !== uniqueIds.length) return denied('The selected boxes do not belong to this customer.', 403)
    return null
}
