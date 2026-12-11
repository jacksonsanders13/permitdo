import { LegalPage, supportEmail } from "@/components/legal-page";

export const metadata = { title: "Terms of Service", alternates: { canonical: "/terms" } };

/*
 * DRAFT TERMS (2026-12-06). Written from the product's actual limits so they say what PermitDo does
 * and doesn't do. Must be reviewed by a North Carolina attorney before real customers sign up:
 * especially limitation of liability, the site plan and design disclaimers, and governing law.
 */
export default function TermsPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Terms of Service" updated="December 6, 2026">
      <p>These terms cover your use of PermitDo, a web tool that helps contractors prepare residential permit paperwork in North Carolina, starting with fences and sheds in Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County. By creating an account you agree to them on behalf of yourself and the company you set up.</p>

      <h2>Who can use it</h2>
      <p>PermitDo is for businesses. You must be at least 18 and able to agree to these terms for your company.</p>

      <h2>What PermitDo does</h2>
      <ul>
        <li>It looks up the property at the address you give in public Wake County, City of Raleigh and FEMA records: lot lines, owner, zoning, overlay districts, nearby streets and buildings.</li>
        <li>It places the fence or shed you describe on the lot and checks it against the city&apos;s published rules, using fixed code, and shows you which rules it meets and any it breaks, with the section of the ordinance each comes from.</li>
        <li>It produces a site plan drawn on those records, a summary of the checks, and the city&apos;s application form filled in from your answers, for you to review, sign and file.</li>
        <li>Where AI is used, it only reads your words (for example, an address or where something goes). It never decides whether something meets a rule.</li>
      </ul>

      <h2>What PermitDo does not do</h2>
      <ul>
        <li>PermitDo is not a contractor, surveyor, engineer or architect, and does not perform, offer or advertise that work. Its site plans are drawn on public GIS records, not a survey, and are not engineered or sealed drawings.</li>
        <li>PermitDo does not file permits for you or submit anything to a building department. You file, as the applicant.</li>
        <li>PermitDo checks the rules it lists. It does not check everything a department may review, such as easements, septic areas, private covenants or HOA rules, and it says when something needs to be confirmed.</li>
        <li>PermitDo does not guarantee that a department will accept an application or issue a permit.</li>
      </ul>

      <h2>Your responsibilities</h2>
      <ul>
        <li>You are responsible for every application and drawing you submit, for checking them against the property survey and the site, and for the work you build.</li>
        <li>You give accurate information about the job, keep your license and company details current, and keep your password private. You are responsible for activity under your account.</li>
        <li>You won&apos;t misuse the service: no attempts to reach other companies&apos; data, overload the service, or reverse engineer it.</li>
      </ul>

      <h2>Your data</h2>
      <p>Your company owns the permits and answers it puts into PermitDo. We use them only to provide the service, as described in the Privacy Policy. Each company&apos;s data is kept separate from every other company&apos;s. Property records come from public sources and belong to them.</p>

      <h2>Plans and payment</h2>
      <p>Describing jobs, checking them and seeing a preview is free. You pay for a permit when you download it: either a one-time charge per permit, or the Contractor Pro subscription, which includes a set number of permits each calendar month (Eastern time) and charges the per-permit price for any beyond that. A permit, once paid for, can be downloaded again at no charge. Payments go through Stripe. Contractor Pro is billed monthly in advance and renews until canceled; you can cancel anytime, and it stays active until the end of the period you paid for. Unused permits don&apos;t roll over. You keep access to your permits whatever your plan. We may change prices with at least 30 days&apos; notice.</p>

      <h2>Refunds</h2>
      <p>If a permit package you paid for is wrong or can&apos;t be used because of a mistake on our side, tell us within 14 days of buying it and we&apos;ll fix it or refund it. If you&apos;re charged twice for the same permit, the extra charge is refunded automatically. Contractor Pro months already started aren&apos;t refunded; canceling stops the next renewal.</p>

      <h2>Availability and changes</h2>
      <p>We work to keep PermitDo available and accurate, but it is provided &ldquo;as is&rdquo; without warranties of any kind, to the extent the law allows. Ordinances and public records change, and records can be out of date; we update the rules as we learn of changes, and each package says when its rules were checked.</p>

      <h2>Limitation of liability</h2>
      <p>To the extent the law allows, PermitDo is not liable for indirect, incidental or consequential damages, or for permit delays, rejections, fees or rework, and our total liability for any claim is limited to the amount you paid us in the 12 months before the claim.</p>

      <h2>Ending your account</h2>
      <p>You can stop using PermitDo at any time and ask us to delete your company&apos;s data. We may suspend accounts that break these terms or don&apos;t pay.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of the State of North Carolina.</p>

      <h2>Contact</h2>
      <p>{email ? <>Questions about these terms: <a href={`mailto:${email}`} className="text-ink underline">{email}</a>.</> : "Questions about these terms: contact us through the email on our website."}</p>
    </LegalPage>
  );
}
