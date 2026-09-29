import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Storage Service Agreement | Fort Lox Storage',
  description: 'Fort Lox Storage Service Agreement for box rental and storage.',
};

const sectionClass = 'scroll-mt-6 space-y-3';

export default function StorageAgreementPage() {
  return (
    <main className="agreement-page min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <style>{`
        .agreement-page h1 {
          font-size: 1.5rem !important;
          line-height: 1.3 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-bottom: 0.25rem !important;
          text-transform: none !important;
        }
        .agreement-page h2 {
          font-size: 1.05rem !important;
          line-height: 1.4 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-top: 1.25rem !important;
          margin-bottom: 0.5rem !important;
          text-transform: none !important;
        }
        .agreement-page h3 {
          font-size: 0.95rem !important;
          line-height: 1.4 !important;
          color: #0f172a !important;
          font-weight: 700 !important;
          margin-top: 1rem !important;
          margin-bottom: 0.35rem !important;
          text-transform: none !important;
        }
        .agreement-page table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.8125rem;
          margin-top: 0.5rem;
        }
        .agreement-page th,
        .agreement-page td {
          border: 1px solid #e2e8f0;
          padding: 0.5rem 0.6rem;
          text-align: left;
          vertical-align: top;
        }
        .agreement-page th {
          background: #f8fafc;
          color: #0f172a;
          font-weight: 700;
        }
      `}</style>

      <div className="max-w-3xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-6 sm:p-8 text-slate-800">
        <div className="border-b border-slate-200 pb-4 mb-6">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Fort Lox</p>
          <h1>Storage Service Agreement</h1>
          <p className="mt-1 text-sm text-slate-600">Box Rental and Storage</p>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Revision <span className="font-semibold text-slate-700">September 28, 2026</span>
          </p>
        </div>

        <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
          <p>
            This Storage Service Agreement (the &quot;Agreement&quot;) is between FortLox LLC, a Florida limited liability company doing business as Fort Lox Storage (&quot;Fort Lox&quot;), and the customer identified in the Fort Lox account through which this Agreement is accepted (&quot;Customer&quot; or &quot;you&quot;). It takes effect on the date you accept it electronically. Schedule A (Storefront, Retrieval and Courier Policy), Schedule B (Subscription Packages, Weight Limits, Prohibited Items and Fees) and, where you are enrolled in the pilot program, Schedule C (Pilot Program Acknowledgment) are part of this Agreement, together with the Fort Lox{' '}
            <Link href="/terms" className="text-blue-600 hover:underline">Terms of Service</Link> and{' '}
            <Link href="/privacy" className="text-blue-600 hover:underline">Privacy Policy</Link>.
          </p>
          <p className="bg-amber-50 p-3.5 rounded-lg border border-amber-200 text-xs sm:text-sm text-amber-900 font-medium">
            PLEASE READ THIS AGREEMENT CAREFULLY. IT PROVIDES FOR AUTOMATIC MONTHLY BILLING UNTIL YOUR BOXES ARE RETURNED (SECTION 5), LIMITS FORT LOX&apos;S LIABILITY FOR YOUR PROPERTY (SECTION 9), ALLOWS FORT LOX TO END YOUR STORAGE, RETURN YOUR BOXES AND KEEP YOUR DEPOSIT IF YOU DO NOT PAY (SECTION 11), GIVES FORT LOX A LIEN ON YOUR STORED PROPERTY (SECTION 12), AND REQUIRES ARBITRATION OF DISPUTES ON AN INDIVIDUAL BASIS (SECTION 19).
          </p>

          <section id="service" className={sectionClass}>
            <h2>1. The Service</h2>
            <p>
              Fort Lox rents you one or more storage boxes (each a &quot;Box&quot;) under the subscription package you select, and stores each Box for you at its facility. You pick up your empty Boxes at the Fort Lox storefront, or, where Fort Lox offers it, have them delivered by courier for the fee in Schedule B. You pack and lock each Box at your home and either bring it back to the storefront or, where offered, schedule a courier pickup. Fort Lox stores the Box on its shelving until you ask for it. When you want a Box, you request it in the Fort Lox app or website, Fort Lox pulls it to the storefront holding area during business hours, and you collect it by scanning its QR code. You may open the Box at the storefront or take it home for as long as you like. While you are paying the monthly fee, the Box is yours to use wherever it is (the &quot;Service&quot;). The property you place in a Box is your &quot;Stored Property.&quot;
            </p>
            <p>
              Fort Lox&apos;s storefront and facility are located at 1331 S. Dixie Highway, Unit 5-A, Pompano Beach, Florida, 33060 and the adjacent storage area (together, the &quot;Facility&quot;). Fort Lox may store your Boxes at the Facility or at any other Florida location it operates, subject to Section 13.
            </p>
          </section>

          <section id="relationship" className={sectionClass}>
            <h2>2. Nature of Our Relationship</h2>
            <p>
              While a Box is in Fort Lox&apos;s possession, Fort Lox holds it and your Stored Property as a warehouse and bailee for hire under Chapter 677, Florida Statutes. While a Box is in your possession, this Agreement is a rental of personal property and the Box and its contents are at your risk. This Agreement is not a lease of real property. It gives you no right to enter the storage area of the Facility or any space within it, and Fort Lox alone decides where and how Boxes are shelved. Fort Lox is not an insurer, is not a mover or carrier, and is not your agent.
            </p>
          </section>

          <section id="packages" className={sectionClass}>
            <h2>3. Subscription Packages</h2>
            <p>
              Fort Lox offers subscription packages that differ by Box size, number of Boxes, term of commitment and price, as described in the app and in Schedule B. Your package is the one shown at checkout. Multi-Box discounts apply as stated at checkout. Fort Lox may add, change or withdraw packages for new orders at any time, and may change the fees under an existing package on at least 30 days&apos; written notice; if you do not accept the new fees you may terminate this Agreement before the new fees take effect by returning your Boxes under Section 14, in which case the prior fees apply through the date of return.
            </p>
          </section>

          <section id="boxes" className={sectionClass}>
            <h2>4. Boxes and Lock Kit</h2>
            <p>
              Boxes remain Fort Lox&apos;s property. You may use a Box only to store your own Stored Property under this Agreement, may not alter it, and may not let anyone else use it. You must purchase the Fort Lox lock kit (the &quot;Lock Kit&quot;) with your first order and must secure each Box with a Fort Lox lock before returning it to Fort Lox. Fort Lox will not accept a Box that is not locked. You are responsible for your key or combination. Fort Lox does not keep a copy and will not open a Box except as Section 8 permits. You must return each Box empty, clean and in the condition in which you received it, ordinary wear excepted. If a Box is lost, stolen or damaged while in your possession or is returned damaged or not empty, you will pay the replacement, cleaning or repair charge in Schedule B.
            </p>
          </section>

          <section id="billing" className={sectionClass}>
            <h2>5. Term, Fees, Deposit and Automatic Billing</h2>
            <p>
              Storage of each Box begins on the date you collect it at the storefront or it is delivered to you (the &quot;Start Date&quot;). This Agreement continues month to month and renews automatically each month until every Box has been received back by Fort Lox empty and in good condition. [Optional annual package: If you select an annual package, the initial term is twelve months from the first Start Date, prepaid at the annual rate, and the Agreement continues month to month after that.]
            </p>
            <p>
              At checkout you pay the first month&apos;s fee for each Box, the deposit described below, the Lock Kit, and any delivery fee shown at checkout, less any promotional code. The fees are stated in Schedule B and at checkout.
            </p>
            <p className="font-semibold text-slate-800">
              AUTOMATIC MONTHLY BILLING. The monthly fee for each Box is a recurring charge. Fort Lox will charge the payment method on file on the Start Date of each Box and on the same day of every month after that (or the last day of a shorter month) until the Box is received back by Fort Lox empty and in good condition. Stopping use of the app, closing your account or removing your payment method does not stop the charge. To end the monthly fee for a Box you must return it as provided in Section 14. You may cancel at any time, effective at the end of the month you have already paid for, with no advance notice, through the app or website, or by email to fortloxstorage@gmail.com. Monthly fees are charged in advance, are not prorated, and are not refunded for any part of a month. Fort Lox will send a receipt for each charge to the email on your account.
            </p>
            <p>
              You authorize Fort Lox and its payment processor to charge the payment method on file for every amount you owe under this Agreement, including delivery, pickup and handling fees, late fees, replacement, cleaning and repair charges, return costs and administrative fees under Section 11, lien enforcement costs, and applicable taxes. You must keep a valid payment method on file. A payment not received within five days after its due date is late, and Fort Lox may charge the late fee in Schedule B.
            </p>
            <p>
              <strong className="text-slate-800">Deposit.</strong> You will pay a deposit for each Box (the &quot;Deposit&quot;), calculated automatically at checkout by the number and size of Boxes ordered, in the amount stated in Schedule B. The Deposit secures your obligations under this Agreement and is set at the replacement cost of the Box, the cost of returning the Box to you, and Fort Lox&apos;s administrative fee for processing a default. Fort Lox holds the Deposit without interest and may apply it to any amount you owe, including under Section 11. When you terminate and every Box has been returned empty, clean and undamaged, Fort Lox will refund the Deposit, less any amounts applied, to the payment method on file within [14] days after the last Box is received back, with an itemized statement of any deductions.
            </p>
          </section>

          <section id="access" className={sectionClass}>
            <h2>6. Access and Retrieval</h2>
            <p>
              You may request any Box as often as you like during Fort Lox&apos;s business hours, which are posted at the storefront and in the app. Requests are made in the app or website. Fort Lox will have the Box in the storefront holding area within [one business day] after your request, or sooner where the app so indicates. To collect a Box you or an adult you have authorized in the app must present government-issued identification and scan the Box&apos;s QR code, and Fort Lox will record the release. You may open the Box in the customer area of the storefront or take it home. Fort Lox may set reasonable limits on the number of Boxes staged in the holding area at one time, may charge the handling fee in Schedule B for more than [four] retrievals of the same Box in a calendar month, and may require that a Box left in the holding area more than [three] business days after it is ready be returned to storage.
            </p>
            <p>Where Fort Lox offers courier delivery and pickup, it is an optional service within the delivery area shown in the app, for the flat fee in Schedule B, subject to courier availability, and governed by Schedule A.</p>
          </section>

          <section id="packing" className={sectionClass}>
            <h2>7. Packing, Weight Limits and Prohibited Items</h2>
            <p>
              You are solely responsible for packing your Stored Property. You must pack each Box so that its contents are protected from ordinary handling, must not exceed the weight limit for that Box size in Schedule B, and must not place in any Box any item listed as prohibited in Schedule B or otherwise unlawful, hazardous, perishable or living, or that could damage other property or the Facility (&quot;Prohibited Items&quot;). Each time you return a Box to Fort Lox you will certify electronically that it contains no Prohibited Items, is within the weight limit and is securely locked. Fort Lox and its couriers may refuse to accept, and may return to you at your expense, any Box that is overweight, unlocked, leaking, damaged, emitting odors, or that Fort Lox reasonably believes contains Prohibited Items. You are liable for all loss, damage, cleanup costs, fines and claims caused by Prohibited Items or improper packing.
            </p>
          </section>

          <section id="inventory" className={sectionClass}>
            <h2>8. Inventory Records and Opening a Box</h2>
            <p>
              The app allows you to name each Box and to record and photograph its contents under its QR code (&quot;Inventory Records&quot;). Inventory Records are for your convenience only. Fort Lox does not verify them, and they are not a warehouse receipt for, or evidence of, the contents, condition or value of any Box. Only you can view your Inventory Records, except as the Terms of Service permit disclosure to Fort Lox staff for operations and support and to law enforcement and governmental authorities as described in Section 13.
            </p>
            <p>
              Fort Lox will not open a Box except (a) with your consent, (b) when Fort Lox reasonably believes the Box contains Prohibited Items or presents a risk to people or property, (c) when required by law, a court order, a warrant or a governmental authority, (d) to enforce its lien under Section 12, or (e) to identify and return Stored Property under Section 13. If Fort Lox opens a Box, it will document the opening and contents by photograph and notify you promptly unless the law prohibits notice. Fort Lox may remove and dispose of Prohibited Items found in a Box, may report them to the appropriate authorities, and may charge you the disposal fee in Schedule B and any actual costs.
            </p>
          </section>

          <section id="liability" className={sectionClass}>
            <h2>9. Care of Stored Property, Declared Value and Limitation of Liability</h2>
            <p>
              While a Box is in its possession, Fort Lox will exercise the care of a reasonably careful person in storing and handling it. Fort Lox stores Boxes in a climate-controlled area but does not guarantee any particular temperature or humidity. Fort Lox is not liable for loss or damage caused by fire, flood, storm, hurricane, water intrusion, mold, mildew, pests, power failure, theft by third parties, acts of God or any cause beyond its reasonable control, except to the extent caused by Fort Lox&apos;s failure to exercise reasonable care. Fort Lox has no responsibility for a Box or its contents while the Box is in your possession or in the possession of anyone you authorize, or after it has been left at a drop-off location you designated under Schedule A.
            </p>
            <p className="font-semibold text-slate-800">
              DECLARED VALUE AND LIABILITY CAP. Fort Lox&apos;s total liability for loss of or damage to the Stored Property in any Box, however caused, is limited to the value you declare for that Box in the app before returning it to Fort Lox (the &quot;Declared Value&quot;). If you declare no value, the Declared Value of each Box is [$500]. You may declare a higher value for a Box, up to the maximum Fort Lox offers, by written request in the app before returning the Box or within twenty-four hours after Fort Lox receives it, and Fort Lox may charge the increased-value surcharge in Schedule B. This limitation is agreed under Section 677.204, Florida Statutes, and does not apply to conversion of your Stored Property by Fort Lox to its own use.
            </p>
            <p className="font-semibold text-slate-800">
              NO CONSEQUENTIAL DAMAGES. IN NO EVENT WILL FORT LOX BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE DAMAGES, OR FOR SENTIMENTAL VALUE, LOSS OF USE, LOST PROFITS OR EMOTIONAL DISTRESS, ARISING FROM LOSS OF OR DAMAGE TO STORED PROPERTY OR FROM THE SERVICE. FORT LOX HAS NO LIABILITY FOR PROHIBITED ITEMS OR FOR ITEMS OF EXTRAORDINARY VALUE THAT YOU DID NOT DECLARE.
            </p>
            <p>
              <strong className="text-slate-800">Claims.</strong> Inspect each Box when you collect it and report any loss or damage in the app or by email to fortloxstorage@gmail.com within [15] days after you collect it, with photographs and a description of the loss. A Box released with its Fort Lox lock intact is presumed released with its contents undisturbed. Any action against Fort Lox relating to the Stored Property or this Agreement must be commenced within one year after the date the claim arose.
            </p>
          </section>

          <section id="insurance" className={sectionClass}>
            <h2>10. Insurance</h2>
            <p>
              Fort Lox does not insure your Stored Property. You must keep your Stored Property insured for its full value while it is in Fort Lox&apos;s possession, whether under a homeowner&apos;s or renter&apos;s policy or a separate policy, and any insurance you carry is primary to Fort Lox&apos;s liability under Section 9. You will cause your insurer to waive any right of subrogation against Fort Lox, and any policy that does not contain such a waiver will not satisfy this requirement. [Option A: Fort Lox may make available a tenant storage insurance program through a licensed insurance agency. Enrollment is optional, the premium is billed with your monthly fee, and any claim is between you and the insurer.] [Option B: As a condition of the Service you must either enroll in the tenant storage insurance program offered in the app or provide proof of your own insurance covering the Stored Property before your first Box is returned to Fort Lox.]
            </p>
          </section>

          <section id="nonpayment" className={sectionClass}>
            <h2>11. Non-Payment: Notice, Default and Return of Your Boxes</h2>
            <p>
              If a monthly fee or other charge is not paid when due, Fort Lox will send you a payment reminder by email and text within five days after the due date. If the amount remains unpaid ten days after the due date you are in default, Fort Lox may charge the late fee, and Fort Lox may suspend retrievals, deliveries and pickups and decline to release any Box until your account is paid in full.
            </p>
            <p>
              If the amount remains unpaid fifteen days after the due date, Fort Lox may terminate this Agreement by written notice and end the storage of your Boxes as follows. For each Box in Fort Lox&apos;s possession, Fort Lox may return the Box, locked and unopened, to the address on file in your account by courier or common carrier, and the Box is deemed returned to you when it is delivered to that address or left there in accordance with Schedule A. For each Box in your possession, Fort Lox may demand its return within ten days, and if it is not returned Fort Lox will treat the Box as lost. In either case Fort Lox will apply your Deposit to the cost of returning the Box, to the administrative fee in Schedule B, to the replacement cost of any Box not returned, and then to any unpaid fees. You remain liable for any balance, and Fort Lox will refund any unapplied portion of the Deposit. The parties agree that the administrative fee is a reasonable estimate of Fort Lox&apos;s cost of processing a default, which would be difficult to determine, and is not a penalty.
            </p>
            <p>
              You may cure a default and reinstate the Service at any time before a Box has been shipped back to you, but in no event later than thirty days after the termination notice, by paying everything you owe, including late fees. Once Fort Lox has begun proceedings under Section 12, your right to cure is governed by that Section.
            </p>
          </section>

          <section id="lien" className={sectionClass}>
            <h2>12. Warehouse Lien When a Box Cannot Be Returned</h2>
            <p>
              If Fort Lox is unable to return a Box to you under Section 11 because the address on file is invalid, the delivery is refused or undeliverable, or you cannot be reached at the contact information on your account, Fort Lox will hold the Box and its Stored Property subject to its lien for all storage, handling and other charges due under this Agreement and the expenses of preserving the Stored Property and enforcing the lien, as provided in Section 677.209, Florida Statutes.
            </p>
            <p>
              Fort Lox may then enforce its lien by selling or disposing of the Stored Property in the manner provided in Section 677.210, Florida Statutes. Fort Lox will first send you, by certified mail or personal delivery to the address on your account and by email, a notice stating the itemized amount due, describing the Stored Property, demanding payment, and giving you a date not less than fourteen days after the notice is sent by which to pay. If you do not pay by that date, Fort Lox may sell the Stored Property at public sale at or near the Facility after advertising the sale once a week for two consecutive weeks in a newspaper of general circulation where the sale is to be held, with the sale held not less than fifteen days after the first publication. Fort Lox may dispose of Stored Property that has no apparent commercial value. Fort Lox will apply the proceeds to the amount you owe and the costs of the sale and will hold any surplus for you. You remain liable for any deficiency. You may redeem your Stored Property at any time before the sale by paying everything you owe, including the costs of preparing for the sale.
            </p>
          </section>

          <section id="special" className={sectionClass}>
            <h2>13. Special Situations</h2>
            <p>
              <strong className="text-slate-800">Hazardous, illegal or dangerous contents.</strong> If Fort Lox reasonably believes a Box contains Prohibited Items, it may act under Section 8, may immediately terminate this Agreement, may report the matter to law enforcement or environmental authorities, and may charge you all resulting costs.
            </p>
            <p>
              <strong className="text-slate-800">Legal process.</strong> Fort Lox will comply with any subpoena, court order, search warrant or other lawful demand of a court, law enforcement agency or governmental authority concerning your account, your Inventory Records or your Stored Property, and may permit the authority to open or remove a Box. Fort Lox will notify you of the demand unless the law or the authority prohibits notice. Fort Lox is not liable to you for complying with lawful process, and your monthly fees continue while a Box remains in Fort Lox&apos;s possession.
            </p>
            <p>
              <strong className="text-slate-800">Death or incapacity.</strong> You may designate in the app an authorized contact who may act for you under this Agreement if you die or become incapacitated (an &quot;Authorized Contact&quot;). If Fort Lox receives credible notice of your death or legal incapacity, it will continue to hold your Boxes for up to [90] days and will release them to (a) the personal representative of your estate upon presentation of letters of administration issued by a Florida court, (b) a court-appointed guardian or agent acting under a valid durable power of attorney, upon presentation of letters of guardianship or the power of attorney, (c) your Authorized Contact, or (d) where no personal representative or guardian has been appointed, a surviving spouse or adult child who presents a certified death certificate and signs an affidavit and indemnity in a form acceptable to Fort Lox, in each case after payment of all charges then due. Fort Lox may charge the estate the monthly fee during the holding period and, after the holding period, may proceed under Section 11 or 12.
            </p>
            <p>
              <strong className="text-slate-800">Relocation of the Facility.</strong> Fort Lox may move your Boxes to another Florida facility it operates within [25] miles of the Facility on at least 30 days&apos; written notice. If Fort Lox relocates farther than that, or closes the Facility without an alternative within that distance, you may terminate this Agreement without charge, Fort Lox will return your Boxes to you at no cost, and Fort Lox will refund your Deposit and any prepaid fees for the period after the return.
            </p>
            <p>
              <strong className="text-slate-800">Casualty.</strong> If the Facility is damaged so that Fort Lox cannot safely store Boxes, Fort Lox may relocate the Boxes as provided above or return them to you at no charge, and will refund any prepaid fees for the period after the return.
            </p>
            <p>
              <strong className="text-slate-800">Ending the Service.</strong> Fort Lox may terminate this Agreement for its convenience on at least 30 days&apos; written notice, in which case it will return your Boxes at no charge and refund your Deposit and any prepaid fees for the period after the return.
            </p>
          </section>

          <section id="ending" className={sectionClass}>
            <h2>14. Ending Storage and Returning Boxes</h2>
            <p>
              To end storage of a Box, request the Box, empty it, and return it to the storefront or, where offered, schedule a courier pickup of the empty Box. A Box is received when Fort Lox scans its QR code as returned. The monthly fee for that Box continues until it is received back empty and in good condition, and the last month is not prorated. This Agreement ends when every Box has been received back, all charges have been paid and your Deposit has been settled.
            </p>
          </section>

          <section id="representations" className={sectionClass}>
            <h2>15. Your Representations</h2>
            <p>
              You represent that you are at least 18 years old, that you own the Stored Property or have the owner&apos;s authority to store it, that no other person has a lien on or claim to it, that it is lawful and contains no Prohibited Items, and that the information in your account, including your mailing address, is accurate and will be kept current.
            </p>
          </section>

          <section id="indemnification" className={sectionClass}>
            <h2>16. Indemnification</h2>
            <p>
              You will defend, indemnify and hold harmless Fort Lox and its members, managers, employees, agents and couriers from all claims, losses, liabilities, damages, fines, cleanup costs and expenses, including reasonable attorneys&apos; fees, arising out of your breach of this Agreement, Prohibited Items, improper packing, the condition of your Stored Property, any third party&apos;s claim to your Stored Property, or injury or property damage at your address caused by conditions you control.
            </p>
          </section>

          <section id="termination" className={sectionClass}>
            <h2>17. Termination by Fort Lox for Breach</h2>
            <p>
              Fort Lox may terminate this Agreement immediately on written notice if you store Prohibited Items, breach Section 15 or use the Service unlawfully, and on ten days&apos; written notice for any other breach that you do not cure within that period. On termination for breach Fort Lox may return your Boxes under Section 11 or, if a Box cannot be returned, proceed under Section 12.
            </p>
          </section>

          <section id="notices" className={sectionClass}>
            <h2>18. Notices, Electronic Records and Communications</h2>
            <p>
              Fort Lox may give you any notice under this Agreement by email to the address on your account, by text message to the mobile number on your account, or by notice in the app, and the notice is effective when sent. Notices under Section 12 will also be sent as that Section requires. You may give notice to Fort Lox by email to fortloxstorage@gmail.com or by mail to FortLox LLC, [15553 SW 16th Street, Davie, FL 33326 — confirm notice address]. You consent to receive transactional emails, text messages and calls about your account, orders, retrievals, payments and legal notices, which are not marketing. You agree that this Agreement and all related records may be delivered and signed electronically under the federal E-SIGN Act and Section 668.50, Florida Statutes, and that your electronic acceptance has the same effect as a handwritten signature.
            </p>
          </section>

          <section id="disputes" className={sectionClass}>
            <h2>19. Dispute Resolution</h2>
            <p>
              Any dispute arising out of or relating to this Agreement or the Service will be resolved by binding individual arbitration under the American Arbitration Association Consumer Arbitration Rules, administered in Broward County, Florida. Before filing a demand for arbitration, each party will attempt to resolve the dispute informally for at least 30 days. Either party may bring a claim in small claims court in Broward County instead of arbitrating. YOU AND FORT LOX EACH WAIVE THE RIGHT TO A JURY TRIAL AND THE RIGHT TO PARTICIPATE IN A CLASS ACTION, CLASS ARBITRATION, OR REPRESENTATIVE PROCEEDING. You may opt out of this arbitration clause by sending written notice to Fort Lox within 30 days after you first accept this Agreement. Nothing in this Section prevents Fort Lox from acting under Sections 11, 12 or 13.
            </p>
          </section>

          <section id="general" className={sectionClass}>
            <h2>20. General Terms</h2>
            <p>
              This Agreement, its Schedules, the Terms of Service and the Privacy Policy are the entire agreement between you and Fort Lox about the Service. Fort Lox may update Schedule B and the Terms of Service as they provide, and may amend this Agreement on at least 30 days&apos; written notice, with your continued use of the Service after the effective date constituting acceptance; if you do not accept the amendment you may terminate this Agreement before the effective date by returning your Boxes under Section 14, in which case the prior terms apply through the date of return. This Agreement is governed by Florida law. If any provision is unenforceable, the rest remains in effect. Fort Lox&apos;s failure to enforce a provision is not a waiver. You may not assign this Agreement. Fort Lox may assign it to an affiliate or a successor to its business and may perform the Service through contractors and couriers. In any action to enforce this Agreement the prevailing party may recover its reasonable attorneys&apos; fees and costs. Neither party is liable for delay caused by events beyond its reasonable control, except that your payment obligations are not excused. Sections 4, 5, 7, 9, 10, 11, 12, 13, 14, 16, 19 and 20 survive termination.
            </p>
          </section>

          <section id="acceptance" className={sectionClass}>
            <h2>Electronic Acceptance</h2>
            <p>
              By checking the box and clicking &quot;I Agree&quot; in the Fort Lox app or website, Customer confirms that Customer has read and agrees to this Agreement and its Schedules, the Terms of Service and the Privacy Policy, and authorizes the automatic monthly billing described in Section 5.
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Customer name — [from account]</li>
              <li>Mailing address for return of Boxes and notices — [from account]</li>
              <li>Authorized Contact (optional) — [name, relationship, phone, email]</li>
              <li>Subscription package, Box sizes and quantity — [from order]</li>
              <li>Declared Value per Box — [$500 default unless increased]</li>
              <li>Initial charges (first month, Deposit, Lock Kit, delivery, less promo) — [from checkout]</li>
              <li>Monthly fee (recurring) — [from checkout]</li>
              <li>Accepted on — [date and time stamp]</li>
              <li>Electronic signature — [typed name or e-signature]</li>
            </ul>
          </section>

          <section id="schedule-a" className="scroll-mt-6 border-t border-slate-200 pt-6 space-y-3">
            <h2>Schedule A — Storefront, Retrieval and Courier Policy</h2>
            <p>This Policy is part of the Fort Lox Storage Service Agreement. Capitalized terms have the meanings given in the Agreement.</p>
            <h3>A-1. Storefront Pickup and Return</h3>
            <p>Empty Boxes ordered in the app are ready for pickup at the storefront during business hours on the date shown in your order confirmation. You or an adult you have authorized in the app must present government-issued identification and sign electronically for each Box collected. Bring packed and locked Boxes to the storefront during business hours. Fort Lox will scan each Box&apos;s QR code, weigh it, photograph it, note its condition and record it as received. Fort Lox may decline a Box that is overweight, unlocked, damaged, leaking, emitting odors or appears to contain Prohibited Items.</p>
            <h3>A-2. Retrieval to the Holding Area</h3>
            <p>Request a Box in the app. When it is ready, the app will notify you, and the Box will be held in the storefront holding area for collection during business hours. Collect it by presenting identification and scanning its QR code. You may open the Box in the customer area and return it to Fort Lox the same visit, or take it home. A Box not collected within [three] business days after it is ready may be returned to storage, and you may request it again.</p>
            <h3>A-3. Optional Courier Delivery and Pickup</h3>
            <p>Where Fort Lox offers courier service, you may schedule delivery of empty Boxes, pickup of packed Boxes, and delivery of retrieved Boxes to an address within the delivery area shown in the app, for the flat fee in Schedule B, in the time slots Fort Lox makes available and subject to courier availability. Fort Lox may limit the number of courier appointments per day. Times are estimates. You may reschedule or cancel a slot without charge up to [24] hours before it begins. A later cancellation, or a reschedule after the courier is en route, is a missed appointment and is charged the missed-appointment fee.</p>
            <h3>A-4. Presence, Signature and Signature Waiver</h3>
            <p>For every courier delivery and pickup, you or an authorized adult must be present, present identification and sign electronically. If no authorized adult is present, the appointment is missed and the missed-appointment fee applies. When scheduling a delivery you may instead waive signature and designate a specific location at your address where Boxes may be left. If you do so, the courier will leave the Boxes at that location, photograph them where left and mark the delivery complete in the app. From that moment the Boxes and their contents are in your possession and at your risk. Fort Lox is not responsible for loss, theft or damage after a Box is left at your designated location, and you will pay the replacement cost of any Box that is lost or stolen after being left. Fort Lox will not leave Boxes without a signature unless you have waived signature for that specific appointment.</p>
            <h3>A-5. Courier Pickup Checklist</h3>
            <p>Before a courier pickup you must confirm in the app that each Box contains no Prohibited Items, is within the weight limit and is secured with a Fort Lox lock. The courier will photograph each Box, scan its QR code, note its condition and weight, and record any concern in the app. The courier may decline a Box for the reasons in Section A-1, and a declined pickup is charged the missed-appointment fee. Fort Lox&apos;s record of a pickup or storefront receipt is evidence of the condition of the Box at that time.</p>
            <h3>A-6. Access at Your Address</h3>
            <p>You must ensure that your address is accessible during a courier slot, including gate codes, building access and parking. Boxes are delivered to and collected from the front door or ground-floor entry unless the courier agrees otherwise. Deliveries above the ground floor without a working elevator may be declined or charged an additional handling fee.</p>
            <h3>A-7. Couriers</h3>
            <p>Fort Lox performs courier service through its own personnel or independent courier companies acting on its instructions. Couriers are not authorized to change this Policy or the Agreement, to accept cash or to open a Box.</p>
          </section>

          <section id="schedule-b" className="scroll-mt-6 border-t border-slate-200 pt-6 space-y-3">
            <h2>Schedule B — Subscription Packages, Weight Limits, Prohibited Items and Fees</h2>
            <h3>B-1. Subscription Packages</h3>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th>Package</th>
                    <th>Box size and interior dimensions</th>
                    <th>Maximum packed weight</th>
                    <th>Monthly fee per Box</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>[Standard]</td>
                    <td>[__ x __ x __ in]</td>
                    <td>[__ lbs]</td>
                    <td>$20.00</td>
                  </tr>
                  <tr>
                    <td>[Large]</td>
                    <td>[__ x __ x __ in]</td>
                    <td>[__ lbs]</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Multi-Box discount</td>
                    <td colSpan={2}>[__ or more Boxes]</td>
                    <td>[__% off each Box]</td>
                  </tr>
                  <tr>
                    <td>Annual package (optional)</td>
                    <td colSpan={2}>[any size]</td>
                    <td>[$__ per Box, prepaid]</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <h3>B-2. Prohibited Items</h3>
            <p>
              You may not place any of the following in a Box: flammable, combustible, explosive, corrosive, toxic or radioactive materials, including gasoline, propane, paint, solvents, aerosols, fireworks, ammunition and loose lithium batteries; firearms and weapons; illegal drugs, controlled substances and drug paraphernalia; food, plants, perishables and anything that can spoil, leak or attract pests; live animals or any living thing; human or animal remains; wet or damp items and liquids that are not sealed and secondarily contained; cash, coins, bullion, jewelry, precious stones, securities, negotiable instruments, deeds, wills and other original legal documents; passports and identification documents; medications and medical devices you may need; items with a value over the Declared Value of the Box; stolen property or property subject to another person&apos;s lien or claim; hazardous waste; and anything else that is unlawful to possess or transport or that could damage other property, the Facility or any person.
            </p>
            <h3>B-3. Fees</h3>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th>Charge</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Deposit, per Box (replacement cost of Box plus return cost plus administrative fee)</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Lock Kit (one-time, required)</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Courier delivery or pickup, per appointment, within delivery area</td>
                    <td>[$__ flat]</td>
                  </tr>
                  <tr>
                    <td>Missed-appointment fee (courier)</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Handling fee for more than four retrievals of one Box in a calendar month</td>
                    <td>[$__ per retrieval]</td>
                  </tr>
                  <tr>
                    <td>Increased Declared Value surcharge (per $500 above default, per month)</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Late fee (payments more than five days late)</td>
                    <td>[$__ or __%]</td>
                  </tr>
                  <tr>
                    <td>Returned payment fee</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Administrative fee on default (Section 11)</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Return of Box on default, per Box (courier or carrier cost)</td>
                    <td>[actual cost, estimated $__]</td>
                  </tr>
                  <tr>
                    <td>Box replacement (lost, stolen or damaged beyond repair), by size</td>
                    <td>[$__ / $__]</td>
                  </tr>
                  <tr>
                    <td>Box cleaning or minor repair</td>
                    <td>[$__]</td>
                  </tr>
                  <tr>
                    <td>Disposal or removal of Prohibited Items</td>
                    <td>[actual cost plus $__]</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>Fees are exclusive of applicable taxes. Fort Lox may update this Schedule on 30 days&apos; notice as provided in the Agreement.</p>
          </section>

          <section id="schedule-c" className="scroll-mt-6 border-t border-slate-200 pt-6 space-y-3">
            <h2>Schedule C — Pilot Program Acknowledgment (Friends and Family)</h2>
            <p>This Schedule applies only if you accept the Agreement using a pilot program code. Fort Lox is testing its operations before opening to the public, and you have agreed to help.</p>
            <p>
              You acknowledge that the Service is in a pilot phase and that Fort Lox&apos;s storefront, app, courier arrangements and procedures are still being tested and may change without notice. You agree not to place in any Box anything with a value exceeding the Declared Value of that Box, and you agree that the Declared Value of each Box under Section 9 of the Agreement is [$100] unless Fort Lox agrees otherwise in writing. You agree that your pilot program discount code is personal to you and may be withdrawn at any time, and that when the pilot ends Fort Lox may convert your account to a standard package on 30 days&apos; notice or return your Boxes at no charge. You agree to give Fort Lox honest feedback about your experience and consent to Fort Lox&apos;s use of that feedback, without your name, to improve the Service. All other terms of the Agreement apply.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
