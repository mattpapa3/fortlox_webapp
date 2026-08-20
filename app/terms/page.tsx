import React from 'react';

export const metadata = {
  title: 'Terms of Service | Fort Lox Storage',
  description: 'Terms of Service and Customer Agreement for Fort Lox Storage.',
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
          margin-bottom: 0.5rem !important;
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
        .terms-page h3 {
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
          <h1>TERMS OF SERVICE</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Last updated <span className="font-semibold text-slate-700">August 11, 2026</span>
          </p>
        </div>

        {/* Intro */}
        <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
          <p>
            Welcome to <strong>Fort Lox Storage</strong>! These Terms of Service (&quot;<strong>Terms</strong>&quot;) govern your access to and use of our website ({' '}
            <a href="https://fortloxstorage.com" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-medium">
              fortloxstorage.com
            </a>
            ), mobile application, storage services, pickup and delivery services, and related offerings (collectively, the &quot;<strong>Services</strong>&quot;). The Services are owned and operated by <strong>FortLox LLC</strong> (&quot;<strong>Fort Lox</strong>,&quot; &quot;<strong>we</strong>,&quot; &quot;<strong>us</strong>,&quot; or &quot;<strong>our</strong>&quot;).
          </p>
          <p className="bg-amber-50 p-3.5 rounded-lg border border-amber-200 text-xs sm:text-sm text-amber-900 font-medium">
            <strong>PLEASE READ THESE TERMS CAREFULLY BEFORE USING OUR SERVICES.</strong> BY CREATING AN ACCOUNT, PURCHASING A SUBSCRIPTION, OR USING ANY PORTION OF OUR SERVICES, YOU AGREE TO BE BOUND BY THESE TERMS. IF YOU DO NOT AGREE, YOU MAY NOT USE OUR SERVICES.
          </p>
        </div>

        {/* Table of Contents */}
        <section className="mt-8 pt-6 border-t border-slate-200">
          <h2>TABLE OF CONTENTS</h2>
          <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-blue-600 mt-3 font-medium">
            <li><a href="#agreement" className="hover:underline">AGREEMENT TO TERMS</a></li>
            <li><a href="#eligibility" className="hover:underline">ELIGIBILITY AND ACCOUNTS</a></li>
            <li><a href="#storage-services" className="hover:underline">STORAGE SERVICES</a></li>
            <li><a href="#subscriptions-payment" className="hover:underline">SUBSCRIPTIONS, FEES, AND PAYMENT</a></li>
            <li><a href="#user-content" className="hover:underline">USER CONTENT</a></li>
            <li><a href="#acceptable-use" className="hover:underline">ACCEPTABLE USE</a></li>
            <li><a href="#intellectual-property" className="hover:underline">INTELLECTUAL PROPERTY</a></li>
            <li><a href="#third-party-services" className="hover:underline">THIRD-PARTY SERVICES</a></li>
            <li><a href="#disclaimers" className="hover:underline">DISCLAIMERS</a></li>
            <li><a href="#limitation-of-liability" className="hover:underline">LIMITATION OF LIABILITY</a></li>
            <li><a href="#indemnification" className="hover:underline">INDEMNIFICATION</a></li>
            <li><a href="#termination" className="hover:underline">TERM, SUSPENSION, AND TERMINATION</a></li>
            <li><a href="#dispute-resolution" className="hover:underline">DISPUTE RESOLUTION AND ARBITRATION</a></li>
            <li><a href="#governing-law" className="hover:underline">GOVERNING LAW AND VENUE</a></li>
            <li><a href="#changes" className="hover:underline">CHANGES TO THESE TERMS</a></li>
            <li><a href="#miscellaneous" className="hover:underline">MISCELLANEOUS</a></li>
            <li><a href="#contact-us" className="hover:underline">CONTACT US</a></li>
          </ol>
        </section>

        {/* 1. Agreement to Terms */}
        <section id="agreement" className="scroll-mt-6 border-t border-slate-200 pt-6 mt-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>1. AGREEMENT TO TERMS</h2>
          <p>
            By accessing or using our Services, you confirm that you have read, understood, and agree to be bound by these Terms and our Privacy Policy (incorporated herein by reference). If you are using the Services on behalf of a company, organization, or other legal entity, you represent and warrant that you have the authority to bind that entity to these Terms.
          </p>
        </section>

        {/* 2. Eligibility and Accounts */}
        <section id="eligibility" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>2. ELIGIBILITY AND ACCOUNTS</h2>
          <div>
            <h3>2.1 Eligibility</h3>
            <p>
              You must be at least 18 years old (or the legal age of majority in your jurisdiction) to use our Services. By using the Services, you represent and warrant that you meet this requirement.
            </p>
          </div>
          <div>
            <h3>2.2 Account Registration</h3>
            <p>
              To access certain features (including subscribing to storage plans and managing stored items), you must register for an account. You agree to:
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-1">
              <li>Provide accurate, current, and complete information during registration;</li>
              <li>Maintain and promptly update your account information;</li>
              <li>Keep your login credentials secure and confidential; and</li>
              <li>Accept responsibility for all activities that occur under your account.</li>
            </ul>
            <p className="mt-2">
              You must notify us immediately at{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline">
                fortloxstorage@gmail.com
              </a>{' '}
              if you suspect unauthorized access to or breach of your account.
            </p>
          </div>
          <div>
            <h3>2.3 Admin and Staff Accounts</h3>
            <p>
              Certain administrative features, portals, or driver interfaces are restricted strictly to authorized Fort Lox personnel. Any unauthorized access to or tampering with admin or staff functionality is prohibited.
            </p>
          </div>
        </section>

        {/* 3. Storage Services */}
        <section id="storage-services" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>3. STORAGE SERVICES</h2>
          <div>
            <h3>3.1 Nature of the Storage Relationship</h3>
            <p>
              Fort Lox provides on-demand valet storage solutions. We store physical items (&quot;<strong>Stored Property</strong>&quot;) provided by you in accordance with your selected subscription tier. You retain title and ownership of all Stored Property. Fort Lox acts as a bailee for storage purposes only and does not acquire any ownership interest in your property.
            </p>
          </div>
          <div>
            <h3>3.2 Prohibited Items</h3>
            <p>
              You agree <strong>NOT</strong> to store any of the following items (&quot;<strong>Prohibited Items</strong>&quot;):
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-1.5">
              <li>Explosives, firearms, ammunition, or weapons of any kind</li>
              <li>Hazardous, toxic, radioactive, corrosive, or flammable materials</li>
              <li>Illegal drugs, controlled substances, or illegal contraband</li>
              <li>Perishable items, food, liquids, or items prone to spoilage or attracting pests</li>
              <li>Living creatures, plants, or organic materials</li>
              <li>Cash, currency, negotiable instruments, deeds, bullion, or high-value jewelry/collectibles (unless covered by separate written agreement)</li>
              <li>Stolen goods or property you do not have the legal right to possess and store</li>
              <li>Items that emit strong odors, leak liquids, or pose a safety hazard to personnel or other property</li>
            </ul>
            <p className="mt-2 text-slate-700 bg-slate-50 p-2.5 rounded border border-slate-200">
              Fort Lox reserves the right to inspect, refuse, or immediately remove any Stored Property that we reasonably suspect violates this section, without prior notice.
            </p>
          </div>
          <div>
            <h3>3.3 Access to Stored Property</h3>
            <p>
              Stored Property is kept in secure, climate-controlled or commercial storage facilities. Physical access by customers to the storage facility is not permitted unless specifically arranged. Delivery and retrieval of your Stored Property is managed through our on-demand pickup and delivery service via the mobile app or website.
            </p>
          </div>
          <div>
            <h3>3.4 Limitation of Liability for Stored Property</h3>
            <p>
              <strong>Standard Valuation:</strong> Unless additional insurance coverage is purchased, Fort Lox&apos;s total maximum liability for loss of or damage to Stored Property arising from any cause (including negligence) is limited to <strong>$0.60 per pound per item</strong>, up to a maximum total of <strong>$250 per box/item</strong>.
            </p>
            <p className="mt-2">
              <strong>Exclusions:</strong> Fort Lox is <strong>NOT</strong> liable for loss or damage resulting from:
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-1">
              <li>Improper or inadequate packaging, boxing, or securing by the customer</li>
              <li>Normal wear and tear, inherent vice, or gradual deterioration</li>
              <li>Pre-existing damage prior to pickup</li>
              <li>Acts of God, extreme weather, flooding, fire, civil unrest, or force majeure events beyond our control</li>
              <li>Loss or damage to Prohibited Items</li>
            </ul>
          </div>
          <div>
            <h3>3.5 Non-Payment, Default, and Lien Rights</h3>
            <p>
              <strong>Storage Lien:</strong> Pursuant to applicable state warehouse and self-storage laws, Fort Lox has a possessory lien upon all Stored Property for unpaid subscription fees, storage charges, handling fees, and enforcement expenses.
            </p>
            <p className="mt-2">
              <strong>Lien Enforcement:</strong> If your account remains past due for thirty (30) consecutive days, Fort Lox reserves the right to enforce its lien by selling, auctioning, disposing of, or otherwise liquidating Stored Property to satisfy outstanding balances, in accordance with state self-storage/warehouse lien laws. You remain liable for any remaining balance following liquidation.
            </p>
          </div>
        </section>

        {/* 4. Subscriptions, Fees, and Payment */}
        <section id="subscriptions-payment" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>4. SUBSCRIPTIONS, FEES, AND PAYMENT</h2>
          <div>
            <h3>4.1 Recurring Billing</h3>
            <p>
              Storage services are billed on a recurring subscription basis (monthly or annually, depending on your plan). By subscribing, you authorize Fort Lox (via our third-party payment processor, Stripe) to automatically charge your payment method on file on each recurring billing date.
            </p>
          </div>
          <div>
            <h3>4.2 Auto-Renewal and Cancellation</h3>
            <p>
              Subscriptions automatically renew at the end of each billing cycle unless cancelled. You may cancel your subscription at any time through your account settings or by contacting customer support. Cancellation will take effect at the end of the current paid billing period. No partial refunds are provided for mid-cycle cancellations. All Stored Property must be retrieved/delivered prior to account termination.
            </p>
          </div>
          <div>
            <h3>4.3 Price Changes</h3>
            <p>
              Fort Lox reserves the right to change subscription pricing or service fees. We will provide at least 30 days&apos; advance notice of any price increase via email or through the Services. Continued use of the Services after price changes take effect constitutes your agreement to the new pricing.
            </p>
          </div>
          <div>
            <h3>4.4 Refunds</h3>
            <p>
              All fees paid are non-refundable, except as expressly provided in these Terms or required by applicable law.
            </p>
          </div>
          <div>
            <h3>4.5 Late Fees and Failed Payments</h3>
            <p>
              If a payment fails or is overdue, Fort Lox may charge a late fee of $15 or 5% of the overdue balance (whichever is greater), to the extent permitted by law. Continued non-payment may result in service suspension and lien enforcement as described in Section 3.5.
            </p>
          </div>
        </section>

        {/* 5. User Content */}
        <section id="user-content" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>5. USER CONTENT</h2>
          <div>
            <h3>5.1 What This Covers</h3>
            <p>
              You may upload photos, box labels, item descriptions, names, profile images, and other content (&quot;<strong>User Content</strong>&quot;) to the app or website.
            </p>
          </div>
          <div>
            <h3>5.2 License to Fort Lox</h3>
            <p>
              You retain ownership of your User Content. By uploading User Content, you grant Fort Lox a worldwide, non-exclusive, royalty-free license to use, host, store, reproduce, and display your User Content solely to provide and improve the Services (e.g., displaying your item inventory to you).
            </p>
          </div>
          <div>
            <h3>5.3 Your Responsibility</h3>
            <p>
              You represent and warrant that your User Content does not violate any third-party rights (including copyright, trademark, privacy, or publicity rights) and is not unlawful, offensive, or harmful.
            </p>
          </div>
        </section>

        {/* 6. Acceptable Use */}
        <section id="acceptable-use" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>6. ACCEPTABLE USE</h2>
          <p>You agree <strong>NOT</strong> to engage in any of the following prohibited activities:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Using the Services for any illegal purpose or in violation of local, state, national, or international law</li>
            <li>Reverse engineering, decompiling, disassembling, or attempting to discover the source code of the app or backend services</li>
            <li>Using automated tools (bots, scrapers, crawlers) to access or harvest data from the Services without written permission</li>
            <li>Interfering with or disrupting the integrity, performance, or security of the Services or underlying servers/networks</li>
            <li>Impersonating any person, business, or Fort Lox employee/staff</li>
            <li>Attempting unauthorized access to user accounts, admin panels, database records, or API endpoints</li>
            <li>Uploading malicious code, viruses, malware, or software bugs</li>
          </ul>
        </section>

        {/* 7. Intellectual Property */}
        <section id="intellectual-property" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>7. INTELLECTUAL PROPERTY</h2>
          <p>
            The website, mobile application, trademarks, logos, service marks, copy, graphics, software, code, designs, and visual interfaces are the property of <strong>FortLox LLC</strong> or its licensors and are protected by copyright, trademark, and intellectual property laws. Except as expressly granted herein, no rights or licenses are granted to you.
          </p>
        </section>

        {/* 8. Third-Party Services */}
        <section id="third-party-services" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>8. THIRD-PARTY SERVICES</h2>
          <p>
            The Services may integrate with or link to third-party services, tools, or processors (such as Stripe for payments, Firebase for authentication/storage, map/geocoding services, and analytics providers). Fort Lox does not control and is not responsible for the content, privacy policies, or practices of any third-party services. Your interactions with third-party providers are governed by their respective terms and policies.
          </p>
        </section>

        {/* 9. Disclaimers */}
        <section id="disclaimers" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>9. DISCLAIMERS</h2>
          <p className="font-semibold text-slate-900 bg-slate-50 p-3 rounded-lg border border-slate-200">
            THE SERVICES (INCLUDING THE WEBSITE, MOBILE APPLICATION, AND STORAGE OFFERINGS) ARE PROVIDED ON AN &quot;AS IS&quot; AND &quot;AS AVAILABLE&quot; BASIS, WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED. TO THE FULLEST EXTENT PERMITTED BY LAW, FORT LOX DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT.
          </p>
          <p>
            FORT LOX DOES NOT WARRANT THAT THE SERVICES WILL BE UNINTERRUPTED, ERROR-FREE, SECURE, OR FREE OF VIRUSES OR HARMFUL COMPONENTS, OR THAT STORED PROPERTY WILL BE IMPERVIOUS TO ALL RISKS OF LOSS OR DAMAGE BEYOND OUR REASONABLE CONTROL.
          </p>
        </section>

        {/* 10. Limitation of Liability */}
        <section id="limitation-of-liability" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>10. LIMITATION OF LIABILITY</h2>
          <p className="font-semibold text-slate-900 bg-slate-50 p-3 rounded-lg border border-slate-200">
            TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, IN NO EVENT SHALL FORT LOX LLC, ITS OFFICERS, DIRECTORS, EMPLOYEES, AGENTS, OR AFFILIATES BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING BUT NOT LIMITED TO LOSS OF PROFITS, DATA, USE, GOODWILL, OR OTHER INTANGIBLE LOSSES, ARISING OUT OF OR IN CONNECTION WITH: (A) YOUR USE OR INABILITY TO USE THE SERVICES; (B) ANY LOSS OR DAMAGE TO STORED PROPERTY BEYOND THE LIMITS STATED IN SECTION 3.4; (C) UNAUTHORIZED ACCESS TO OR ALTERATION OF YOUR TRANSMISSIONS OR DATA; OR (D) STATEMENTS OR CONDUCT OF ANY THIRD PARTY ON THE SERVICES.
          </p>
          <p>
            IN NO EVENT SHALL FORT LOX&apos;S AGGREGATE LIABILITY FOR ALL CLAIMS ARISING OUT OF OR RELATING TO THESE TERMS OR THE SERVICES EXCEED THE GREATER OF: (A) THE TOTAL AMOUNT PAID BY YOU TO FORT LOX IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM; OR (B) $250.
          </p>
        </section>

        {/* 11. Indemnification */}
        <section id="indemnification" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>11. INDEMNIFICATION</h2>
          <p>
            You agree to defend, indemnify, and hold harmless FortLox LLC, its officers, directors, employees, contractors, and agents from and against any claims, liabilities, damages, losses, costs, and expenses (including reasonable attorneys&apos; fees) arising out of or in any way connected with: (a) your access to or use of the Services; (b) your violation of these Terms; (c) your storage of Prohibited Items; or (d) your violation of any third-party right, including intellectual property or privacy rights.
          </p>
        </section>

        {/* 12. Term, Suspension, and Termination */}
        <section id="termination" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>12. TERM, SUSPENSION, AND TERMINATION</h2>
          <div>
            <h3>12.1 Term</h3>
            <p>
              These Terms remain in full force and effect while you use the Services or maintain an active account.
            </p>
          </div>
          <div>
            <h3>12.2 Suspension and Termination</h3>
            <p>
              We may suspend or terminate your access to the Services or delete your account immediately, without prior notice or liability, if: (a) you breach any provision of these Terms; (b) required by law or legal process; (c) your account has delinquent fees as described in Section 3.5; or (d) we discontinue offering the Services.
            </p>
          </div>
          <div>
            <h3>12.3 Effect of Termination</h3>
            <p>
              Upon termination, your right to use the Services immediately ceases. Provisions of these Terms that by their nature should survive termination shall survive (including ownership, liability limits, indemnification, dispute resolution, and lien rights).
            </p>
          </div>
        </section>

        {/* 13. Dispute Resolution and Arbitration */}
        <section id="dispute-resolution" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>13. DISPUTE RESOLUTION AND ARBITRATION</h2>
          <div>
            <h3>13.1 Agreement to Arbitrate</h3>
            <p>
              You and Fort Lox agree that any dispute, claim, or controversy arising out of or relating to these Terms or the Services shall be resolved through final and binding individual arbitration, rather than in court, except as provided below.
            </p>
          </div>
          <div>
            <h3>13.2 Class Action Waiver</h3>
            <p className="font-semibold text-slate-900">
              YOU AND FORT LOX AGREE THAT EACH MAY BRING CLAIMS AGAINST THE OTHER ONLY IN YOUR OR ITS INDIVIDUAL CAPACITY, AND NOT AS A PLAINTIFF OR CLASS MEMBER IN ANY PURPORTED CLASS, CONSOLIDATED, OR REPRESENTATIVE PROCEEDING.
            </p>
          </div>
          <div>
            <h3>13.3 Right to Opt Out</h3>
            <p>
              You may opt out of this arbitration agreement by sending written notice of your decision to opt out to{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline">
                fortloxstorage@gmail.com
              </a>{' '}
              within thirty (30) days of first accepting these Terms.
            </p>
          </div>
        </section>

        {/* 14. Governing Law and Venue */}
        <section id="governing-law" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>14. GOVERNING LAW AND VENUE</h2>
          <p>
            These Terms shall be governed by and construed in accordance with the laws of the State of Delaware (or your operating jurisdiction), without regard to its conflict of law principles. Any legal suit, action, or proceeding arising out of these Terms that is not subject to arbitration shall be instituted exclusively in the federal or state courts located in the United States.
          </p>
        </section>

        {/* 15. Changes to These Terms */}
        <section id="changes" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>15. CHANGES TO THESE TERMS</h2>
          <p>
            We reserve the right to modify or replace these Terms at any time in our sole discretion. We will notify you of material changes by updating the &quot;Last Updated&quot; date at the top of these Terms and, where appropriate, sending an email or app notification. Your continued use of the Services following the posting of any changes constitutes acceptance of those changes.
          </p>
        </section>

        {/* 16. Miscellaneous */}
        <section id="miscellaneous" className="scroll-mt-6 border-t border-slate-100 pt-5 mt-6 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>16. MISCELLANEOUS</h2>
          <div>
            <h3>16.1 Entire Agreement</h3>
            <p>
              These Terms, together with our Privacy Policy and any applicable storage agreements, constitute the entire agreement between you and Fort Lox regarding the Services.
            </p>
          </div>
          <div>
            <h3>16.2 Severability</h3>
            <p>
              If any provision of these Terms is found to be unenforceable or invalid, that provision will be limited or eliminated to the minimum extent necessary so that these Terms will otherwise remain in full force and effect.
            </p>
          </div>
          <div>
            <h3>16.3 Assignment</h3>
            <p>
              You may not assign or transfer these Terms without our prior written consent. Fort Lox may assign these Terms without restriction.
            </p>
          </div>
          <div>
            <h3>16.4 No Waiver</h3>
            <p>
              Failure by Fort Lox to enforce any right or provision of these Terms will not be considered a waiver of those rights.
            </p>
          </div>
          <div>
            <h3>16.5 Notices</h3>
            <p>
              Legal notices to Fort Lox must be sent to{' '}
              <a href="mailto:fortloxstorage@gmail.com" className="text-blue-600 hover:underline">
                fortloxstorage@gmail.com
              </a>.
            </p>
          </div>
        </section>

        {/* 17. Contact Us */}
        <section id="contact-us" className="scroll-mt-6 border-t border-slate-200 pt-6 mt-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2>17. CONTACT US</h2>
          <p>
            If you have any questions or concerns about these Terms of Service, please contact us at:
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
