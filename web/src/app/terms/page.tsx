import { LegalPage, supportEmail } from "@/components/legal-page";

export const metadata = { title: "Terms of Service", alternates: { canonical: "/terms" } };

/*
 * DRAFT TERMS (2026-12-23). Written from the product's actual limits so they say what PermitDo does
 * and doesn't do. Rewritten when PermitDo began filing permits for contractors. Must be reviewed by a North Carolina attorney before real customers sign up:
 * especially filing as a contractor's agent, limitation of liability, the site plan and design disclaimers, and governing law.
 */
export default function TermsPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Terms of Service" updated="December 23, 2026">
      <p>These terms cover your use of PermitDo, a service that prepares and files residential permit applications for contractors in Wake County, North Carolina. By creating an account you agree to them on behalf of yourself and the company you set up.</p>

      <h2>Who can use it</h2>
      <p>PermitDo is for businesses. You must be at least 18 and able to agree to these terms for your company.</p>

      <h2>What PermitDo does</h2>
      <ul>
        <li>You send us a job. We prepare the permit application, check it, and submit it to the town or county permit office for you, as your agent.</li>
        <li>We answer the permit office&apos;s questions about the application, make the corrections it asks for, and can schedule inspections with you.</li>
        <li>For fences and sheds, our software looks up the property at the address you give in public Wake County, City of Raleigh and FEMA records: lot lines, owner, zoning, overlay districts, nearby streets and buildings.</li>
        <li>It places the fence or shed you describe on the lot and checks it against the city&apos;s published rules, using fixed code, and shows you which rules it meets and any it breaks, with the section of the ordinance each comes from.</li>
        <li>It produces a site plan drawn on those records, a summary of the checks, and, where we have it, the town&apos;s application form filled in.</li>
        <li>Where AI is used, it only reads your words (for example, an address or where something goes). It never decides whether something meets a rule.</li>
      </ul>

      <h2>What PermitDo does not do</h2>
      <ul>
        <li>PermitDo is not a contractor, surveyor, engineer or architect, and does not perform, offer or advertise that work. Its site plans are drawn on public GIS records, not a survey, and are not engineered or sealed drawings.</li>
        <li>PermitDo does not file anything until the license holder has signed our permission to file. You can take that permission back in Settings at any time, which stops new filings.</li>
        <li>PermitDo does not take the place of your license. You remain the contractor on every permit, and you&apos;re responsible for the work and for having the license and insurance it needs.</li>
        <li>PermitDo checks the rules it lists. It does not check everything a department may review, such as easements, septic areas, private covenants or HOA rules, and it says when something needs to be confirmed.</li>
        <li>PermitDo does not guarantee that a department will accept an application or issue a permit.</li>
      </ul>

      <h2>Your responsibilities</h2>
      <ul>
        <li>You are responsible for the job details you give us being true, for telling us about surveys, easements, septic areas or HOA rules you know of, and for the work you build.</li>
        <li>You give accurate information about the job, keep your license and company details current, and keep your password private. You are responsible for activity under your account.</li>
        <li>You won&apos;t misuse the service: no attempts to reach other companies&apos; data, overload the service, or reverse engineer it.</li>
      </ul>

      <h2>Your data</h2>
      <p>Your company owns the permits and answers it puts into PermitDo. We use them only to provide the service, as described in the Privacy Policy. Each company&apos;s data is kept separate from every other company&apos;s. Property records come from public sources and belong to them.</p>

      <h2>Plans and payment</h2>
      <p>Each permit costs the per-permit price shown on our Pricing page, due once we&apos;ve filed it. The town&apos;s or county&apos;s own permit fee is separate, and we tell you what it is before we file. Payments go through Stripe. We may change prices with at least 30 days&apos; notice; a job you&apos;ve already sent keeps its price. Companies still on the older Contractor Pro plan keep it for permits they make themselves until they cancel; it doesn&apos;t cover permits we file.</p>

      <h2>Refunds</h2>
      <p>If the permit office asks for changes, we make them at no extra charge. If a permit is refused because of a mistake on our side and we can&apos;t fix it, tell us within 14 days and we&apos;ll refund what you paid us for it. We can&apos;t refund the town&apos;s fee. If you&apos;re charged twice for the same permit, the extra charge is refunded automatically.</p>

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
