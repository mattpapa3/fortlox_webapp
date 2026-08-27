'use client'

import { useEffect } from 'react'
import { QRCodeCanvas } from 'qrcode.react'

interface QrCodeModalProps {
    isOpen: boolean;
    onClose: () => void;
    box: any;
}

export default function QrCodeModal({ isOpen, onClose, box }: QrCodeModalProps) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isOpen) {
                onClose()
            }
        }
        if (isOpen) {
            document.addEventListener('keydown', handleKeyDown)
        }
        return () => {
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [isOpen, onClose])

    if (!isOpen || !box || !box.qr_code) return null;

    const downloadQRCode = () => {
        const canvas = document.getElementById('qr-code-canvas') as HTMLCanvasElement
        if (!canvas) return

        const pngUrl = canvas.toDataURL('image/png').replace('image/png', 'image/octet-stream')
        const downloadLink = document.createElement('a')
        downloadLink.href = pngUrl
        downloadLink.download = `FortLox-Box-${box.admin_name || box.size}.png`
        document.body.appendChild(downloadLink)
        downloadLink.click()
        document.body.removeChild(downloadLink)
    }

    return (
        <div
            className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-code-modal-title"
        >
            <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl text-center">
                <div className="flex justify-between items-center mb-6">
                    <h2 id="qr-code-modal-title" className="text-2xl font-black text-[#1d3557]">Box Label</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close dialog"
                        className="text-[#5f665f] hover:text-black font-bold text-xl"
                    >
                        &times;
                    </button>
                </div>

                <div className="flex justify-center bg-white p-4 border border-[#d9dfda] rounded-xl mb-6">
                    <QRCodeCanvas
                        id="qr-code-canvas"
                        value={box.qr_code}
                        size={200}
                        level={"H"}
                    />
                </div>

                <p className="text-xs text-[#5f665f] break-all mb-6">
                    {box.qr_code}
                </p>

                <button
                    type="button"
                    onClick={downloadQRCode}
                    className="w-full py-4 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md"
                >
                    Download
                </button>
            </div>
        </div>
    )
}
