import Image from 'next/image';
import Link from 'next/link';

export default function ComingSoon() {
    return (
        <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 20px', background: '#f7f8f6' }}>
            <div style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}>
                <Image src="/assets/fortlox-new-logo.png" alt="Fort Lox Storage" width={200} height={120} priority style={{ height: 'auto', margin: '0 auto 24px' }} />
                <p style={{ margin: 0, fontSize: 13, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#233f8b' }}>Coming soon</p>
                <h1 style={{ margin: '12px 0 8px', fontSize: 36, lineHeight: 1.15, fontWeight: 800, color: '#111' }}>Fort Lox Storage</h1>
                <p style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, color: '#233f8b' }}>Something new is on the way</p>
                <p style={{ margin: '0 0 28px', fontSize: 17, lineHeight: 1.55, color: '#2d3748' }}>
                    We&apos;re upgrading Fort Lox Storage with home pickup and delivery: we bring the boxes to you, collect them
                    when they&apos;re packed and bring them back when you need them. Check back soon.
                </p>
                <Link href="/login" style={{ display: 'inline-block', padding: '12px 28px', borderRadius: 999, background: '#1d3557', color: '#fff', fontWeight: 800, textDecoration: 'none' }}>
                    Customer log in
                </Link>
                <p style={{ margin: '28px 0 0', fontSize: 13, color: '#4a5568' }}>
                    <Link href="/terms" style={{ color: '#4a5568' }}>Terms</Link>{' · '}
                    <Link href="/privacy" style={{ color: '#4a5568' }}>Privacy</Link>
                </p>
            </div>
        </main>
    );
}
