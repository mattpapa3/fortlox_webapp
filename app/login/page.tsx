'use client'

import { useState, useEffect } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
// import { COMING_SOON } from '@/utils/comingSoon' // Temporarily bypassed to create an account in staging.

type AuthView = 'sign_in' | 'sign_up' | 'verify_email' | 'onboarding' | 'forgot_password' | 'update_password'

export default function LoginPage() {


    const router = useRouter()

    // Initialize the Supabase client for the browser
    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    // UI State management
    const [view, setView] = useState<AuthView>('sign_in')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [message, setMessage] = useState<string | null>(null)

    // Form Fields State
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [verificationCode, setVerificationCode] = useState('')
    const [fullName, setFullName] = useState('')
    const [phoneNumber, setPhoneNumber] = useState('')
    const [agreedToTerms, setAgreedToTerms] = useState(false)

    // Listen for password recovery events from Supabase or URL query params
    useEffect(() => {
        const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'PASSWORD_RECOVERY') {
                setError(null)
                setMessage(null)
                setView('update_password')
            }
        })

        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search)
            if (params.get('view') === 'update_password') {
                setView('update_password')
            }
        }

        return () => {
            authListener.subscription.unsubscribe()
        }
    }, [supabase])

    // Handle Sign In or Sign Up submissions
    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError(null)
        setMessage(null)

        if (view === 'sign_in') {
            const { error } = await supabase.auth.signInWithPassword({ email, password })
            if (error) {
                console.error("Auth Error:", error)
                const errorMessage = error.message && error.message !== '{}' ? error.message : 'An unexpected error occurred. Check the console for details.'
                setError(errorMessage)
                setLoading(false)
            } else {
                router.push('/')
            }
        } else if (view === 'sign_up') {
            /* Temporarily bypassed to create an account in staging.
            if (COMING_SOON) {
                setError('New sign-ups are paused while we upgrade Fort Lox. Check back soon.')
                setLoading(false)
                return
            }
            */
            if (!agreedToTerms) {
                setError('You must agree to the Terms of Service and Privacy Policy to continue.')
                setLoading(false)
                return
            }
            const { data, error } = await supabase.auth.signUp({ email, password })
            if (error) {
                console.error("Auth Error:", error)
                const errorMessage = error.message && error.message !== '{}' ? error.message : 'An unexpected error occurred. Check the console for details.'
                setError(errorMessage)
                setLoading(false)
            } else if (data.user) {
                setView('verify_email')
                setLoading(false)
            }
        }
    }

    // Handle the email OTP verification
    const handleVerifyEmail = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError(null)
        setMessage(null)

        const { data, error } = await supabase.auth.verifyOtp({
            email,
            token: verificationCode,
            type: 'signup'
        })

        if (error) {
            console.error("Auth Error:", error)
            const errorMessage = error.message && error.message !== '{}' ? error.message : 'An unexpected error occurred. Check the console for details.'
            setError(errorMessage)
            setLoading(false)
        } else if (data.session) {
            setView('onboarding')
            setLoading(false)
        }
    }

    // Handle Password Reset Email Request
    const handleForgotPassword = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError(null)
        setMessage(null)

        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/login?view=update_password`,
        })

        if (error) {
            console.error("Forgot Password Error:", error)
            const errorMessage = error.message && error.message !== '{}' ? error.message : 'An unexpected error occurred. Check the console for details.'
            setError(errorMessage)
            setLoading(false)
        } else {
            setMessage(`Password reset email sent! Check your inbox at ${email}.`)
            setLoading(false)
        }
    }

    // Handle Setting New Password
    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError(null)
        setMessage(null)

        const { error } = await supabase.auth.updateUser({
            password: newPassword,
        })

        if (error) {
            console.error("Update Password Error:", error)
            const errorMessage = error.message && error.message !== '{}' ? error.message : 'An unexpected error occurred. Check the console for details.'
            setError(errorMessage)
            setLoading(false)
        } else {
            setMessage('Your password has been successfully reset! Redirecting...')
            setTimeout(() => {
                router.push('/')
            }, 1500)
        }
    }

    // Handle the final profile onboarding submission
    const handleOnboarding = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError(null)
        setMessage(null)

        const { data: { user } } = await supabase.auth.getUser()

        if (user) {
            const { error } = await supabase.from('profiles').insert([
                {
                    user_id: user.id,
                    name: fullName,
                    phone_number: phoneNumber,
                    role: 'Customer',
                    email: user.email,
                }
            ])

            if (error) {
                if (error.code === '23505') {
                    setError('That phone number is already registered to another account.')
                } else {
                    setError(error.message || 'An error occurred while creating your profile.')
                }
                setLoading(false)
            } else {
                router.push('/')
            }
        }
    }

    const getHeaderTitle = () => {
        switch (view) {
            case 'onboarding':
                return 'Almost Done!'
            case 'verify_email':
                return 'Check Your Email'
            case 'forgot_password':
                return 'Reset Password'
            case 'update_password':
                return 'New Password'
            default:
                return 'Welcome to Fort Lox'
        }
    }

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            backgroundColor: '#f5f7f2', // Matching the site background
            padding: '16px',
            fontFamily: 'Inter, sans-serif'
        }}>
            <div style={{
                width: '100%',
                maxWidth: '600px',
                padding: '40px',
                backgroundColor: '#ffffff',
                borderRadius: '12px',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                border: '1px solid #d9dfda',
                transition: 'all 0.3s ease'
            }}>

                {/* Centered Logo & Title Row */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    marginBottom: '32px'
                }}>
                    <Image
                        src="/assets/fortlox-new-logo.png"
                        alt="FortLox Logo"
                        width={40}
                        height={40}
                        style={{ objectFit: 'contain' }}
                    />
                    <h1 style={{
                        fontSize: '36px',
                        fontWeight: 800,
                        color: '#1d3557', // Using standard green-900 theme color
                        margin: 0,
                        lineHeight: 1.2
                    }}>
                        {getHeaderTitle()}
                    </h1>
                </div>

                {/* Error Message Display */}
                {error && (
                    <div
                        role="alert"
                        aria-live="assertive"
                        style={{
                            width: '80%',
                            maxWidth: '400px',
                            margin: '0 auto 16px',
                            padding: '12px 16px',
                            backgroundColor: '#fef2f2',
                            color: '#991b1b',
                            borderRadius: '8px',
                            fontSize: '14px',
                            textAlign: 'center',
                            fontWeight: 600,
                            border: '1px solid #fecaca'
                        }}
                    >
                        {error}
                    </div>
                )}

                {/* Success Message Display */}
                {message && (
                    <div
                        role="status"
                        aria-live="polite"
                        style={{
                            width: '80%',
                            maxWidth: '400px',
                            margin: '0 auto 16px',
                            padding: '12px 16px',
                            backgroundColor: '#f0fdf4',
                            color: '#166534',
                            borderRadius: '8px',
                            fontSize: '14px',
                            textAlign: 'center',
                            fontWeight: 600,
                            border: '1px solid #bbf7d0'
                        }}
                    >
                        {message}
                    </div>
                )}

                {/* Step 1: Authentication View (Sign In / Sign Up) */}
                {(view === 'sign_in' || view === 'sign_up') && (
                    <form onSubmit={handleAuth} style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>

                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label htmlFor="auth-email" style={{ fontSize: '14px', fontWeight: 700, color: '#2d3748' }}>Email Address</label>
                            <input
                                id="auth-email"
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                style={{ padding: '12px', border: '1px solid #d9dfda', borderRadius: '8px', width: '100%' }}
                            />
                        </div>

                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label htmlFor="auth-password" style={{ fontSize: '14px', fontWeight: 700, color: '#2d3748' }}>Password</label>
                            <input
                                id="auth-password"
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                style={{ padding: '12px', border: '1px solid #d9dfda', borderRadius: '8px', width: '100%' }}
                            />
                        </div>

                        {view === 'sign_up' && (
                            <div style={{ width: '80%', maxWidth: '400px', margin: '4px auto 0', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: '#2d3748' }}>
                                <input
                                    type="checkbox"
                                    id="terms-checkbox"
                                    required
                                    checked={agreedToTerms}
                                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                                    style={{
                                        width: '16px',
                                        height: '16px',
                                        cursor: 'pointer',
                                        accentColor: '#2563eb',
                                        flexShrink: 0
                                    }}
                                />
                                <label htmlFor="terms-checkbox" style={{ cursor: 'pointer', lineHeight: 1.4 }}>
                                    I agree to the{' '}
                                    <a href="/terms" target="_blank" rel="noreferrer" style={{ color: '#2563eb', textDecoration: 'underline', fontWeight: 600 }}>
                                        Terms of Service
                                    </a>{' '}
                                    and{' '}
                                    <a href="/privacy" target="_blank" rel="noreferrer" style={{ color: '#2563eb', textDecoration: 'underline', fontWeight: 600 }}>
                                        Privacy Policy
                                    </a>
                                </label>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-extrabold rounded-full transition shadow-md"
                            style={{ width: '80%', maxWidth: '400px', margin: '8px auto 0', padding: '12px', border: 'none', cursor: loading ? 'default' : 'pointer' }}
                        >
                            {loading ? 'Processing...' : view === 'sign_in' ? 'Log In' : 'Continue'}
                        </button>

                        <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '14px', fontWeight: 600, color: '#2d3748' }}>
                            {view === 'sign_in' ? (
                                <>
                                    {/* Temporarily bypassed to expose Sign Up while creating the staging account.
                                    <p style={{ margin: 0 }}>
                                        Don't have an account?{' '}
                                        <button
                                            type="button"
                                            onClick={() => { setError(null); setMessage(null); setView('sign_up'); }}
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', cursor: 'pointer', textDecoration: 'underline', font: 'inherit', fontWeight: 700 }}
                                        >
                                            Sign Up
                                        </button>
                                    </p>
                                    */}
                                    <p style={{ margin: 0 }}>
                                        Don't have an account?{' '}
                                        <button
                                            type="button"
                                            onClick={() => { setError(null); setMessage(null); setView('sign_up'); }}
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', cursor: 'pointer', textDecoration: 'underline', font: 'inherit', fontWeight: 700 }}
                                        >
                                            Sign Up
                                        </button>
                                    </p>
                                    <p style={{ margin: '8px 0 0 0' }}>
                                        <button
                                            type="button"
                                            onClick={() => { setError(null); setMessage(null); setView('forgot_password'); }}
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', cursor: 'pointer', textDecoration: 'underline', font: 'inherit', fontSize: '13px', fontWeight: 600 }}
                                        >
                                            Forgot Password?
                                        </button>
                                    </p>
                                </>
                            ) : (
                                <p style={{ margin: 0 }}>
                                    Already have an account?{' '}
                                    <button
                                        type="button"
                                        onClick={() => { setError(null); setMessage(null); setView('sign_in'); }}
                                        style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', cursor: 'pointer', textDecoration: 'underline', font: 'inherit', fontWeight: 700 }}
                                    >
                                        Log In
                                    </button>
                                </p>
                            )}
                        </div>
                    </form>
                )}

                {/* Step 2: Verify Email View */}
                {view === 'verify_email' && (
                    <form onSubmit={handleVerifyEmail} style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', textAlign: 'center', color: '#2d3748', fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                            Type in the 8-digit verification code sent to {email}.
                        </div>

                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label htmlFor="verify-code" style={{ fontSize: '14px', fontWeight: 700, color: '#2d3748' }}>Verification Code</label>
                            <input
                                id="verify-code"
                                type="text"
                                required
                                value={verificationCode}
                                onChange={(e) => setVerificationCode(e.target.value)}
                                style={{ padding: '12px', border: '1px solid #d9dfda', borderRadius: '8px', width: '100%', textAlign: 'center', letterSpacing: '2px', fontSize: '18px' }}
                                maxLength={8}
                                placeholder="12345678"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-extrabold rounded-full transition shadow-md"
                            style={{ width: '80%', maxWidth: '400px', margin: '8px auto 0', padding: '12px', border: 'none', cursor: loading ? 'default' : 'pointer' }}
                        >
                            {loading ? 'Verifying...' : 'Verify Email'}
                        </button>
                    </form>
                )}

                {/* Step 3: Forgot Password View */}
                {view === 'forgot_password' && (
                    <form onSubmit={handleForgotPassword} style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', textAlign: 'center', color: '#2d3748', fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                            Enter your email address and we'll send you a link to reset your password.
                        </div>

                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label htmlFor="forgot-email" style={{ fontSize: '14px', fontWeight: 700, color: '#2d3748' }}>Email Address</label>
                            <input
                                id="forgot-email"
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                style={{ padding: '12px', border: '1px solid #d9dfda', borderRadius: '8px', width: '100%' }}
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-extrabold rounded-full transition shadow-md"
                            style={{ width: '80%', maxWidth: '400px', margin: '8px auto 0', padding: '12px', border: 'none', cursor: loading ? 'default' : 'pointer' }}
                        >
                            {loading ? 'Sending...' : 'Send Reset Link'}
                        </button>

                        <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '14px', fontWeight: 600, color: '#2d3748' }}>
                            <p style={{ margin: 0 }}>
                                Remember your password?{' '}
                                <button
                                    type="button"
                                    onClick={() => { setError(null); setMessage(null); setView('sign_in'); }}
                                    style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', cursor: 'pointer', textDecoration: 'underline', font: 'inherit', fontWeight: 700 }}
                                >
                                    Back to Log In
                                </button>
                            </p>
                        </div>
                    </form>
                )}

                {/* Step 4: Update Password View (after clicking email link) */}
                {view === 'update_password' && (
                    <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', textAlign: 'center', color: '#2d3748', fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                            Enter your new password below.
                        </div>

                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label htmlFor="reset-new-password" style={{ fontSize: '14px', fontWeight: 700, color: '#2d3748' }}>New Password</label>
                            <input
                                id="reset-new-password"
                                type="password"
                                required
                                minLength={6}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Minimum 6 characters"
                                style={{ padding: '12px', border: '1px solid #d9dfda', borderRadius: '8px', width: '100%' }}
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-extrabold rounded-full transition shadow-md"
                            style={{ width: '80%', maxWidth: '400px', margin: '8px auto 0', padding: '12px', border: 'none', cursor: loading ? 'default' : 'pointer' }}
                        >
                            {loading ? 'Updating...' : 'Set New Password'}
                        </button>
                    </form>
                )}

                {/* Step 5: In-place Onboarding View */}
                {view === 'onboarding' && (
                    <form onSubmit={handleOnboarding} style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', textAlign: 'center', color: '#2d3748', fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                            Just a few details to finish setting up your profile.
                        </div>

                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label htmlFor="onboarding-fullname" style={{ fontSize: '14px', fontWeight: 700, color: '#2d3748' }}>Full Name</label>
                            <input
                                id="onboarding-fullname"
                                type="text"
                                required
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                style={{ padding: '12px', border: '1px solid #d9dfda', borderRadius: '8px', width: '100%' }}
                            />
                        </div>

                        <div style={{ width: '80%', maxWidth: '400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label htmlFor="onboarding-phone" style={{ fontSize: '14px', fontWeight: 700, color: '#2d3748' }}>Phone Number</label>
                            <input
                                id="onboarding-phone"
                                type="tel"
                                required
                                value={phoneNumber}
                                onChange={(e) => setPhoneNumber(e.target.value.replace(/[^0-9]/g, ''))}
                                style={{ padding: '12px', border: '1px solid #d9dfda', borderRadius: '8px', width: '100%' }}
                                maxLength={10}
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-extrabold rounded-full transition shadow-md"
                            style={{ width: '80%', maxWidth: '400px', margin: '8px auto 0', padding: '12px', border: 'none', cursor: loading ? 'default' : 'pointer' }}
                        >
                            {'Complete Sign Up'}
                        </button>
                    </form>
                )}

            </div>
        </div>
    )
}
