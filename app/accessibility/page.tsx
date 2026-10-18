import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Accessibility Statement | Fort Lox Storage',
  description: 'Our commitment to accessibility and ADA / WCAG 2.1 AA compliance for all Fort Lox Storage users.',
};

export default function AccessibilityPage() {
  return (
    <main className="accessibility-page min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <style>{`
        .accessibility-page h1 {
          font-size: 1.75rem !important;
          line-height: 1.3 !important;
          color: #1d3557 !important;
          font-weight: 800 !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
        .accessibility-page h2 {
          font-size: 1.2rem !important;
          line-height: 1.4 !important;
          color: #1d3557 !important;
          font-weight: 700 !important;
          margin-top: 1.75rem !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
        .accessibility-page h3 {
          font-size: 1rem !important;
          line-height: 1.4 !important;
          color: #1e293b !important;
          font-weight: 600 !important;
          margin-top: 1rem !important;
          margin-bottom: 0.25rem !important;
          text-transform: none !important;
        }
      `}</style>

      <div className="max-w-3xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-6 sm:p-10 text-slate-800">
        {/* Header */}
        <div className="border-b border-slate-200 pb-4 mb-6">
          <h1>Accessibility Statement</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Last updated <span className="font-semibold text-slate-700">August 27, 2026</span>
          </p>
        </div>

        {/* Content */}
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p>
            At <strong>Fort Lox Storage</strong> (operated by FortLox LLC), we are committed to ensuring digital accessibility for people with disabilities. We are continually improving the user experience for everyone and applying the relevant accessibility standards.
          </p>

          <h2>Conformance Status</h2>
          <p>
            The Web Content Accessibility Guidelines (WCAG) defines requirements for designers and developers to improve accessibility for people with disabilities. It defines three levels of conformance: Level A, Level AA, and Level AAA.
          </p>
          <p>
            <strong>Fort Lox Storage</strong> strives to conform to <strong>WCAG 2.1 Level AA</strong> standards in accordance with the <strong>Americans with Disabilities Act (ADA) Title III</strong> and relevant federal accessibility guidance.
          </p>

          <h2>Accessibility Measures Taken</h2>
          <p>
            We implement accessibility into our design and development processes through the following practices:
          </p>
          <ul className="list-disc list-inside space-y-2 pl-2">
            <li><strong>Keyboard Operability:</strong> Providing full keyboard navigation support, skip-to-content shortcuts, and clear focus-visible indicators.</li>
            <li><strong>Visual Clarity & Color Contrast:</strong> Maintaining WCAG AA compliant contrast ratios across all textual elements and user interface components.</li>
            <li><strong>Assistive Technology Support:</strong> Ensuring semantic HTML structure, proper ARIA labeling for interactive controls, and modal dialog focus management.</li>
            <li><strong>Alternative Text:</strong> Providing descriptive alternative text for non-decorative images and media.</li>
            <li><strong>Responsive Layouts:</strong> Supporting multi-device responsive scaling and browser zooming without loss of functionality or content.</li>
          </ul>

          <h2>Feedback & Accommodation Requests</h2>
          <p>
            We welcome your feedback on the accessibility of Fort Lox Storage. If you encounter accessibility barriers, require documents in alternative formats, or need assistance placing an order, please let us know:
          </p>
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-1">
            <p><strong>Phone:</strong> <a href="tel:+17543020185" className="text-blue-600 hover:underline font-medium">+1 (754) 302-0185</a></p>
            <p><strong>Email:</strong> <a href="mailto:support@fortloxstorage.com" className="text-blue-600 hover:underline font-medium">support@fortloxstorage.com</a></p>
            <p><strong>Operating Hours:</strong> Monday – Friday, 8:00 AM – 6:00 PM EST</p>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            We try to respond to accessibility feedback within 2 business days.
          </p>

          <h2>Ongoing Commitment</h2>
          <p>
            Fort Lox regularly assesses its web properties using automated accessibility scanners, keyboard navigation testing, and assistive technology evaluations to identify and resolve any emerging accessibility gaps.
          </p>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-200 text-center">
          <Link href="/" className="text-blue-600 hover:underline font-semibold text-sm">
            ← Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
