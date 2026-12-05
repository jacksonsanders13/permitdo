import { LegalPage, supportEmail } from "@/components/legal-page";

export const metadata = { title: "Privacy Policy" };

/*
 * DRAFT PRIVACY POLICY (2026-11-29). Describes what the code actually collects and which processors
 * it actually uses. Have it reviewed before launch, and update the processor list if it changes.
 */
export default function PrivacyPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Privacy Policy" updated="December 5, 2026">
      <p>This policy explains what PermitDo collects, why, and who helps us run the service. It applies to the PermitDo web app and website.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Account details: your email address and password (stored only as a secure hash by our authentication provider), or your Google or Apple sign-in identity. If you sign in with Apple and choose to hide your email, we only get Apple&apos;s relay address.</li>
        <li>Company details: company name, the license holder&apos;s name, office phone and address, contractor license number, what you build and where you work.</li>
        <li>Permit conversations: the job addresses and descriptions you type or say, your answers, and the plans and checks produced. When you use voice, your browser turns speech into text on your device or with its own speech service; PermitDo receives only the text.</li><li>Property records for the addresses you give (owner name, lot lines, zoning), taken from public Wake County and City of Raleigh sources.</li>
        <li>A record of actions on your account (who did what, and when).</li>
        <li>Billing details are handled by Stripe. We receive your subscription status, not your card number.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To provide the service: look up properties, check jobs against the rules, make permit packages, and send team invites.</li>
        <li>To verify your contractor license against the North Carolina Licensing Board for General Contractors&apos; public records.</li>
        <li>To keep the service secure and to fix problems.</li>
      </ul>
      <p>We don&apos;t sell your information or use it for advertising.</p>

      <h2>Who processes it for us</h2>
      <ul>
        <li>Supabase: database, file storage and sign-in.</li>
        <li>Vercel: hosting.</li>
        <li>Anthropic: when AI reading is on, the words of your message (for example, an address or where something goes) are sent to Anthropic&apos;s Claude API to turn them into structured fields.</li>
        <li>Resend: sending email (invites and account emails).</li>
        <li>Stripe: payments.</li>
      </ul>

      <h2>Keeping it separate and safe</h2>
      <p>Each company&apos;s data is separated at the database level, so one company can&apos;t read another&apos;s. Files are private and opened through short-lived links. Connections are encrypted.</p>

      <h2>How long we keep it</h2>
      <p>We keep your data while your account is open. Approved packages and the action record are kept as records of what was submitted. If you close your account and ask us to delete your data, we delete your company&apos;s jobs, files and results, except where the law requires us to keep something.</p>

      <h2>Your choices</h2>
      <p>You can see and correct your information in the app, and ask us for a copy or for deletion.</p>

      <h2>Contact</h2>
      <p>{email ? <>Privacy questions or requests: <a href={`mailto:${email}`} className="text-brand-deep underline">{email}</a>.</> : "Privacy questions or requests: contact us through the email on our website."}</p>
    </LegalPage>
  );
}
