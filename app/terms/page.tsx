import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Terms of Service | Fort Lox Storage',
  description: 'Terms of Service for the Fort Lox Storage website and mobile application.',
};

export default function TermsOfServicePage() {
  return (
    <main className="terms-page min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <style>{`
        .terms-page h1 {
          font-size: 1.5rem !important;
          line-height: 1.3 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-bottom: 0.25rem !important;
          text-transform: none !important;
        }
        .terms-page h2 {
          font-size: 1.05rem !important;
          line-height: 1.4 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-top: 1.25rem !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
      `}</style>

      <div className="max-w-3xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-6 sm:p-8 text-slate-800">
        <div className="border-b border-slate-200 pb-4 mb-6">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Fort Lox Storage</p>
          <h1>Terms of Service — Website and Mobile Application</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Effective date <span className="font-semibold text-slate-700">October 1, 2026</span>
          </p>
        </div>

        <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
          <p className="bg-amber-50 p-3.5 rounded-lg border border-amber-200 text-xs sm:text-sm text-amber-900 font-medium">
            Please read these Terms carefully. They contain an agreement to arbitrate disputes on an individual basis (Section 16), a waiver of jury trial and class actions, and limitations on our liability. By creating an account or using the Platform you accept them.
          </p>

          <section id="agreement" className="scroll-mt-6">
            <h2>1. The Agreement</h2>
            <p>
              These Terms of Service (the &quot;Terms&quot;) are a binding agreement between you and FortLox LLC, a Florida limited liability company doing business as Fort Lox Storage (&quot;Fort Lox,&quot; &quot;we,&quot; &quot;us&quot; or &quot;our&quot;). They govern your use of the website at{' '}
              <a href="https://fortloxstorage.com" className="text-blue-600 hover:underline">https://fortloxstorage.com</a>, the Fort Lox mobile applications for iOS and Android, and every account, ordering, retrieval, scheduling, inventory, payment and support feature offered through them (together, the &quot;Platform&quot;).
            </p>
            <p>
              The Platform is the tool you use to rent, request, pay for and manage your storage Boxes. The storage itself is governed by the Fort Lox{' '}
              <Link href="/storage-agreement" className="text-blue-600 hover:underline font-medium">Storage Service Agreement</Link>{' '}
              and its Schedules (the &quot;Storage Agreement&quot;), which you sign electronically when you place your first order. If these Terms and the Storage Agreement conflict, the Storage Agreement controls as to the rental, storage, handling and return of Boxes and your property, and these Terms control as to the Platform. Our{' '}
              <Link href="/privacy" className="text-blue-600 hover:underline">Privacy Policy</Link> and{' '}
              <Link href="/cookies" className="text-blue-600 hover:underline">Cookie Policy</Link> describe how we collect and use information about you and are incorporated into these Terms.
            </p>
          </section>

          <section id="eligibility" className="scroll-mt-6">
            <h2>2. Who May Use the Platform</h2>
            <p>
              You must be at least 18 years old and able to enter a binding contract under Florida law. You must give accurate and complete information when you register and keep it current, including your name, mailing address, mobile number, email address and a valid payment method. You are responsible for everything that happens under your account and for keeping your login credentials confidential. Tell us right away at{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline">fortloxstorage@gmail.com</a> if you believe your account has been used without your permission. One account per customer. Fort Lox issues separate administrative accounts to its staff and couriers for storefront and order management, which are subject to internal policies and are not covered by these Terms.
            </p>
          </section>

          <section id="platform" className="scroll-mt-6">
            <h2>3. What the Platform Does</h2>
            <p>
              Through the Platform you can select a subscription package, order Boxes and the Fort Lox lock kit, sign the Storage Agreement, pay your charges, name each Box and log and photograph its contents under its QR code, request that a Box be pulled to the storefront holding area, schedule optional courier delivery and pickup where offered, track the status of your requests, and manage or cancel your subscription. An order is accepted when we confirm it in the Platform. Box sizes, packages, availability, the courier delivery area and appointment slots are shown at the time of ordering and may change. We may limit the number of Boxes you order and may decline an order for any lawful reason.
            </p>
          </section>

          <section id="payments" className="scroll-mt-6">
            <h2>4. Payments, Recurring Charges and Cancellation</h2>
            <p>
              Payments are processed by Stripe, Inc. (&quot;Stripe&quot;). By providing a payment method you authorize Fort Lox and Stripe to charge it for every amount you owe under these Terms and the Storage Agreement, including the initial charges shown at checkout, your monthly fee for each Box, courier fees, late fees, replacement and damage charges, return costs and administrative fees, and applicable taxes. Stripe&apos;s own terms apply to its services.
            </p>
            <p className="font-semibold text-slate-800">
              AUTOMATIC MONTHLY BILLING. Your monthly fee is a recurring charge. Beginning on the day you collect or receive each Box, and on the same day of each month after that, we will charge that Box&apos;s monthly fee to the payment method on file until the Box has been returned to us empty and in good condition. Your subscription does not end when you stop using the Platform. You may cancel at any time, effective at the end of the month you have already paid for, by cancelling in the Platform, by email to fortloxstorage@gmail.com, or by any other means we offered when you signed up, and then returning your Boxes as the Storage Agreement provides. We will send a receipt for each charge to the email on your account.
            </p>
            <p>
              Prices are shown at checkout and in the Storage Agreement&apos;s fee schedule. We may change fees on at least 30 days&apos; notice through the Platform or email. Promotional and pilot program codes are subject to the terms stated when offered and may be withdrawn. Charges are not prorated and are non-refundable except as stated in the Storage Agreement or required by law. If a charge fails, we may retry it, charge a late fee, and suspend retrievals and courier service until your account is current, as the Storage Agreement provides.
            </p>
          </section>

          <section id="content" className="scroll-mt-6">
            <h2>5. Your Inventory Records and Other Content</h2>
            <p>
              You may enter names, descriptions and photographs of the contents of your Boxes (&quot;Inventory Records&quot;) and send us messages, reviews, feedback and other content (together with Inventory Records, &quot;Your Content&quot;). You own Your Content. You give Fort Lox a non-exclusive, worldwide, royalty-free, sublicensable license to host, store, copy and display Your Content as needed to operate, support and improve the Platform and provide the storage services, and to use feedback and reviews, without your name unless you agree, in our marketing. This license survives termination of your account to the extent necessary to complete pending operations, maintain backups, and continue using feedback and reviews submitted before termination.
            </p>
            <p>
              Inventory Records are for your convenience. Fort Lox does not open your Boxes, does not verify what is in them, and does not confirm that your Inventory Records are accurate or complete. Inventory Records are not a receipt for, and are not evidence of, the contents or value of any Box, and they do not increase our liability under the Storage Agreement.
            </p>
            <p>
              Only you can view your Inventory Records through the Platform. Fort Lox staff and couriers have access to your account information and Inventory Records only as needed to operate the Platform, fulfill your requests, provide support, enforce these Terms and the Storage Agreement, and protect the safety of people and property. You authorize Fort Lox to disclose your account information and Inventory Records in response to a subpoena, court order, search warrant or other lawful request from a law enforcement or governmental authority, to the personal representative of your estate or your Authorized Contact as the Storage Agreement provides, and where Fort Lox reasonably believes disclosure is necessary to investigate suspected illegal activity or the storage of prohibited items, to protect its rights or property, or to protect the safety of any person.
            </p>
            <p>You are responsible for Your Content. You represent that you have the right to submit it and that it is lawful. We may remove Your Content that violates these Terms.</p>
          </section>

          <section id="cookies" className="scroll-mt-6">
            <h2>6. Cookies, Tracking Technologies and Chat Features</h2>
            <p>
              The Platform uses cookies, pixels, software development kits, analytics and similar technologies described in our Cookie Policy. Some are necessary for the Platform to work, such as login, checkout and fraud-prevention cookies. Others, such as analytics, advertising and social-media tracking technologies, and any session-replay or chat feature, are used only with your consent. When you first visit the website or open the app you will be asked to accept or decline non-essential technologies, and you may change your choice at any time through the cookie settings link on the website or the privacy settings in the app. If you decline, some features may not be available. By accepting, you consent to the collection and transmission of the information described in the Cookie Policy, including to the third-party providers named there, in accordance with the Florida Security of Communications Act, Chapter 934, Florida Statutes, and other applicable law. If the Platform offers a chat feature, you will be told before you use it whether the conversation is automated, recorded or shared with a third-party provider.
            </p>
          </section>

          <section id="communications" className="scroll-mt-6">
            <h2>7. Telephone Calls, Text Messages and Call Recording</h2>
            <p>
              <strong className="text-slate-800">Service communications.</strong> By creating an account you consent to receive emails, text messages (which may be sent through an automated system), push notifications and calls from Fort Lox and its couriers about your account, orders, retrievals, appointments, payments and legal notices. These are transactional and are not marketing. Message and data rates may apply. Reply STOP to any text to stop texts, understanding that you may then miss delivery and account notices, and HELP for help.
            </p>
            <p>
              <strong className="text-slate-800">Marketing consent.</strong> Fort Lox will send marketing calls or text messages, including through an automated system or prerecorded voice, only if you separately check the marketing consent box on the Platform and provide the telephone number to be contacted. That consent is your prior express written consent under the Florida Telephone Solicitation Act, Section 501.059, Florida Statutes, and the federal Telephone Consumer Protection Act. Your consent is not a condition of purchasing any Fort Lox product or service. You may revoke it at any time by replying STOP, by emailing fortloxstorage@gmail.com or through your account settings. Fort Lox keeps a record of the date, time, telephone number and consent language for each consent you give.
            </p>
            <p>
              <strong className="text-slate-800">Call recording.</strong> Calls to and from Fort Lox may be monitored or recorded for quality, training and record-keeping purposes. You will be told at the start of each call that it may be recorded, and by continuing the call you consent to the recording under Chapter 934, Florida Statutes.
            </p>
          </section>

          <section id="accessibility" className="scroll-mt-6">
            <h2>8. Accessibility</h2>
            <p>
              Fort Lox is committed to making the Platform usable by people with disabilities, including through screen readers and other assistive technology, and works to conform to recognized web accessibility guidelines. If you have difficulty using any part of the Platform, or would prefer to complete an order or a request by phone or in person at the storefront, contact us at fortloxstorage@gmail.com or +1 (754) 302-0185, and we will assist you.
            </p>
          </section>

          <section id="acceptable-use" className="scroll-mt-6">
            <h2>9. Acceptable Use</h2>
            <p>
              You agree not to use the Platform for any unlawful purpose or in violation of these Terms or the Storage Agreement, to access another person&apos;s account or any administrative account, to interfere with the operation or security of the Platform, to circumvent any security, authentication or access-control measures, to use any robot, spider, scraper or other automated means to access the Platform except as expressly permitted, to copy, scrape, reverse engineer or decompile the Platform except as the law expressly permits, to upload malicious code, to post false or defamatory reviews, to use the Platform to store or transport prohibited items, or to use the Platform for benchmarking or to develop a competing service.
            </p>
          </section>

          <section id="intellectual-property" className="scroll-mt-6">
            <h2>10. Intellectual Property</h2>
            <p>
              The Platform, its software, design, text, graphics and data, and the names and logos &quot;Fort Lox&quot; and &quot;Fort Lox Storage&quot; belong to Fort Lox or its licensors and are protected by intellectual property laws. We grant you a limited, personal, revocable, non-transferable right to use the Platform for its intended purpose while your account is in good standing. No other rights are granted.
            </p>
          </section>

          <section id="third-party" className="scroll-mt-6">
            <h2>11. Third-Party Services</h2>
            <p>
              The Platform relies on third-party providers, including Stripe for payments, hosting and authentication providers, mapping, messaging, telephone and analytics providers, and independent courier companies. We are not responsible for the acts, omissions, content or practices of third parties, which are governed by their own terms and privacy policies.
            </p>
          </section>

          <section id="electronic-records" className="scroll-mt-6">
            <h2>12. Electronic Records and Signatures</h2>
            <p>
              You agree that the Storage Agreement, these Terms and every notice, receipt, disclosure and other record relating to your account may be delivered and signed electronically, and that electronic signatures, checkbox acceptances and click-through acknowledgments in the Platform have the same effect as handwritten signatures under the federal E-SIGN Act and Section 668.50, Florida Statutes. You may withdraw your consent to electronic records by written notice, but doing so will end your ability to use the Platform. You may request a paper copy of any record by emailing fortloxstorage@gmail.com. Keep your email address and mobile number current, because notices sent to the contact information on your account are effective when sent.
            </p>
          </section>

          <section id="disclaimer" className="scroll-mt-6">
            <h2>13. Disclaimer of Warranties</h2>
            <p className="font-semibold text-slate-800">
              THE PLATFORM IS PROVIDED &quot;AS IS&quot; AND &quot;AS AVAILABLE.&quot; TO THE FULLEST EXTENT PERMITTED BY LAW, FORT LOX DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT. FORT LOX DOES NOT WARRANT THAT THE PLATFORM WILL BE UNINTERRUPTED, TIMELY, SECURE OR ERROR-FREE, THAT RETRIEVAL OR COURIER SLOTS WILL ALWAYS BE AVAILABLE, OR THAT INVENTORY RECORDS WILL BE PRESERVED. THE CARE OF YOUR STORED PROPERTY IS GOVERNED SOLELY BY THE STORAGE AGREEMENT.
            </p>
          </section>

          <section id="liability" className="scroll-mt-6">
            <h2>14. Limitation of Liability</h2>
            <p className="font-semibold text-slate-800">
              TO THE FULLEST EXTENT PERMITTED BY LAW, FORT LOX AND ITS MEMBERS, MANAGERS, EMPLOYEES, AGENTS AND COURIERS WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE DAMAGES, OR FOR ANY LOSS OF PROFITS, DATA OR GOODWILL, ARISING OUT OF OR RELATING TO THE PLATFORM, HOWEVER CAUSED AND UNDER ANY THEORY OF LIABILITY. FORT LOX&apos;S TOTAL LIABILITY FOR ALL CLAIMS RELATING TO THE PLATFORM WILL NOT EXCEED THE GREATER OF THE FEES YOU PAID TO FORT LOX IN THE TWELVE MONTHS BEFORE THE CLAIM AROSE OR ONE HUNDRED DOLLARS ($100). LIABILITY FOR LOSS OF OR DAMAGE TO STORED PROPERTY IS GOVERNED EXCLUSIVELY BY THE STORAGE AGREEMENT AND IS NOT INCREASED BY THESE TERMS. SOME JURISDICTIONS DO NOT ALLOW CERTAIN LIMITATIONS, SO SOME OF THESE LIMITATIONS MAY NOT APPLY TO YOU. FORT LOX WILL NOT BE LIABLE FOR ANY FAILURE OR DELAY IN PERFORMING ITS OBLIGATIONS UNDER THESE TERMS TO THE EXTENT CAUSED BY EVENTS BEYOND ITS REASONABLE CONTROL, INCLUDING NATURAL DISASTERS, ACTS OF GOVERNMENT, INTERNET OR TELECOMMUNICATIONS FAILURES, CYBERATTACKS, PANDEMICS, OR THIRD-PARTY PROVIDER OUTAGES.
            </p>
          </section>

          <section id="indemnification" className="scroll-mt-6">
            <h2>15. Indemnification; Suspension; Changes</h2>
            <p>
              You will defend, indemnify and hold harmless Fort Lox and its members, managers, employees, agents and couriers from all claims, losses, liabilities, damages, fines and expenses, including reasonable attorneys&apos; fees, investigation costs and settlement amounts, arising out of your breach of these Terms or the Storage Agreement, Your Content, your stored property, or your misuse of the Platform. Fort Lox may, at its expense, participate in the defense of any such claim, and you will not settle any claim without Fort Lox&apos;s prior written consent. Fort Lox may, at its option and expense, assume the exclusive defense and control of any matter subject to indemnification by you, and you agree to cooperate with Fort Lox&apos;s defense of such claim.
            </p>
            <p>
              We may suspend or terminate your access to the Platform if you breach these Terms or the Storage Agreement, fail to pay, store prohibited items, or if we reasonably believe your use presents a legal or safety risk. Termination of Platform access does not end your obligations under the Storage Agreement, including payment of monthly fees until your Boxes are returned, and does not affect Fort Lox&apos;s rights in your stored property. You may close your account at any time after all Boxes have been returned and all charges paid.
            </p>
            <p>
              We may revise these Terms. We will post the revised Terms in the Platform and, for material changes, notify you by email or in-app notice at least 14 days before they take effect. Your continued use of the Platform after the effective date is acceptance of the revised Terms. If you do not agree, stop using the Platform and return your Boxes as the Storage Agreement provides. Sections 4, 5, 9, 10, 12, 13 through 16 and 18 survive termination.
            </p>
          </section>

          <section id="disputes" className="scroll-mt-6">
            <h2>16. Dispute Resolution, Arbitration and Class Waiver</h2>
            <p>
              <strong className="text-slate-800">Informal resolution first.</strong> Before starting arbitration or any lawsuit, you agree to email a description of the dispute to fortloxstorage@gmail.com and give us 60 days to resolve it with you.
            </p>
            <p>
              <strong className="text-slate-800">Binding arbitration.</strong> Except as stated below, any dispute, claim or controversy between you and Fort Lox arising out of or relating to these Terms, the Storage Agreement, the Platform or the storage services, including their existence, validity or termination, will be resolved by binding individual arbitration administered by the American Arbitration Association under its Consumer Arbitration Rules. The Federal Arbitration Act governs this Section. The arbitration will take place in Broward County, Florida, or by video conference, and the arbitrator may award any relief a court could award to the individual claimant, subject to the limitations and exclusions in these Terms including Sections 13 and 14. Either party may instead bring an individual claim in small claims court in Broward County, Florida, and either party may seek injunctive relief in court to protect intellectual property or to enforce Fort Lox&apos;s rights in stored property under the Storage Agreement.
            </p>
            <p className="font-semibold text-slate-800">
              CLASS ACTION AND JURY WAIVER. YOU AND FORT LOX EACH AGREE TO BRING CLAIMS ONLY IN AN INDIVIDUAL CAPACITY AND NOT AS A PLAINTIFF OR CLASS MEMBER IN ANY CLASS, CONSOLIDATED OR REPRESENTATIVE PROCEEDING, AND EACH WAIVES ANY RIGHT TO A JURY TRIAL FOR ANY DISPUTE THAT IS LITIGATED IN COURT.
            </p>
            <p>
              <strong className="text-slate-800">Opt-out.</strong> You may reject this arbitration agreement by emailing fortloxstorage@gmail.com within 30 days after you first accept these Terms, stating your name, account email and that you opt out of arbitration. Opting out does not affect any other provision of these Terms.
            </p>
          </section>

          <section id="governing-law" className="scroll-mt-6">
            <h2>17. Governing Law and Venue</h2>
            <p>
              These Terms are governed by the laws of the State of Florida without regard to its conflict-of-laws rules. Any dispute not subject to arbitration will be brought exclusively in the state or federal courts located in Broward County, Florida, and you consent to their jurisdiction.
            </p>
          </section>

          <section id="contact" className="scroll-mt-6">
            <h2>18. General; Contact</h2>
            <p>
              These Terms, the Privacy Policy, the Cookie Policy and the Storage Agreement are the entire agreement between you and Fort Lox about the Platform. If any provision is unenforceable, the rest remains in effect. Our failure to enforce a provision is not a waiver. You may not assign these Terms; any attempted assignment is void. Fort Lox may assign them freely, including to an affiliate, a successor to all or part of its business, or any entity in connection with a merger, acquisition, reorganization or sale of assets, without notice to you. Notices to Fort Lox must be sent to FortLox LLC, [15553 SW 16th Street, Davie, FL 33326], with a copy by email to fortloxstorage@gmail.com. Notices to you will be sent to the email address or mobile number on your account or posted in the Platform. Questions about these Terms may be directed to FortLox LLC d/b/a Fort Lox Storage, storefront at 1331 S. Dixie Highway, Unit 5-A, Pompano Beach, Florida, fortloxstorage@gmail.com, https://fortloxstorage.com.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
