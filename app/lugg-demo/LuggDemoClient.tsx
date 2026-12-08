'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import PickupDeliveryFlow from '@/components/lugg/designA/PickupDeliveryFlow'

// LOCAL DEMO: the customer sees the design A pickup and delivery experience. The demo
// controls and the staff view sit behind a small "Demo" button.

type DemoMessage = { at: string, channel: string, audience: string, to: string, subject: string, body: string }
type DemoState = { customer: { name: string, hasDeliveryAddOn: boolean }, messages: DemoMessage[] }

const DEMO_ADDRESS = { street: '2401 NE 14th St', city: 'Pompano Beach', state: 'FL', zip: '33062' }

export function DemoBanner({ view }: { view: 'customer' | 'admin' }) {
    return (
        <div className="bg-[#1d3557] text-white">
            <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div><b>Fort Lox delivery · local demo</b> — partner sandbox with a simulated crew, Stripe test mode, local demo data (no live database).</div>
                <div className="flex gap-3">
                    <Link href="/lugg-demo" className={view === 'customer' ? 'font-bold underline' : 'hover:underline'}>Customer view</Link>
                    <Link href="/lugg-demo/admin" className={view === 'admin' ? 'font-bold underline' : 'hover:underline'}>Staff view</Link>
                </div>
            </div>
        </div>
    )
}

function DemoControls() {
    const [open, setOpen] = useState(false)
    const [state, setState] = useState<DemoState | null>(null)

    const refresh = useCallback(async () => {
        const response = await fetch('/api/lugg/demo', { cache: 'no-store' })
        if (response.ok) setState(await response.json())
    }, [])

    useEffect(() => {
        if (!open) return
        const first = setTimeout(refresh, 0)
        const timer = setInterval(refresh, 4000)
        return () => { clearTimeout(first); clearInterval(timer) }
    }, [open, refresh])

    async function action(body: object, reload = false) {
        await fetch('/api/lugg/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        if (reload) window.location.assign('/lugg-demo')
        else refresh()
    }

    if (!open) return <button className="demo-fab" onClick={() => setOpen(true)} aria-label="Open demo controls">Demo</button>
    return (
        <aside className="demo-panel" aria-label="Demo controls">
            <header><b>Demo controls</b><button onClick={() => setOpen(false)} aria-label="Close demo controls" style={{ fontWeight: 800 }}>✕</button></header>
            <div className="body">
                <div className="muted">Local demo: partner sandbox with a simulated crew (about 3 to 4 minutes per trip), Stripe test mode, demo data in a local file. No live database.</div>
                <Link className="dbtn" href="/lugg-demo/admin">Open the staff view</Link>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input type="checkbox" checked={!!state?.customer.hasDeliveryAddOn} onChange={event => action({ action: 'addon', enabled: event.target.checked })} />
                    Customer has the delivery add-on (trips included)
                </label>
                <div className="muted">Test card <b>4242 4242 4242 4242</b>, any future date, any CVC and ZIP. Apple Pay shows in Stripe checkout on Safari with a wallet set up.</div>
                <button className="dbtn" onClick={() => action({ action: 'reset' }, true)}>Reset demo data</button>
                <div>
                    <b>Messages Fort Lox sent</b>
                    <div className="muted" style={{ marginBottom: 6 }}>Recorded, not delivered.</div>
                    <div style={{ display: 'grid', gap: 6 }}>
                        {!state?.messages.length && <div className="muted">None yet.</div>}
                        {state?.messages.slice(0, 30).map((message, index) => (
                            <div key={index} className="msg">
                                <em>{message.channel} · {message.audience} · {new Date(message.at).toLocaleTimeString()}</em>
                                <div style={{ fontWeight: 700 }}>{message.subject}</div>
                                <div className="muted">{message.body}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </aside>
    )
}

export default function LuggDemoClient() {
    return (
        <PickupDeliveryFlow demoRole="customer" savedAddress={DEMO_ADDRESS} customerInitial="D">
            <DemoControls />
        </PickupDeliveryFlow>
    )
}
