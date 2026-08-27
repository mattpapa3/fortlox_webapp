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
        <header className="site-header" data-header="">
            <Link className="brand" href="/#top" aria-label="Fort Lox home">
                <img
                    src="/assets/fortlox-new-logo.png"
                    alt="Fort Lox"
                    className="brand-logo brand-logo-stacked"
                />
            </Link>
            <nav className="nav-links" aria-label="Primary navigation">
                <Link href="/#how-it-works">How it works</Link>
                <Link href="/#pricing">Pricing</Link>
                <Link href="/#fits">What Fits</Link>
                <Link href="/#faq">FAQ</Link>
            </nav>

            <div style={{ justifySelf: 'end', display: 'flex', alignItems: 'center', gap: '16px' }}>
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
            </div>
        </header>
    )
}