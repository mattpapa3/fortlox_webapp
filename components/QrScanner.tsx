'use client'

import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'

// Reads QR codes from the device camera (rear camera on phones). Calls onScan once per new code seen.
export default function QrScanner({ onScan, paused = false }: { onScan: (text: string) => void; paused?: boolean }) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const onScanRef = useRef(onScan)
    const pausedRef = useRef(paused)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => { onScanRef.current = onScan }, [onScan])
    useEffect(() => { pausedRef.current = paused }, [paused])

    useEffect(() => {
        let stream: MediaStream | null = null
        let frame = 0
        let stopped = false
        let lastText = ''
        let lastAt = 0

        const tick = () => {
            if (stopped) return
            const video = videoRef.current
            const canvas = canvasRef.current
            if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && !pausedRef.current) {
                // Scan a downscaled frame: fast enough on phones, still plenty for a sticker.
                const scale = Math.min(1, 640 / video.videoWidth)
                canvas.width = Math.round(video.videoWidth * scale)
                canvas.height = Math.round(video.videoHeight * scale)
                const ctx = canvas.getContext('2d', { willReadFrequently: true })
                if (ctx) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
                    const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
                    const result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })
                    const now = Date.now()
                    if (result?.data && (result.data !== lastText || now - lastAt > 3000)) {
                        lastText = result.data
                        lastAt = now
                        onScanRef.current(result.data)
                    }
                }
            }
            frame = requestAnimationFrame(tick)
        }

        const camera = navigator.mediaDevices?.getUserMedia
            ? navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
            : Promise.reject(new Error('No camera API'))
        camera
            .then(s => {
                if (stopped) return s.getTracks().forEach(t => t.stop())
                stream = s
                const video = videoRef.current
                if (!video) return
                video.srcObject = s
                video.setAttribute('playsinline', 'true')
                video.play().catch(() => {})
                frame = requestAnimationFrame(tick)
            })
            .catch(() => setError('Camera unavailable. Allow camera access, or type the label number below.'))

        return () => {
            stopped = true
            cancelAnimationFrame(frame)
            stream?.getTracks().forEach(t => t.stop())
        }
    }, [])

    return (
        <div className="relative w-full aspect-square bg-black rounded-xl overflow-hidden">
            <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
            <canvas ref={canvasRef} className="hidden" />
            {!error && <div className="absolute inset-[18%] border-4 border-white/80 rounded-xl pointer-events-none" />}
            {error && (
                <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm font-bold text-white">
                    {error}
                </div>
            )}
        </div>
    )
}
