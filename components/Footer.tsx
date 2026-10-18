import Link from "next/link";

export default function Footer() {
    return (
        <footer className="site-footer">
            <div className="footer-brand" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '20px', flexShrink: 0 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                    <img
                        src="/assets/fortlox-new-logo.png"
                        alt="Fort Lox"
                        className="footer-logo"
                        style={{ marginBottom: '6px' }}
                    />
                    <p style={{ margin: 0, whiteSpace: 'nowrap' }}>Storage made simple.</p>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'rgba(255, 255, 255, 0.75)', lineHeight: 1.45, borderLeft: '1px solid rgba(255, 255, 255, 0.2)', paddingLeft: '20px' }}>
                    <p style={{ margin: 0, fontWeight: 600, color: 'rgba(255, 255, 255, 0.95)' }}>Fort Lox LLC</p>
                    <p style={{ margin: 0 }}>1331 South Dixie Highway, Unit 5A</p>
                    <p style={{ margin: 0 }}>Pompano Beach, FL 33060</p>
                    <a
                        href="tel:+17543020185"
                        style={{
                            color: 'rgba(255, 255, 255, 0.9)',
                            fontSize: '0.88rem',
                            fontWeight: 600,
                            marginTop: '4px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            textDecoration: 'none'
                        }}
                    >
                        +1 (754) 302-0185
                    </a>
                </div>
            </div>
            <div className="footer-links" aria-label="Footer navigation">
                <Link href="/#how-it-works">How it works</Link>
                <Link href="/#pricing">Pricing</Link>
                <Link href="/#fits">What fits</Link>
                <Link href="/#faq">FAQ</Link>
                <Link href="/privacy">Privacy Policy</Link>
                <Link href="/terms">Terms of Service</Link>
                <Link href="/storage-agreement">Storage Agreement</Link>
                <Link href="/cookies">Cookie Policy</Link>
                <Link href="/accessibility">Accessibility</Link>
            </div>
        </footer>
    );
}