import Link from "next/link";

export default function Footer() {
    return (
        <footer className="site-footer">
            <div className="footer-brand">
                <img
                    src="/assets/fortlox-new-logo.png"
                    alt="Fort Lox"
                    className="footer-logo"
                />
                <p>Storage made simple.</p>
            </div>
            <div className="footer-links" aria-label="Footer navigation">
                <Link href="/#how-it-works">How it works</Link>
                <Link href="/#pricing">Pricing</Link>
                <Link href="/#fits">What fits</Link>
                <Link href="/#faq">FAQ</Link>
                <Link href="/privacy">Privacy Policy</Link>
                <Link href="/terms">Terms of Service</Link>
                <Link href="/cookies">Cookie Policy</Link>
            </div>
        </footer>
    );
}