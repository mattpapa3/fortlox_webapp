'use client'

import { useEffect, useState } from 'react'
import QrScanner from '@/components/QrScanner'
import { parseLabelCode } from '@/utils/qrLabels'

interface LinkLabelModalProps {
    box: { box_id: string; admin_name?: string | null; size?: string | null } | null
    currentCode: string | null
    onClose: () => void
    onChange: (boxId: string, code: string | null) => void
}

// Scan (or type) the sticker on a box to link it to that box, or unlink the current one.
export default function LinkLabelModal({ box, currentCode, onClose, onChange }: LinkLabelModalProps) {
    const [typed, setTyped] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [onClose])

    if (!box) return null

    const link = async (input: string) => {
        if (busy) return
        const code = parseLabelCode(input)
        if (!code) return setError(`"${input.slice(0, 60)}" is not a Fort Lox label.`)
        setBusy(true)
        setError(null)
        try {
            const res = await fetch(`/api/admin/qr-labels/${code}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ boxId: box.box_id }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(json.error || 'Unable to link this label.')
            onChange(box.box_id, code)
            onClose()
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Unable to link this label.')
        } finally {
            setBusy(false)
        }
    }

    const unlink = async () => {
        if (!currentCode || busy) return
        setBusy(true)
        setError(null)
        try {
            const res = await fetch(`/api/admin/qr-labels/${currentCode}`, { method: 'DELETE' })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(json.error || 'Unable to unlink this label.')
            onChange(box.box_id, null)
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Unable to unlink this label.')
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="link-label-title">
            <div className="bg-white rounded-[8px] max-w-sm w-full p-6 shadow-2xl">
                <div className="flex justify-between items-center mb-4">
                    <h2 id="link-label-title" className="text-2xl font-black text-[#1d3557]">Box Label</h2>
                    <button type="button" onClick={onClose} aria-label="Close dialog" className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
                </div>
                <p className="text-sm text-[#5f665f] mb-4">
                    {box.admin_name || `${box.size ?? ''} Box`}
                    {currentCode ? <> has label <span className="font-black text-[#111111]">{currentCode}</span>.</> : ' has no label yet.'}
                </p>

                {currentCode ? (
                    <button type="button" onClick={unlink} disabled={busy}
                        className="w-full py-3 rounded font-black text-[#b91c1c] border border-[#fecaca] hover:bg-red-50 transition disabled:opacity-50">
                        {busy ? 'Unlinking…' : `Unlink ${currentCode}`}
                    </button>
                ) : (
                    <>
                        <QrScanner onScan={link} paused={busy} />
                        <form className="flex gap-2 mt-4" onSubmit={e => { e.preventDefault(); link(typed) }}>
                            <input value={typed} onChange={e => setTyped(e.target.value)} placeholder="or type FX-00001"
                                className="flex-1 border border-[#d9dfda] rounded px-3 py-2 text-sm uppercase" aria-label="Label number" />
                            <button type="submit" disabled={busy || !typed.trim()}
                                className="px-4 py-2 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition disabled:opacity-50">
                                {busy ? '…' : 'Link'}
                            </button>
                        </form>
                    </>
                )}
                {error && <p className="text-sm font-bold text-[#b91c1c] mt-3" role="alert">{error}</p>}
            </div>
        </div>
    )
}
