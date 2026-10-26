import React from 'react';

export const metadata = {
  title: 'Privacy Policy | Fort Lox Storage',
  description: 'Privacy Policy and Data Notice for Fort Lox Storage.',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="privacy-page min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <style>{`
        .privacy-page h1 {
          font-size: 1.5rem !important;
          line-height: 1.3 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
        .privacy-page h2 {
          font-size: 1.05rem !important;
          line-height: 1.4 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-top: 1rem !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
        .privacy-page h3 {
          font-size: 0.9rem !important;
          line-height: 1.4 !important;
          color: #1e293b !important;
          font-weight: 600 !important;
          margin-top: 0.75rem !important;
          margin-bottom: 0.25rem !important;
          text-transform: none !important;
        }
      `}</style>

      <div className="max-w-3xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-6 sm:p-8 text-slate-800">
        
        {/* Header */}
        <div className="border-b border-slate-200 pb-4 mb-6">
          <h1>PRIVACY POLICY</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Last updated <span className="font-semibold text-slate-700">August 11, 2026</span>
          </p>
        </div>

        {/* Intro */}
        <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
          <p>
            This Privacy Notice for <strong>FortLox LLC</strong> (doing business as <strong>Fort Lox Storage</strong>) (&quot;<strong>we</strong>,&quot; &quot;<strong>us</strong>,&quot; or &quot;<strong>our</strong>&quot;), describes how and why we might access, collect, store, use, and/or share (&quot;<strong>process</strong>&quot;) your personal information when you use our services (&quot;<strong>Services</strong>&quot;), including when you:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-sm">
            <li>
              Visit our website at{' '}
              <a href="https://fortloxstorage.com" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-medium">
                fortloxstorage.com
              </a>{' '}
              or any website of ours that links to this Privacy Notice
            </li>
            <li>
              Download and use our mobile application (<strong>Fort Lox Storage</strong>), or any other application of ours that links to this Privacy Notice
            </li>
            <li>
              Use <strong>Fort Lox Storage</strong>, an on-demand storage company.
            </li>
            <li>
              Engage with us in other related ways, including any marketing or events
            </li>
          </ul>
          <p className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs sm:text-sm">
            <strong>Questions or concerns?</strong> Reading this Privacy Notice will help you understand your privacy rights and choices. We are responsible for making decisions about how your personal information is processed. If you do not agree with our policies and practices, please do not use our Services. If you still have any questions or concerns, please contact us at{' '}
            <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline font-medium">
              fortloxstorage@gmail.com
            </a>.
          </p>
        </div>

        {/* Key Points Summary */}
        <section className="mt-8 pt-6 border-t border-slate-200">
          <h2>SUMMARY OF KEY POINTS</h2>
          <p className="text-xs italic text-slate-500 mb-4">
            This summary provides key points from our Privacy Notice, but you can find out more details about any of these topics by clicking the link following each key point or by using our table of contents below.
          </p>

          <div className="space-y-3 text-xs sm:text-sm text-slate-600">
            <div>
              <strong className="text-slate-900">What personal information do we process?</strong> When you visit, use, or navigate our Services, we may process personal information depending on how you interact with us and the Services, the choices you make, and the products and features you use.{' '}
              <a href="#infocollect" className="text-blue-600 hover:underline">Learn more</a>.
            </div>
            <div>
              <strong className="text-slate-900">Do we process any sensitive personal information?</strong> We do not process sensitive personal information.
            </div>
            <div>
              <strong className="text-slate-900">Do we collect any information from third parties?</strong> We do not collect any information from third parties.
            </div>
            <div>
              <strong className="text-slate-900">How do we process your information?</strong> We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law.{' '}
              <a href="#infouse" className="text-blue-600 hover:underline">Learn more</a>.
            </div>
            <div>
              <strong className="text-slate-900">In what situations and with which parties do we share personal information?</strong> We may share information in specific situations and with specific third parties.{' '}
              <a href="#whoshare" className="text-blue-600 hover:underline">Learn more</a>.
            </div>
            <div>
              <strong className="text-slate-900">How do we keep your information safe?</strong> We have organizational and technical processes and procedures in place to protect your personal information.{' '}
              <a href="#infosafe" className="text-blue-600 hover:underline">Learn more</a>.
            </div>
            <div>
              <strong className="text-slate-900">What are your rights?</strong> Depending on where you are located geographically, applicable privacy law means you have certain rights regarding your personal information.{' '}
              <a href="#privacyrights" className="text-blue-600 hover:underline">Learn more</a>.
            </div>
            <div>
              <strong className="text-slate-900">How do you exercise your rights?</strong> The easiest way to exercise your rights is by visiting{' '}
              <a href="https://fortloxstorage.com/account" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                fortloxstorage.com/account
              </a>{' '}
              or by contacting us.
            </div>
          </div>
        </section>

        {/* Table of Contents */}
        <section className="mt-8 pt-6 border-t border-slate-200">
          <h2>TABLE OF CONTENTS</h2>
          <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm text-blue-600 font-medium">
            <li><a href="#infocollect" className="hover:underline">WHAT INFORMATION DO WE COLLECT?</a></li>
            <li><a href="#infouse" className="hover:underline">HOW DO WE PROCESS YOUR INFORMATION?</a></li>
            <li><a href="#whoshare" className="hover:underline">WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?</a></li>
            <li><a href="#cookies" className="hover:underline">DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?</a></li>
            <li><a href="#inforetain" className="hover:underline">HOW LONG DO WE KEEP YOUR INFORMATION?</a></li>
            <li><a href="#infosafe" className="hover:underline">HOW DO WE KEEP YOUR INFORMATION SAFE?</a></li>
            <li><a href="#infominors" className="hover:underline">DO WE COLLECT INFORMATION FROM MINORS?</a></li>
            <li><a href="#privacyrights" className="hover:underline">WHAT ARE YOUR PRIVACY RIGHTS?</a></li>
            <li><a href="#DNT" className="hover:underline">CONTROLS FOR DO-NOT-TRACK FEATURES</a></li>
            <li><a href="#uslaws" className="hover:underline">DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?</a></li>
            <li><a href="#policyupdates" className="hover:underline">DO WE MAKE UPDATES TO THIS NOTICE?</a></li>
            <li><a href="#contact" className="hover:underline">HOW CAN YOU CONTACT US ABOUT THIS NOTICE?</a></li>
            <li><a href="#request" className="hover:underline">HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?</a></li>
          </ol>
        </section>

        {/* Full Sections */}
        <div className="mt-8 space-y-6 text-slate-700 text-xs sm:text-sm">
          
          {/* Section 1 */}
          <section id="infocollect" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>1. WHAT INFORMATION DO WE COLLECT?</h2>
            <h3>Personal information you disclose to us</h3>
            <p className="text-xs italic text-slate-500 mb-2">
              <strong>In Short:</strong> We collect personal information that you provide to us.
            </p>
            <p className="mb-3 leading-relaxed">
              We collect personal information that you voluntarily provide to us when you register on the Services, express an interest in obtaining information about us or our products and Services, when you participate in activities on the Services, or otherwise when you contact us.
            </p>
            
            <p className="font-semibold text-slate-900 mb-1">Personal Information Provided by You.</p>
            <p className="mb-2">The personal information that we collect depends on the context of your interactions with us and the Services, the choices you make, and the products and features you use. The personal information we collect may include:</p>
            <ul className="list-disc pl-5 space-y-0.5 mb-3 text-xs sm:text-sm">
              <li>Names</li>
              <li>Phone numbers</li>
              <li>Email addresses</li>
              <li>Mailing addresses</li>
              <li>Passwords</li>
            </ul>

            <p className="font-semibold text-slate-900 mb-1">Sensitive Information.</p>
            <p className="mb-3">We do not process sensitive information.</p>

            <p className="font-semibold text-slate-900 mb-1">Payment Data.</p>
            <p className="mb-3">
              We may collect data necessary to process your payment if you choose to make purchases, such as your payment instrument number, and the security code associated with your payment instrument. All payment data is handled and stored by{' '}
              <strong className="text-slate-900">Stripe</strong>. You may find their privacy notice link here:{' '}
              <a href="https://stripe.com/privacy" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                https://stripe.com/privacy
              </a>.
            </p>

            <p className="font-semibold text-slate-900 mb-1">Application Data.</p>
            <p className="mb-2">If you use our application(s), we also may collect the following information if you choose to provide us with access or permission:</p>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
              <li>
                <em>Mobile Device Access.</em> We may request access or permission to certain features from your mobile device, including your mobile device&apos;s camera and other features. If you wish to change our access or permissions, you may do so in your device&apos;s settings.
              </li>
              <li>
                <em>Mobile Device Data.</em> We automatically collect device information (such as your mobile device ID, model, and manufacturer), operating system, version information, system configuration information, device and application identification numbers, browser type and version, hardware model, Internet service provider and/or mobile carrier, and Internet Protocol (IP) address (or proxy server).
              </li>
            </ul>
          </section>

          {/* Section 2 */}
          <section id="infouse" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>2. HOW DO WE PROCESS YOUR INFORMATION?</h2>
            <p className="text-xs italic text-slate-500 mb-2">
              <strong>In Short:</strong> We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law. We may also process your information for other purposes with your consent.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li><strong>To facilitate account creation and authentication and manage user accounts.</strong> We process your information so you can create and log in to your account, as well as keep your account in working order.</li>
              <li><strong>To deliver and facilitate delivery of services to the user.</strong> We process your information to provide you with the requested storage and pickup/delivery services.</li>
              <li><strong>To send administrative information to you.</strong> We process your information to send you details about our products, services, changes to our terms and policies, and other similar information.</li>
              <li><strong>To fulfill and manage your orders.</strong> We process your information to fulfill and manage your orders, payments, returns, and exchanges made through the Services.</li>
            </ul>
          </section>

          {/* Section 3 */}
          <section id="whoshare" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>3. WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?</h2>
            <p className="text-xs italic text-slate-500 mb-2">
              <strong>In Short:</strong> We may share information in specific situations described in this section and/or with specific third parties.
            </p>
            <p className="leading-relaxed">
              We may need to share your personal information in the following situations: Business Transfers (during negotiations or completion of any merger, sale of company assets, financing, or acquisition of all or a portion of our business to another company) and with Vendors/Service Providers (such as payment processing via Stripe).
            </p>
          </section>

          {/* Section 4 */}
          <section id="cookies" className="scroll-mt-6 border-t border-slate-100 pt-5 space-y-3">
            <h2>4. DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?</h2>
            <p className="leading-relaxed">
              <strong>In Short:</strong> We may use cookies and similar tracking technologies to access or store information to deliver security, essential web functions, session persistence, payment fraud prevention, and performance analytics.
            </p>
            <p className="leading-relaxed">
              Cookies are small text files placed on your device when you visit our website. They allow our site to recognize your device, remember your login session, process bookings securely, and improve our services.
            </p>
            
            <h3 className="font-semibold text-slate-900 mt-3">Categories of Cookies We Use:</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600">
              <li><strong>Strictly Necessary Cookies:</strong> Required for the website to function (e.g., maintaining your login session via Supabase, page routing via Next.js). These cannot be switched off.</li>
              <li><strong>Payment Processing Cookies:</strong> Set by our payment processor, Stripe (e.g., <code className="bg-slate-100 px-1 py-0.5 rounded">__stripe_mid</code>, <code className="bg-slate-100 px-1 py-0.5 rounded">__stripe_sid</code>), to support secure checkout and fraud prevention.</li>
              <li><strong>Functional & Local Storage:</strong> Remembers your workflow choices on the site (such as temporary box retrieval selections saved in browser <code className="bg-slate-100 px-1 py-0.5 rounded">localStorage</code> during checkout).</li>
              <li><strong>Analytics Cookies:</strong> Help us understand site traffic and usage (e.g., Google Analytics). You can opt out via browser extensions or Google&apos;s opt-out add-on.</li>
            </ul>

            {/* Cookie Table */}
            <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden text-xs sm:text-sm">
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
                    <td className="p-2.5">Maintains login session & authenticates requests</td>
                    <td className="p-2.5">Strictly necessary</td>
                    <td className="p-2.5">Session / Up to 1 year</td>
                  </tr>
                  <tr className="bg-slate-50/50">
                    <td className="p-2.5 font-medium text-slate-800">Stripe (__stripe_mid, __stripe_sid)</td>
                    <td className="p-2.5">Supports secure checkout & fraud prevention</td>
                    <td className="p-2.5">Necessary (Payment)</td>
                    <td className="p-2.5">Up to 1 year</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-medium text-slate-800">Next.js Framework Cookie</td>
                    <td className="p-2.5">Server rendering, routing, site navigation</td>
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
                    <td className="p-2.5 font-medium text-slate-800">Google Analytics (_ga, _gid)</td>
                    <td className="p-2.5">Measures site usage, traffic & page performance</td>
                    <td className="p-2.5">Analytics</td>
                    <td className="p-2.5">Up to 2 years</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              For complete details regarding cookie controls, mobile apps, and opt-out options, please view our dedicated{' '}
              <a href="/cookies" className="text-blue-600 hover:underline font-medium">Cookie Policy page</a>.
            </p>
          </section>

          {/* Section 5 */}
          <section id="inforetain" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>5. HOW LONG DO WE KEEP YOUR INFORMATION?</h2>
            <p className="leading-relaxed">
              We keep your information for as long as necessary to fulfill the purposes outlined in this Privacy Notice unless otherwise required by law (such as tax, accounting, or other legal requirements). When we have no ongoing legitimate business need to process your personal information, we will either delete or anonymize such information.
            </p>
          </section>

          {/* Section 6 */}
          <section id="infosafe" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>6. HOW DO WE KEEP YOUR INFORMATION SAFE?</h2>
            <p className="leading-relaxed">
              We have implemented appropriate organizational and technical security measures designed to protect the security of any personal information we process. However, despite our safeguards and efforts to secure your information, no electronic transmission over the Internet or information storage technology can be guaranteed to be 100% secure.
            </p>
          </section>

          {/* Section 7 */}
          <section id="infominors" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>7. DO WE COLLECT INFORMATION FROM MINORS?</h2>
            <p className="leading-relaxed">
              We do not knowingly solicit data from or market to children under 18 years of age. By using the Services, you represent that you are at least 18.
            </p>
          </section>

          {/* Section 8 */}
          <section id="privacyrights" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>8. WHAT ARE YOUR PRIVACY RIGHTS?</h2>
            <p className="mb-2 leading-relaxed">
              Depending on your location, you may have rights under applicable data protection laws, including the right to request access to and receive a copy of your personal information, request rectification or erasure, or restrict processing.
            </p>
            <p>
              If you wish to make a request, you can contact us at{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline">
                fortloxstorage@gmail.com
              </a>.
            </p>
          </section>

          {/* Section 9 */}
          <section id="DNT" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>9. CONTROLS FOR DO-NOT-TRACK FEATURES</h2>
            <p className="leading-relaxed">
              Most web browsers and some mobile operating systems include a Do-Not-Track (&quot;DNT&quot;) feature or setting you can activate to signal your privacy preference. No uniform technology standard for recognizing and implementing DNT signals has been finalized.
            </p>
          </section>

          {/* Section 10 */}
          <section id="uslaws" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>10. DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?</h2>
            <p className="leading-relaxed">
              If you are a resident of certain US states (including California, Virginia, Colorado, Connecticut, or Utah), you may have specific rights regarding access, deletion, and opt-out of personal information processing under applicable state statutes.
            </p>
          </section>

          {/* Section 11 */}
          <section id="policyupdates" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>11. DO WE MAKE UPDATES TO THIS NOTICE?</h2>
            <p className="leading-relaxed">
              We may update this Privacy Notice from time to time. The updated version will be indicated by an updated &quot;Revised&quot; date and the updated version will be effective as soon as it is accessible.
            </p>
          </section>

          {/* Section 12 */}
          <section id="contact" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>12. HOW CAN YOU CONTACT US ABOUT THIS NOTICE?</h2>
            <p className="mb-2 leading-relaxed">
              If you have questions or comments about this notice, you may email us at{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline font-medium">
                fortloxstorage@gmail.com
              </a>{' '}
              or write to us by post at:
            </p>
            <address className="not-italic text-xs sm:text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <strong>FortLox LLC</strong><br />
              Attn: Privacy Officer<br />
              2401 BAY DRIVE<br />
              POMPANO BEACH, FL 33062<br />
              Email: fortloxstorage@gmail.com
            </address>
          </section>

          {/* Section 13 */}
          <section id="request" className="scroll-mt-6 border-t border-slate-100 pt-5">
            <h2>13. HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?</h2>
            <p className="leading-relaxed">
              In the Fort Lox mobile app, open Account Settings and select Delete Account. Your account
              can be deleted when you have no active subscription, no assigned boxes, and no outstanding
              requests. Complete or cancel outstanding requests and return your boxes first. You will be
              asked to verify your password and confirm permanent deletion. Deletion removes your
              login, profile, personal app data, completed and cancelled request history, associated
              stored files, and notification registrations. Historical payment records may remain
              with Stripe under its privacy and retention policies.
            </p>
            <p className="leading-relaxed">
              Based on the applicable laws of your country or state, you may have the right to request access to the personal information we collect from you, change that information, or delete it. To request to review, update, or delete your personal information, please submit a request by emailing{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline font-medium">
                fortloxstorage@gmail.com
              </a>.
            </p>
          </section>

        </div>
      </div>
    </main>
  );
}
