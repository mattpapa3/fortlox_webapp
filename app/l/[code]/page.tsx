'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import { formatAddress, parseLabelCode, type LabelDetails } from '@/utils/qrLabels'

// Where a printed sticker's QR code lands. Admins see the box and customer; owners go to their box.
export default function LabelScanPage() {
    const router = useRouter()
    const params = useParams()
    const code = parseLabelCode(decodeURIComponent(String(params.code ?? '')))
    const supabase = useMemo(() => createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    ), [])

    const [label, setLabel] = useState<LabelDetails | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [slot, setSlot] = useState('')
    const [savingSlot, setSavingSlot] = useState(false)
    const [slotSaved, setSlotSaved] = useState(false)
    const [busy, setBusy] = useState(false)

    // Linking an unused label: pick the box from a search.
    const [boxes, setBoxes] = useState<any[]>([])
    const [query, setQuery] = useState('')

    const show = useCallback((next: LabelDetails) => {
        setLabel(next)
        setSlot(next.box?.slot ?? '')
    }, [])

    useEffect(() => {
        const load = async () => {
            if (!code) {
                setError('That is not a Fort Lox label.')
                return setLoading(false)
            }
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) return router.replace(`/login?next=${encodeURIComponent('/l/' + code)}`)
            const res = await fetch(`/api/admin/qr-labels/${code}`)
            const json = await res.json().catch(() => ({}))
            if (json.ownBoxId) return router.replace(`/box/${json.ownBoxId}`)
            if (!res.ok) {
                setError(json.error || 'Unable to load this label.')
                return setLoading(false)
            }
            show(json.label)
            if (!json.label.box) {
                const { data } = await supabase.from('boxes')
                    .select('box_id, admin_name, size, status, warehouse_storage, profiles(name)')
                    .order('created_at', { ascending: false })
                setBoxes(data ?? [])
            }
            setLoading(false)
        }
        load()
    }, [code, router, supabase, show])

    const call = async (method: 'POST' | 'PATCH' | 'DELETE', body?: object) => {
        setBusy(true)
        setError(null)
        try {
            const res = await fetch(`/api/admin/qr-labels/${code}`, {
                method,
                headers: body ? { 'Content-Type': 'application/json' } : undefined,
                body: body ? JSON.stringify(body) : undefined,
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(json.error || 'Something went wrong.')
            return json
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Something went wrong.')
            return null
        } finally {
            setBusy(false)
        }
    }

    const saveSlot = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingSlot(true)
        const json = await call('PATCH', { slot })
        setSavingSlot(false)
        if (json) {
            show(json.label)
            setSlotSaved(true)
            setTimeout(() => setSlotSaved(false), 2000)
        }
    }

    const linkBox = async (boxId: string) => {
        const json = await call('POST', { boxId })
        if (json) show(json.label)
    }

    const unlink = async () => {
        const json = await call('DELETE')
        if (json) window.location.reload()
    }

    const matches = query.trim()
        ? boxes.filter(b => [b.admin_name, b.size, b.warehouse_storage, b.profiles?.name]
            .some(v => String(v ?? '').toLowerCase().includes(query.trim().toLowerCase()))).slice(0, 20)
        : []

    const field = (title: string, value: React.ReactNode) => (
        <div className="py-3 border-b border-[#eef1ee] last:border-0">
            <div className="text-xs font-bold uppercase tracking-wider text-[#5f665f]">{title}</div>
            <div className="text-base font-bold text-[#111111] whitespace-pre-line mt-0.5">{value || <span className="text-[#9aa19a] font-normal">Not on file</span>}</div>
        </div>
    )

    return (
        <div className="min-h-screen bg-[#f5f7f2]">
            <Navbar />
            <main className="max-w-lg mx-auto px-4 pt-28 pb-16">
                <div className="flex items-center justify-between mt-4 mb-4">
                    <h1 className="!text-3xl !font-black text-[#1d3557]">{code ?? 'Label'}</h1>
                    {label && <Link href="/dashboard/labels" className="text-sm font-bold text-[#1b58a6]">All labels</Link>}
                </div>

                {loading && <p className="text-[#5f665f]">Loading…</p>}
                {error && <p className="bg-red-50 border border-red-100 text-[#b91c1c] font-bold rounded p-3 mb-4" role="alert">{error}</p>}

                {label?.box && (
                    <>
                        <section className="bg-white rounded-[8px] border border-[#d9dfda] p-5 mb-4">
                            <form onSubmit={saveSlot} className="mb-2">
                                <label htmlFor="slot" className="text-xs font-bold uppercase tracking-wider text-[#5f665f]">Warehouse slot</label>
                                <div className="flex gap-2 mt-1">
                                    <input id="slot" value={slot} onChange={e => setSlot(e.target.value)} placeholder="e.g. A-12"
                                        className="flex-1 border border-[#d9dfda] rounded px-3 py-3 text-lg font-black" />
                                    <button type="submit" disabled={savingSlot || slot === (label.box.slot ?? '')}
                                        className="px-5 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition disabled:opacity-40">
                                        {savingSlot ? '…' : slotSaved ? 'Saved' : 'Save'}
                                    </button>
                                </div>
                            </form>
                            {field('Box', label.box.name)}
                            {field('Size', label.box.size)}
                            {field('Status', label.box.status?.replace('_', ' '))}
                            {label.box.notes && field('Notes', label.box.notes)}
                        </section>

                        <section className="bg-white rounded-[8px] border border-[#d9dfda] p-5 mb-4">
                            {field('First name', label.customer?.firstName)}
                            {field('Last name', label.customer?.lastName)}
                            {field('Phone', label.customer?.phone)}
                            {field('Email', label.customer?.email)}
                            {field(label.shipping?.source === 'profile' ? 'Shipping address (from profile)' : 'Shipping address', formatAddress(label.shipping))}
                            {field('Billing address', formatAddress(label.billing))}
                        </section>

                        <div className="flex gap-2">
                            <Link href={`/box/${label.box.id}`} className="flex-1 text-center py-3 rounded font-black text-white bg-[#1d3557]">Open box</Link>
                            {label.customer && <Link href={`/dashboard/customer/${label.customer.id}`} className="flex-1 text-center py-3 rounded font-black border border-[#d9dfda] bg-white text-[#1d3557]">Customer</Link>}
                        </div>
                        <button type="button" onClick={unlink} disabled={busy} className="w-full mt-6 text-sm font-bold text-[#b91c1c] disabled:opacity-50">
                            Unlink this label from the box
                        </button>
                    </>
                )}

                {label && !label.box && (
                    <section className="bg-white rounded-[8px] border border-[#d9dfda] p-5">
                        <p className="font-bold text-[#111111] mb-3">This label isn’t on a box yet. Find the box to link it to:</p>
                        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Customer name, box name or slot" autoFocus
                            className="w-full border border-[#d9dfda] rounded px-3 py-3 mb-3" />
                        <ul className="divide-y divide-[#eef1ee]">
                            {matches.map(b => (
                                <li key={b.box_id}>
                                    <button type="button" disabled={busy} onClick={() => linkBox(b.box_id)}
                                        className="w-full text-left py-3 flex justify-between gap-3 hover:bg-[#f5f7f2] disabled:opacity-50">
                                        <span>
                                            <span className="font-black text-[#111111]">{b.profiles?.name ?? 'Unknown customer'}</span>
                                            <span className="block text-sm text-[#5f665f]">{b.admin_name} · {b.size}{b.warehouse_storage ? ` · ${b.warehouse_storage}` : ''}</span>
                                        </span>
                                        <span className="font-black text-[#1b58a6] self-center">Link</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                        {query.trim() && !matches.length && <p className="text-sm text-[#5f665f]">No boxes match.</p>}
                        <p className="text-xs text-[#5f665f] mt-4">You can also link labels from a customer order: open the order and tap “Label” on the box.</p>
                    </section>
                )}
            </main>
        </div>
    )
}
