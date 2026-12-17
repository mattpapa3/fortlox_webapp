// Web Mercator helpers for the tile map in the pickup/delivery screens (no map library needed).
// Pure functions so they can be unit tested and copied into the mobile app unchanged.

export type LatLng = { lat: number, lng: number }
export type Insets = { top: number, right: number, bottom: number, left: number }
export type MapView = { center: LatLng, zoom: number }

export const TILE_SIZE = 256
export const MIN_ZOOM = 3
export const MAX_ZOOM = 18

/** Position on the whole world map at zoom 0, in 0..1 units. */
export function project({ lat, lng }: LatLng) {
    const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat))
    const sin = Math.sin(clamped * Math.PI / 180)
    return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) }
}

export function unproject({ x, y }: { x: number, y: number }): LatLng {
    const lng = x * 360 - 180
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI
    return { lat, lng }
}

export const worldSize = (zoom: number) => TILE_SIZE * 2 ** zoom

/** Screen pixel of a point for a view, in a viewport of width w and height h. */
export function toScreen(point: LatLng, view: MapView, w: number, h: number) {
    const size = worldSize(view.zoom)
    const p = project(point), c = project(view.center)
    return { x: (p.x - c.x) * size + w / 2, y: (p.y - c.y) * size + h / 2 }
}

/** Moves the view by a screen drag of (dx, dy) pixels. */
export function panBy(view: MapView, dx: number, dy: number): MapView {
    const size = worldSize(view.zoom)
    const c = project(view.center)
    return { ...view, center: unproject({ x: c.x - dx / size, y: Math.max(0, Math.min(1, c.y - dy / size)) }) }
}

/**
 * The view that shows every point inside the free part of the viewport (the map not covered
 * by the sheet or header), with padding. One point is shown at `singleZoom`.
 */
export function fitView(points: LatLng[], w: number, h: number, insets: Insets, { padding = 48, singleZoom = 15, maxZoom = 17 } = {}): MapView | null {
    if (!points.length || w <= 0 || h <= 0) return null
    const xs = points.map(point => project(point).x), ys = points.map(point => project(point).y)
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
    const freeW = Math.max(60, w - insets.left - insets.right - 2 * padding)
    const freeH = Math.max(60, h - insets.top - insets.bottom - 2 * padding)
    let zoom: number
    if (maxX - minX < 1e-9 && maxY - minY < 1e-9) zoom = singleZoom
    else zoom = Math.log2(Math.min(freeW / ((maxX - minX) * TILE_SIZE || 1e-9), freeH / ((maxY - minY) * TILE_SIZE || 1e-9)))
    zoom = Math.max(MIN_ZOOM, Math.min(maxZoom, zoom))
    // Centre the points in the free rectangle, then shift the map centre to match.
    const size = worldSize(zoom)
    const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2
    const freeCx = insets.left + (w - insets.left - insets.right) / 2
    const freeCy = insets.top + (h - insets.top - insets.bottom) / 2
    const center = unproject({ x: midX - (freeCx - w / 2) / size, y: midY - (freeCy - h / 2) / size })
    return { center, zoom }
}

/** Tiles that cover the viewport, at a whole zoom level, with their screen position and size. */
export function visibleTiles(view: MapView, w: number, h: number) {
    // Round up: tiles are drawn at 50-100% of their size, so labels stay sharp (not stretched).
    const z = Math.max(0, Math.min(MAX_ZOOM, Math.ceil(view.zoom - 1e-6)))
    const scale = 2 ** (view.zoom - z)
    const tilePx = TILE_SIZE * scale
    const c = project(view.center)
    const n = 2 ** z
    const cx = c.x * n, cy = c.y * n // centre in tile units
    const x0 = Math.floor(cx - w / 2 / tilePx), x1 = Math.floor(cx + w / 2 / tilePx)
    const y0 = Math.max(0, Math.floor(cy - h / 2 / tilePx)), y1 = Math.min(n - 1, Math.floor(cy + h / 2 / tilePx))
    const tiles: { key: string, z: number, x: number, y: number, left: number, top: number, size: number }[] = []
    for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
            const wrapped = ((x % n) + n) % n
            tiles.push({ key: `${z}/${x}/${y}`, z, x: wrapped, y, left: (x - cx) * tilePx + w / 2, top: (y - cy) * tilePx + h / 2, size: tilePx })
        }
    }
    return tiles
}

/** Compass heading (0 = north, clockwise) from a to b. */
export function bearing(a: LatLng, b: LatLng) {
    const r = Math.PI / 180
    const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r)
    const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r)
    return (Math.atan2(y, x) / r + 360) % 360
}

export function interpolateView(from: MapView, to: MapView, t: number): MapView {
    const a = project(from.center), b = project(to.center)
    return { zoom: from.zoom + (to.zoom - from.zoom) * t, center: unproject({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) }
}

/** Tile URL from a template with {z} {x} {y}, optional {s} (subdomain) and {r} (@2x on retina). */
export function tileUrl(template: string, tile: { z: number, x: number, y: number }, retina: boolean) {
    const subdomain = 'abcd'[(tile.x + tile.y) % 4]
    return template.replace('{s}', subdomain).replace('{z}', String(tile.z)).replace('{x}', String(tile.x)).replace('{y}', String(tile.y)).replace('{r}', retina ? '@2x' : '')
}
