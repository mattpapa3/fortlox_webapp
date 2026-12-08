'use client'
/* eslint-disable @next/next/no-img-element -- map tiles are plain images from the tile server */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fitView, interpolateView, panBy, tileUrl, toScreen, visibleTiles, type Insets, type LatLng, type MapView } from '@/utils/lugg/mapMath'

// A small slippy map: OpenStreetMap-based raster tiles, markers and lines, fitted into the part
// of the screen the sheet does not cover. No map library or API key is needed for the demo.
// NEXT_PUBLIC_MAP_TILE_URL can point at any {z}/{x}/{y} raster source (Mapbox, MapTiler...) later.

// Standard OpenStreetMap tiles: free for light use with attribution (tile usage policy), fine for the local demo.
// Production should use a keyed provider (Mapbox, MapTiler, Google) through NEXT_PUBLIC_MAP_TILE_URL.
const DEFAULT_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const TILE_TEMPLATE = process.env.NEXT_PUBLIC_MAP_TILE_URL || DEFAULT_TILES
const POMPANO_BEACH: LatLng = { lat: 26.2379, lng: -80.1248 }

export type MapMarker = { id: string, at: LatLng, node: ReactNode, z?: number }
export type MapLine = { id: string, points: LatLng[], color: string, width: number, dash?: string, casing?: string }

type Props = {
    fit: LatLng[]
    /** Change this to re-fit the camera (e.g. a new screen or a new crew position). */
    fitKey: string
    getInsets: () => Insets
    markers?: MapMarker[]
    lines?: MapLine[]
    singleZoom?: number
    maxZoom?: number
}

export default function TileMap({ fit, fitKey, getInsets, markers = [], lines = [], singleZoom = 15, maxZoom = 17 }: Props) {
    const box = useRef<HTMLDivElement>(null)
    const [size, setSize] = useState({ w: 0, h: 0 })
    const [view, setView] = useState<MapView>({ center: POMPANO_BEACH, zoom: 12 })
    const viewRef = useRef(view)
    const anim = useRef(0)
    const userMoved = useRef(false)
    const drag = useRef<{ x: number, y: number, id: number } | null>(null)
    const [dragging, setDragging] = useState(false)
    const [retina, setRetina] = useState(false)
    const fitRef = useRef(fit)
    useLayoutEffect(() => { fitRef.current = fit }, [fit])

    const apply = useCallback((next: MapView) => { viewRef.current = next; setView(next) }, [])

    const animateTo = useCallback((target: MapView) => {
        cancelAnimationFrame(anim.current)
        const from = viewRef.current, started = performance.now(), duration = 700
        const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        if (reduce) return apply(target)
        const step = (time: number) => {
            const t = Math.min(1, (time - started) / duration)
            apply(interpolateView(from, target, 1 - (1 - t) ** 3))
            if (t < 1) anim.current = requestAnimationFrame(step)
        }
        anim.current = requestAnimationFrame(step)
    }, [apply])

    const refit = useCallback((animate: boolean) => {
        const el = box.current
        if (!el || !fitRef.current.length) return
        const target = fitView(fitRef.current, el.clientWidth, el.clientHeight, getInsets(), { singleZoom, maxZoom })
        if (!target) return
        if (animate) animateTo(target); else apply(target)
    }, [animateTo, apply, getInsets, maxZoom, singleZoom])

    useLayoutEffect(() => {
        const el = box.current
        if (!el) return
        const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
        measure()
        setRetina(window.devicePixelRatio > 1)
        const observer = new ResizeObserver(() => { measure(); if (!userMoved.current) refit(false) })
        observer.observe(el)
        return () => observer.disconnect()
    }, [refit])

    // Re-fit when the screen or the data changes (wait a frame so the sheet has its new size).
    useEffect(() => {
        userMoved.current = false
        const frame = requestAnimationFrame(() => refit(true))
        // The sheet can still be growing (content or max-height transition): fit again once it settles.
        const settle = setTimeout(() => { if (!userMoved.current) refit(true) }, 550)
        return () => { cancelAnimationFrame(frame); clearTimeout(settle) }
    }, [fitKey, refit])

    useEffect(() => () => cancelAnimationFrame(anim.current), [])

    function onPointerDown(event: React.PointerEvent) {
        if (event.button !== 0) return
        drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
        ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
        cancelAnimationFrame(anim.current)
        setDragging(true)
    }
    function onPointerMove(event: React.PointerEvent) {
        const current = drag.current
        if (!current || current.id !== event.pointerId) return
        const dx = event.clientX - current.x, dy = event.clientY - current.y
        if (Math.abs(dx) + Math.abs(dy) < 1) return
        drag.current = { ...current, x: event.clientX, y: event.clientY }
        userMoved.current = true
        apply(panBy(viewRef.current, dx, dy))
    }
    function onPointerUp() { drag.current = null; setDragging(false) }
    function onWheel(event: React.WheelEvent) {
        userMoved.current = true
        cancelAnimationFrame(anim.current)
        const zoom = Math.max(3, Math.min(18, viewRef.current.zoom - event.deltaY / 400))
        apply({ ...viewRef.current, zoom })
    }

    const { w, h } = size
    const tiles = w && h ? visibleTiles(view, w, h) : []
    const path = (points: LatLng[]) => points.map((point, i) => {
        const p = toScreen(point, view, w, h)
        return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    }).join(' ')

    return (
        <div ref={box} className={`map${dragging ? ' dragging' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
            onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onWheel={onWheel} aria-label="Map" role="img">
            {tiles.map(tile => (
                <img key={tile.key} className="tile" alt="" draggable={false} src={tileUrl(TILE_TEMPLATE, tile, retina)}
                    style={{ left: tile.left, top: tile.top, width: tile.size + 0.5, height: tile.size + 0.5 }} />
            ))}
            {w > 0 && (
                <svg className="lines" width={w} height={h}>
                    {lines.filter(line => line.points.length > 1).map(line => (
                        <g key={line.id} fill="none" strokeLinecap="round" strokeLinejoin="round">
                            {line.casing && <path d={path(line.points)} stroke={line.casing} strokeWidth={line.width + 6} />}
                            <path d={path(line.points)} stroke={line.color} strokeWidth={line.width} strokeDasharray={line.dash} />
                        </g>
                    ))}
                </svg>
            )}
            {w > 0 && markers.map(marker => {
                const p = toScreen(marker.at, view, w, h)
                return <div key={marker.id} className="mk" style={{ transform: `translate(${p.x}px, ${p.y}px)`, zIndex: marker.z ?? 1 }}>{marker.node}</div>
            })}
            <div className="attr" onPointerDown={event => event.stopPropagation()}>
                © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors
            </div>
        </div>
    )
}
