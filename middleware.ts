import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
    // 1. Create an unmodified response
    let supabaseResponse = NextResponse.next({
        request: {
            headers: request.headers,
        },
    })

    // 2. Create the Supabase client
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll()
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
                    supabaseResponse = NextResponse.next({
                        request,
                    })
                    cookiesToSet.forEach(({ name, value, options }) =>
                        supabaseResponse.cookies.set(name, value, options)
                    )
                },
            },
        }
    )

    // 3. Get the user session
    const { data: { user } } = await supabase.auth.getUser()

    const path = request.nextUrl.pathname

    // 4. Role-Based Routing Logic
    if (!user && (path.startsWith('/admin') || path.startsWith('/dashboard'))) {
        // If not logged in, kick them to the login page
        return NextResponse.redirect(new URL('/login', request.url))
    }

    if (user) {
        // Fetch the user's role from the profiles table
        const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('user_id', user.id)
            .single()

        const role = profile?.role

        // If a Customer tries to access the Admin panel, kick them to their dashboard
        if (role === 'Customer' && path.startsWith('/admin')) {
            return NextResponse.redirect(new URL('/dashboard', request.url))
        }

        // If an Admin logs in and goes to the login page, push them to the dashboard
        if (role === 'Admin' && path === '/login') {
            return NextResponse.redirect(new URL('/dashboard', request.url))
        }
    }

    return supabaseResponse
}

// 5. Tell Next.js which routes to run this middleware on
export const config = {
    matcher: [
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
}