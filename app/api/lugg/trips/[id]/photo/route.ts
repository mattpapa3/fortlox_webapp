import { NextResponse, type NextRequest } from 'next/server'
import { authenticateCaller, errorResponse, getLuggRuntime, luggAvailable, notAvailable } from '@/utils/lugg/runtime'

export const dynamic = 'force-dynamic'

// Only the partner's own photo hosts are fetched (no open proxy).
// S3 hosts only (bucket.s3.amazonaws.com, bucket.s3.us-east-1.amazonaws.com, s3-us-west-2.amazonaws.com),
// not every AWS endpoint. Confirm Lugg's production photo host before launch.
const ALLOWED_HOST = /(^|\.)lugg\.com$|(^|\.)s3([.-][a-z0-9-]+)*\.amazonaws\.com$/i
// Raster images only: an SVG served from our domain could run script if opened directly.
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'])
const MAX_BYTES = 15 * 1024 * 1024

// GET ?n=0 -> the crew's proof photo, served from our domain so the partner's URL never reaches the browser.
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    if (!luggAvailable()) return notAvailable()
    try {
        const runtime = getLuggRuntime()
        const { caller, error } = await authenticateCaller(request, runtime)
        if (error) return error
        const { id } = await ctx.params
        const trip = await runtime.store.getTrip(id)
        const notFound = NextResponse.json({ error: 'Photo not found.' }, { status: 404 })
        if (!trip || (trip.userId !== caller!.userId && !caller!.isAdmin)) return notFound
        const index = Number(request.nextUrl.searchParams.get('n') ?? 0)
        const source = Number.isInteger(index) && index >= 0 ? trip.proofPhotoUrls?.[index] : undefined
        if (!source) return notFound
        const url = new URL(source)
        if (url.protocol !== 'https:' || !ALLOWED_HOST.test(url.hostname)) return notFound
        const upstream = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' })
        const type = (upstream.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
        const length = Number(upstream.headers.get('content-length') ?? 0)
        if (!upstream.ok || !ALLOWED_TYPES.has(type) || length > MAX_BYTES) return notFound
        const bytes = await upstream.arrayBuffer()
        if (bytes.byteLength > MAX_BYTES) return notFound
        return new NextResponse(bytes, { headers: {
            'Content-Type': type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
        } })
    } catch (error) {
        return errorResponse(error)
    }
}
