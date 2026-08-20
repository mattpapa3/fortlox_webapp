import React from 'react';

export const metadata = {
  title: 'Cookie Policy | Fort Lox Storage',
  description: 'Cookie Policy and Tracking Technology Notice for Fort Lox Storage.',
};

export default function CookiePolicyPage() {
  return (
    <main className="cookie-page min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <style>{`
        .cookie-page h1 {
          font-size: 1.5rem !important;
          line-height: 1.3 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
        .cookie-page h2 {
          font-size: 1.05rem !important;
          line-height: 1.4 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-top: 1.25rem !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
        .cookie-page h3 {
          font-size: 0.9rem !important;
          line-height: 1.4 !important;
          color: #1e293b !important;
          font-weight: 600 !important;
          margin-top: 0.85rem !important;
          margin-bottom: 0.25rem !important;
          text-transform: none !important;
        }
      `}</style>

      <div className="max-w-3xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-6 sm:p-8 text-slate-800">
        
        {/* Header */}
        <div className="border-b border-slate-200 pb-4 mb-6">
          <h1>COOKIE POLICY</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Last updated <span className="font-semibold text-slate-700">August 11, 2026</span>
          </p>
        </div>

        {/* Intro */}
        <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
          <p>
            This Cookie Policy explains how <strong>FortLox LLC</strong> (doing business as <strong>Fort Lox Storage</strong>) (&quot;<strong>we</strong>,&quot; &quot;<strong>us</strong>,&quot; or &quot;<strong>our</strong>&quot;) uses cookies and similar technologies to recognize you when you visit our website at{' '}
            <a href="https://fortloxstorage.com" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-medium">
              fortloxstorage.com
            </a>
            , use our mobile application, or interact with our services (&quot;<strong>Services</strong>&quot;).
          </p>
          <p>
            It explains what these technologies are and why we use them, as well as your rights to control our use of them.
          </p>
        </div>

        {/* What Are Cookies */}
        <section className="scroll-mt-6 border-t border-slate-200 pt-6 mt-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>1. WHAT ARE COOKIES?</h2>
          <p>
            Cookies are small data files that are placed on your computer or mobile device when you visit a website. Cookies are widely used by website owners in order to make their websites work, or to work more efficiently, as well as to provide reporting information.
          </p>
          <p>
            Cookies set by the website owner (in this case, Fort Lox Storage) are called &quot;first-party cookies.&quot; Cookies set by parties other than the website owner are called &quot;third-party cookies.&quot; Third-party cookies enable third-party features or functionality to be provided on or through the website (e.g., payment processing via Stripe or analytics).
          </p>
        </section>

        {/* Why Do We Use Cookies */}
        <section className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>2. WHY DO WE USE COOKIES AND TRACKING TECHNOLOGIES?</h2>
          <p>
            We use first-party and third-party cookies for several reasons. Some cookies are required for technical reasons in order for our Services to operate, and we refer to these as &quot;essential&quot; or &quot;strictly necessary&quot; cookies. Other cookies enable us to process payments securely, prevent fraud, track user workflow choices, and enhance the experience on our Services.
          </p>

          <h3 className="font-semibold text-slate-900 mt-4">Breakdown of Cookies Used by Fort Lox Storage</h3>
          
          {/* Cookie Table */}
          <div className="mt-3 border border-slate-200 rounded-lg overflow-hidden text-xs sm:text-sm">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-semibold border-b border-slate-200">
                  <th className="p-2.5">Provider / Cookie</th>
                  <th className="p-2.5">Purpose</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-600">
                <tr>
                  <td className="p-2.5 font-medium text-slate-800">Fort Lox Session (Supabase)</td>
                  <td className="p-2.5">Keeps you logged in & maintains secure account session</td>
                  <td className="p-2.5">Strictly necessary</td>
                  <td className="p-2.5">Session / Up to 1 year</td>
                </tr>
                <tr className="bg-slate-50/50">
                  <td className="p-2.5 font-medium text-slate-800">Stripe (__stripe_mid, __stripe_sid)</td>
                  <td className="p-2.5">Supports secure checkout & payment fraud prevention</td>
                  <td className="p-2.5">Necessary (Payment)</td>
                  <td className="p-2.5">Up to 1 year</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-medium text-slate-800">Next.js Framework Cookie</td>
                  <td className="p-2.5">Handles server rendering, page routing & navigation</td>
                  <td className="p-2.5">Strictly necessary</td>
                  <td className="p-2.5">Session</td>
                </tr>
                <tr className="bg-slate-50/50">
                  <td className="p-2.5 font-medium text-slate-800">Fort Lox Local Storage (pendingReturn)</td>
                  <td className="p-2.5">Saves pending box retrieval selections during checkout</td>
                  <td className="p-2.5">Functional</td>
                  <td className="p-2.5">Cleared upon order completion</td>
                </tr>
                <tr>
                  <td className="p-2.5 font-medium text-slate-800">Google Analytics (_ga, _gid, etc.)</td>
                  <td className="p-2.5">Measures site usage, page performance & visitor traffic</td>
                  <td className="p-2.5">Analytics</td>
                  <td className="p-2.5">Up to 2 years</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Managing and Disabling Cookies */}
        <section className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>3. HOW CAN YOU CONTROL OR DISABLE COOKIES?</h2>
          <p>
            You have the right to decide whether to accept or reject non-essential cookies. You can set or amend your web browser controls to accept or refuse cookies.
          </p>
          <p>
            Most web browsers allow you to manage cookies through browser settings:
          </p>
          <ul className="list-disc pl-5 space-y-1 mt-1">
            <li><strong>Google Chrome:</strong> Settings &gt; Privacy and Security &gt; Cookies and other site data</li>
            <li><strong>Mozilla Firefox:</strong> Options &gt; Privacy &amp; Security &gt; Cookies and Site Data</li>
            <li><strong>Apple Safari:</strong> Preferences &gt; Privacy &gt; Block all cookies</li>
            <li><strong>Microsoft Edge:</strong> Settings &gt; Site permissions &gt; Cookies and site data</li>
          </ul>
          <p className="mt-2 text-slate-700 bg-amber-50 p-3 rounded-lg border border-amber-200">
            <strong>Please Note:</strong> Essential cookies (such as Supabase authentication and Stripe security cookies) are strictly necessary for core functionality. Disabling essential cookies in your browser settings may prevent you from logging in, checking out, or managing your storage subscription.
          </p>
        </section>

        {/* Relationship to Privacy Policy */}
        <section className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>4. MORE INFORMATION AND PRIVACY RIGHTS</h2>
          <p>
            For full information on how we collect, process, and protect your personal information, as well as your data rights under applicable privacy laws, please visit our main{' '}
            <a href="/privacy" className="text-blue-600 hover:underline font-medium">Privacy Policy</a>.
          </p>
        </section>

        {/* Contact Us */}
        <section className="scroll-mt-6 border-t border-slate-200 pt-6 mt-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>5. CONTACT US</h2>
          <p>
            If you have any questions about our use of cookies or other technologies, please contact us at:
          </p>
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-1 text-slate-700">
            <p className="font-semibold text-slate-900">FortLox LLC (d/b/a Fort Lox Storage)</p>
            <p>
              2401 BAY DRIVE<br />
              POMPANO BEACH, FL 33062
            </p>
            <p>
              Email:{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline font-medium">
                fortloxstorage@gmail.com
              </a>
            </p>
            <p>
              Website:{' '}
              <a href="https://fortloxstorage.com" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-medium">
                fortloxstorage.com
              </a>
            </p>
          </div>
        </section>

      </div>
    </main>
  );
}
