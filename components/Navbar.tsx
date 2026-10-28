'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'

export default function Navbar() {
    const [user, setUser] = useState<any>(null)
    const [dropdownOpen, setDropdownOpen] = useState(false)
    const dropdownRef = useRef<HTMLDivElement>(null)
    const router = useRouter()

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    useEffect(() => {
        const getUser = async () => {
            const { data: { user } } = await supabase.auth.getUser()
            setUser(user)
        }
        getUser()

        // Listen for auth changes
        const { data: authListener } = supabase.auth.onAuthStateChange(
            (event, session) => {
                setUser(session?.user ?? null)
            }
        )

        return () => {
            authListener.subscription.unsubscribe()
        }
    }, [supabase])

    // Close dropdown when clicking outside or pressing Escape
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setDropdownOpen(false)
            }
        }
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && dropdownOpen) {
                setDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [dropdownOpen])

    const handleLogout = async () => {
        await supabase.auth.signOut()
        setDropdownOpen(false)
        router.push('/')
        router.refresh()
    }

    return (
        <header className="site-header" data-header="" style={{ paddingRight: '20px' }}>
            <Link className="brand" href="/#top" aria-label="Fort Lox home">
                <img
                    src="/assets/fortlox-new-logo.png"
                    alt="Fort Lox"
                    className="brand-logo brand-logo-stacked"
                />
            </Link>
            <nav
                className="nav-links"
                aria-label="Primary navigation"
                style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
            >
                <Link href="/#how-it-works">How it works</Link>
                <Link href="/#pricing">Pricing</Link>
                <Link href="/#fits">What Fits</Link>
                <Link href="/#faq">FAQ</Link>
            </nav>

            <div className="header-actions" style={{ gridColumn: '-2 / -1', justifySelf: 'end', justifyContent: 'flex-end', display: 'flex', flexWrap: 'nowrap', alignItems: 'center' }}>
                {user ? (
                    <div style={{ position: 'relative' }} ref={dropdownRef}>
                        <button
                            type="button"
                            className="button button-secondary"
                            onClick={() => setDropdownOpen(!dropdownOpen)}
                            aria-haspopup="menu"
                            aria-expanded={dropdownOpen}
                            aria-controls="account-menu"
                        >
                            My Account <span aria-hidden="true">▼</span>
                        </button>
                        {dropdownOpen && (
                            <div
                                id="account-menu"
                                role="menu"
                                aria-label="Account options"
                                style={{
                                    position: 'absolute',
                                    top: '100%',
                                    right: 0,
                                    marginTop: '12px',
                                    backgroundColor: '#ffffff',
                                    border: '1px solid #d9dfda',
                                    borderRadius: '8px',
                                    boxShadow: '0 18px 55px rgba(7, 27, 18, 0.14)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    overflow: 'hidden',
                                    minWidth: '160px',
                                    zIndex: 100
                                }}
                            >
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => { setDropdownOpen(false); router.push('/dashboard'); }}
                                    style={{ padding: '14px 20px', background: 'none', border: 'none', borderBottom: '1px solid #f5f7f2', textAlign: 'left', cursor: 'pointer', color: '#1d3557', fontWeight: 700 }}
                                >
                                    Dashboard
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => { setDropdownOpen(false); router.push('/account'); }}
                                    style={{ padding: '14px 20px', background: 'none', border: 'none', borderBottom: '1px solid #f5f7f2', textAlign: 'left', cursor: 'pointer', color: '#1d3557', fontWeight: 700 }}
                                >
                                    Account
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={handleLogout}
                                    style={{ padding: '14px 20px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: '#dc2626', fontWeight: 700 }}
                                >
                                    Logout
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    <Link href="/login" className="button button-secondary">
                        Login
                    </Link>
                )}
                <Link href="/orders" className="button button-primary">
                    Order Now
                </Link>
                <a
                    href="tel:+17543020185"
                    className="button header-phone"
                    style={{ backgroundColor: 'var(--blue-900, #233f8b)', color: '#ffffff', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    aria-label="Call Fort Lox at +1 (754) 302-0185"
                >
                    <svg className="header-phone-icon" width="18" height="18" style={{ flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.79a2 2 0 0 1-.45 2.11L8.09 9.89a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.89.34 1.83.58 2.79.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                    <span className="header-phone-number">(754) 302-0185</span>
                </a>
            </div>
        </header>
    )
}
