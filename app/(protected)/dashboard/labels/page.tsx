'use client'

import { useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'
import Navbar from '@/components/Navbar'
import { LABEL_BASE_URL, LABEL_COUNT, labelCode, labelUrl, parseLabelCode } from '@/utils/qrLabels'

type Row = { code: string; boxId: string | null; linkedAt: string | null; boxName: string | null; size: string | null; slot: string | null; customerName: string | null }

// Admin: every box label, which box it is on, and print sheets for the stickers.
export default function LabelsPage() {
    const router = useRouter()
    const supabase = useMemo(() => createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    ), [])
    const [rows, setRows] = useState<Row[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [filter, setFilter] = useState<'all' | 'linked' | 'free'>('all')
    const [query, setQuery] = useState('')
    const [from, setFrom] = useState('1')
    const [to, setTo] = useState(String(LABEL_COUNT))

    useEffect(() => {
        const load = async () => {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) return router.replace('/login')
            const res = await fetch('/api/admin/qr-labels')
            const json = await res.json().catch(() => ({}))
            if (res.status === 403) return router.replace('/dashboard')
            if (!res.ok) setError(json.error || 'Unable to load labels.')
            else setRows(json.labels)
            setLoading(false)
        }
        load()
    }, [router, supabase])

    const linked = rows.filter(r => r.boxId).length
    const shown = rows.filter(r =>
        (filter === 'all' || (filter === 'linked') === Boolean(r.boxId)) &&
        (!query.trim() || [r.code, r.customerName, r.boxName, r.slot].some(v => String(v ?? '').toLowerCase().includes(query.trim().toLowerCase()))))

    const start = Math.max(1, Math.min(LABEL_COUNT, parseInt(from, 10) || 1))
    const end = Math.max(start, Math.min(LABEL_COUNT, parseInt(to, 10) || start))
    const printCodes = Array.from({ length: end - start + 1 }, (_, i) => labelCode(start + i))

    // For a print shop's variable-data run: one row per sticker.
    const downloadCsv = () => {
        const csv = ['label,qr_url', ...printCodes.map(c => `${c},${labelUrl(c)}`)].join('\n')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
        a.download = `fortlox-labels-${printCodes[0]}-to-${printCodes[printCodes.length - 1]}.csv`
        a.click()
        URL.revokeObjectURL(a.href)
    }

    const openLabel = (e: React.FormEvent) => {
        e.preventDefault()
        const code = parseLabelCode(query)
        if (code) router.push(`/l/${code}`)
    }

    return (
        <div className="min-h-screen bg-[#f5f7f2]">
            <style>{`
                @page { size: letter; margin: 0.5in 0.25in; }
            `}</style>
            <div className="print:hidden">
                <Navbar />
                <main className="max-w-5xl mx-auto px-4 pt-28 pb-16">
                    <div className="flex flex-wrap items-end justify-between gap-4 mt-4 mb-6">
                        <div>
                            <Link href="/dashboard" className="text-sm font-bold text-[#1b58a6]">← Dashboard</Link>
                            <h1 className="!text-3xl !font-black text-[#1d3557] mt-1">Box Labels</h1>
                            <p className="text-[#5f665f]">{loading ? 'Loading…' : `${linked} of ${rows.length} labels are on boxes · ${rows.length - linked} free`}</p>
                        </div>
                    </div>

                    <section className="bg-white rounded-[8px] border border-[#d9dfda] p-5 mb-6">
                        <h2 className="!text-lg !font-black text-[#111111] !mb-1">Print stickers</h2>
                        <p className="text-sm text-[#5f665f] mb-4">2 × 2 in labels, 20 per letter page. Each QR opens {LABEL_BASE_URL}/l/FX-…</p>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold">From FX-</span>
                            <input value={from} onChange={e => setFrom(e.target.value)} inputMode="numeric" className="w-24 border border-[#d9dfda] rounded px-2 py-2" aria-label="First label number" />
                            <span className="text-sm font-bold">to FX-</span>
                            <input value={to} onChange={e => setTo(e.target.value)} inputMode="numeric" className="w-24 border border-[#d9dfda] rounded px-2 py-2" aria-label="Last label number" />
                            <span className="text-sm text-[#5f665f]">({printCodes.length} labels, {Math.ceil(printCodes.length / 20)} pages)</span>
                            <button type="button" onClick={() => window.print()} className="ml-auto px-4 py-2 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition">Print sheet</button>
                            <button type="button" onClick={downloadCsv} className="px-4 py-2 rounded font-black border border-[#d9dfda] text-[#1d3557] hover:border-[#1d3557] transition">Download CSV</button>
                        </div>
                    </section>

                    {error && <p className="bg-red-50 border border-red-100 text-[#b91c1c] font-bold rounded p-3 mb-4" role="alert">{error}</p>}

                    <form onSubmit={openLabel} className="flex flex-wrap gap-2 mb-3">
                        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search label, customer, box or slot"
                            className="flex-1 min-w-[200px] border border-[#d9dfda] rounded px-3 py-2" />
                        {(['all', 'linked', 'free'] as const).map(f => (
                            <button key={f} type="button" onClick={() => setFilter(f)}
                                className={`px-3 py-2 rounded text-sm font-bold border ${filter === f ? 'bg-[#1d3557] text-white border-[#1d3557]' : 'bg-white border-[#d9dfda] text-[#5f665f]'}`}>
                                {f === 'all' ? 'All' : f === 'linked' ? 'On a box' : 'Free'}
                            </button>
                        ))}
                    </form>

                    <div className="bg-white rounded-[8px] border border-[#d9dfda] overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-[#f5f7f2] text-left text-xs uppercase tracking-wider text-[#5f665f]">
                                <tr><th className="p-3">QR</th><th className="p-3">Label</th><th className="p-3">Customer</th><th className="p-3">Box</th><th className="p-3">Size</th><th className="p-3">Slot</th></tr>
                            </thead>
                            <tbody className="divide-y divide-[#eef1ee]">
                                {shown.slice(0, 200).map(r => (
                                    <tr key={r.code} className="hover:bg-[#f5f7f2] cursor-pointer" onClick={() => router.push(`/l/${r.code}`)}>
                                        <td className="p-2"><QRCodeSVG value={labelUrl(r.code)} level="M" marginSize={0} style={{ width: 56, height: 56 }} /></td>
                                        <td className="p-3 font-black text-[#1d3557]">{r.code}</td>
                                        <td className="p-3">{r.customerName ?? (r.boxId ? '—' : <span className="text-[#9aa19a]">Free</span>)}</td>
                                        <td className="p-3">{r.boxName ?? ''}</td>
                                        <td className="p-3">{r.size ?? ''}</td>
                                        <td className="p-3 font-bold">{r.slot ?? ''}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {shown.length > 200 && <p className="p-3 text-xs text-[#5f665f]">Showing 200 of {shown.length}. Search to narrow down.</p>}
                    </div>
                </main>
            </div>

            {/* Print-only: letter pages of 4 × 5 two-inch squares. */}
            <div className="hidden print:block">
                {Array.from({ length: Math.ceil(printCodes.length / 20) }, (_, p) => printCodes.slice(p * 20, p * 20 + 20)).map((page, p) => (
                    <div key={p} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 2in)', gridAutoRows: '2in', justifyContent: 'center', breakAfter: 'page' }}>
                        {page.map(c => (
                            <div key={c} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                                <QRCodeSVG value={labelUrl(c)} level="M" marginSize={0} style={{ width: '1.35in', height: '1.35in' }} />
                                <div style={{ fontFamily: 'Arial, sans-serif', fontWeight: 900, fontSize: '15pt', letterSpacing: '0.5pt', marginTop: '0.06in', color: '#000' }}>{c}</div>
                                <div style={{ fontFamily: 'Arial, sans-serif', fontSize: '6.5pt', color: '#000' }}>FORT LOX STORAGE</div>
                            </div>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    )
}
