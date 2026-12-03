import { LegalPage, supportEmail } from "@/components/legal-page";

export const metadata = { title: "Terms of Service" };

/*
 * DRAFT TERMS (2026-11-29). Written from the product's actual limits so they say what PermitDo does
 * and doesn't do. Must be reviewed by a Florida attorney before real customers sign up (spec R6):
 * especially limitation of liability, the engineering and contracting disclaimers, and governing law.
 */
export default function TermsPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Terms of Service" updated="November 29, 2026">
      <p>These terms cover your use of PermitDo, a web tool that helps licensed contractors prepare residential window and door replacement permit packages in Miami-Dade and Broward counties, Florida. By creating an account you agree to them on behalf of yourself and the company you set up or join.</p>

      <h2>What PermitDo does</h2>
      <ul>
        <li>It checks the windows and doors you enter against the product approval (Miami-Dade NOA or Florida Product Approval) rows you enter, using fixed rules, and shows you the results.</li>
        <li>It can read documents you upload and propose values for you to confirm. Nothing it reads counts until you confirm it.</li>
        <li>It builds a permit package PDF and checklist from what you confirmed, and can draft replies to building department comments for you to edit and approve.</li>
      </ul>

      <h2>What PermitDo does not do</h2>
      <ul>
        <li>PermitDo is not a contractor and does not perform, offer or advertise contracting work.</li>
        <li>PermitDo does not provide engineering. Anything outside a product approval&apos;s own tables, such as uncovered mullions or anchorage design, is flagged for a licensed engineer.</li>
        <li>PermitDo does not file permits for you or submit anything to a building department. You file, as the applicant.</li>
        <li>PermitDo does not calculate required design pressures. You enter them from your wind load calculation.</li>
        <li>PermitDo does not guarantee that a building department will accept a package or approve a permit.</li>
      </ul>

      <h2>Your responsibilities</h2>
      <ul>
        <li>You, the licensed contractor, are the applicant and are responsible for every permit application, package and reply you submit, and for checking the information in them.</li>
        <li>Only the license holder on the account may approve a package or a reply. You keep your license and insurance information current.</li>
        <li>You have the right to upload the documents you upload, and you keep your password private. You are responsible for activity under your account and your company&apos;s members.</li>
        <li>You won&apos;t misuse the service: no attempts to reach other companies&apos; data, overload the service, or reverse engineer it.</li>
      </ul>

      <h2>Your data</h2>
      <p>Your company owns the jobs, documents and results it puts into PermitDo. We use them only to provide the service, as described in the Privacy Policy. Each company&apos;s data is kept separate from every other company&apos;s.</p>

      <h2>Plans and payment</h2>
      <p>Creating jobs, running checks and filling in forms is free. You pay for a permit when you download it: either a one-time charge per permit, or the Contractor Pro subscription, which includes a set number of permits each calendar month (Florida time) and charges the per-permit price for any beyond that. A permit, once paid for, can be downloaded again at no charge. Payments go through Stripe. Contractor Pro is billed monthly in advance and renews until canceled; you can cancel anytime, and it stays active until the end of the period you paid for. Unused permits don&apos;t roll over. You keep access to your jobs and forms whatever your plan. We may change prices with at least 30 days&apos; notice.</p>

      <h2>Availability and changes</h2>
      <p>We work to keep PermitDo available and accurate, but it is provided &ldquo;as is&rdquo; without warranties of any kind, to the extent the law allows. Rules and building codes change; we update the rule set as we learn of changes, and each package records the rule set version it was checked with.</p>

      <h2>Limitation of liability</h2>
      <p>To the extent the law allows, PermitDo is not liable for indirect, incidental or consequential damages, or for permit delays, rejections or fees, and our total liability for any claim is limited to the amount you paid us in the 12 months before the claim.</p>

      <h2>Ending your account</h2>
      <p>You can stop using PermitDo at any time and ask us to delete your company&apos;s data. We may suspend accounts that break these terms or don&apos;t pay.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of the State of Florida.</p>

      <h2>Contact</h2>
      <p>{email ? <>Questions about these terms: <a href={`mailto:${email}`} className="text-brand-deep underline">{email}</a>.</> : "Questions about these terms: contact us through the email on our website."}</p>
    </LegalPage>
  );
}
