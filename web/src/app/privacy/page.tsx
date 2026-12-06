import { LegalPage, supportEmail } from "@/components/legal-page";

export const metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

/*
 * PRIVACY POLICY (2026-12-06). Describes what the code actually collects and which processors it
 * actually uses. Update it whenever either changes, and have it reviewed by an attorney.
 */
export default function PrivacyPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Privacy Policy" updated="December 6, 2026">
      <p>This policy explains what PermitDo collects, why, and who helps us run the service. It applies to the PermitDo website and web app.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Account details: your email address and password. The password is stored only as a secure hash by our sign-in provider.</li>
        <li>Company details: company name, the license holder&apos;s name, office phone and address, contractor license number, what you build and where you work.</li>
        <li>Permit conversations: the job addresses and descriptions you type or say, your answers, and the plans and checks produced. When you use voice, your browser turns speech into text on your device or with its own speech service; PermitDo receives only the text.</li>
        <li>Property records for the addresses you give (owner name, lot lines, zoning), taken from public Wake County and City of Raleigh sources.</li>
        <li>Usage counts, such as how many AI reads and permits your company used, to apply plan limits.</li>
        <li>Security records: your IP address and the email address used, kept for up to a day with each sign-in, sign-up and password-reset attempt, to stop automated abuse. Our host also keeps short-lived server logs.</li>
        <li>Billing is handled by Stripe. We receive your plan, payment status and which permits were paid for, never your card number.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To provide the service: look up properties, check jobs against the rules, and make permit packages.</li>
        <li>To send account emails, such as password reset links.</li>
        <li>To keep the service secure, prevent abuse and fix problems.</li>
      </ul>
      <p>We don&apos;t sell or share your information for advertising, and we don&apos;t use it to train AI models.</p>

      <h2>Who processes it for us</h2>
      <ul>
        <li>Supabase: database, file storage and sign-in.</li>
        <li>Vercel: hosting.</li>
        <li>Anthropic: the words of your chat messages (for example, an address or where something goes) are sent to Anthropic&apos;s Claude API to turn them into structured fields. Anthropic doesn&apos;t use API data to train its models.</li>
        <li>Resend: sending account emails.</li>
        <li>Stripe: payments.</li>
      </ul>

      <h2>Cookies and browser storage</h2>
      <p>PermitDo uses only what it needs to work: a sign-in cookie that keeps you signed in, and two short-lived cookies that carry the job you typed on the home page and your setup answers into your new account (they expire within a day). Your &ldquo;read replies aloud&rdquo; setting is saved in your browser. There are no advertising or analytics cookies and no tracking pixels, and the site&apos;s font is served from our own site. Stripe&apos;s checkout pages set their own cookies, covered by Stripe&apos;s privacy policy.</p>

      <h2>Do Not Track</h2>
      <p>PermitDo doesn&apos;t track you across other websites, so a browser&apos;s Do Not Track signal doesn&apos;t change anything here.</p>

      <h2>Keeping it separate and safe</h2>
      <p>Each company&apos;s data is separated at the database level, so one company can&apos;t read another&apos;s. Files are private. Connections are encrypted.</p>

      <h2>How long we keep it</h2>
      <p>We keep your data while your account is open. You can delete your account at any time under Settings: that removes your company, its permits, chats and files, and your login, and cancels any subscription. Stripe keeps its own payment records as the law requires, and backups roll off within a few weeks.</p>

      <h2>Your choices</h2>
      <p>You can see and correct your information in the app, delete your account in Settings, or ask us for a copy of your information.</p>

      <h2>Children</h2>
      <p>PermitDo is a business tool for contractors and isn&apos;t meant for anyone under 18. We don&apos;t knowingly collect information from children.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we&apos;ll update the date at the top, and tell account holders by email about any significant change.</p>

      <h2>Contact</h2>
      <p>{email ? <>Privacy questions or requests: <a href={`mailto:${email}`} className="text-brand-deep underline">{email}</a>.</> : "Privacy questions or requests: reply to any email from PermitDo."}</p>
    </LegalPage>
  );
}
