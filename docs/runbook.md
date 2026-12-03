# PermitDo runbook

How to set PermitDo up, launch it, and run it day to day. Every setting named here is listed in `web/.env.example`.

## 1. What's in the box

| Area | Where | Needs |
|---|---|---|
| Accounts, companies, roles | `/login`, `/signup`, `/onboarding`, `/team` | Supabase |
| Jobs, checks (rules engine) | `/jobs`, `src/domain/rules` | Supabase + `SUPABASE_SECRET_KEY` |
| Documents | job page → Documents | Supabase storage bucket `job-files` |
| AI reading of NOAs and wind calcs, AI reply drafts | job page | `ANTHROPIC_API_KEY` (optional) and a Pro or Business plan |
| Permit package PDF, approval, filing, permit issued | job page | license verified by PermitDo within 30 days |
| Corrections, response deadlines, email reminders | job page, `/api/cron/reminders` | `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET` |
| Text-message reminders (each member opts in on `/settings`) | `/api/cron/reminders` | `TWILIO_*` (optional) |
| FL approval status from floridabuilding.org | Run checks | nothing (public site; cached a day, a week once Approved) |
| Application field sheet and each department's checklist | package PDF | department profiles (migration 1400) |
| The department's own application, pre-filled (Miami-Dade, Broward) | approved package → "Open filled application" | blank forms in `web/forms` (see §5) |
| Plans and billing | `/billing`, `/pricing`, `/api/stripe/webhook` | Stripe keys and price ids (optional) |
| Terms and Privacy | `/terms`, `/privacy` | attorney review before launch |

Without the optional keys, each feature says plainly that it isn't set up, and the rest keeps working.

## 2. Local setup

```powershell
cd web
copy .env.example .env.local    # then fill in at least the "required" block
npm install
npm run dev                     # http://localhost:3000
npm run seed-demo               # optional: demo@permitdo.test / PermitDo-Demo-2026
```

## 3. Database

Migrations live in `supabase/migrations` and are applied in filename order. All are applied to the `permitdo` project **except**:

- `20261129001300_purge_company.sql`: run it in Supabase → SQL editor (paste the file, Run). Until then, a company that has an approved package can't be deleted, and the end-to-end audit skips its lifecycle steps.

After any database change, check Supabase → Advisors → Security. Expected notices that are by design:

- "RLS enabled, no policy" on `email_sends` and `outbox_events`: server-only tables.
- "Signed-in users can execute SECURITY DEFINER function" on the command functions (`approve_package`, `record_submission`, `accept_invite`, …): each one checks the caller's company and role itself.

## 4. Launch checklist (owner)

**Supabase**

1. Run `20261129001300_purge_company.sql` (above).
2. Authentication → Providers → Email: turn on **Confirm email**, then set `REQUIRE_EMAIL_VERIFICATION=true`.
3. Authentication → SMTP: use Resend's SMTP (smtp.resend.com, user `resend`, password = your Resend API key), so sign-up and password emails come from your domain.
4. Authentication → URL configuration: set Site URL to your domain, and add `https://<your-domain>/auth/callback` to Redirect URLs.
5. Authentication → Policies: turn on **Leaked password protection**.
6. Google sign-in (optional): create an OAuth client in Google Cloud, paste its id and secret into Authentication → Providers → Google, and use the redirect URL Supabase shows.
7. Check the project's plan: point-in-time backups need a paid plan.

**Resend**

8. Add and verify your domain (DNS records). Create an API key. Set `RESEND_API_KEY` and `EMAIL_FROM` (like `PermitDo <notices@yourdomain.com>`).

**Stripe** (start with test mode, then repeat in live mode)

9. Create two prices: **Contractor Pro**, $99 monthly (recurring), and **Permit**, $39 one-time. Put their ids in `STRIPE_PRICE_CONTRACTOR_PRO` and `STRIPE_PRICE_PERMIT`. Pricing rules live in `web/src/domain/plans.ts` (Pro covers 100 permits a month, Florida time; the database counts them in `claim_permit`).
10. Developers → Webhooks: add `https://<your-domain>/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `customer.subscription.created`, `.updated` and `.deleted`. The checkout events record single $39 permits; the subscription events keep Contractor Pro in step. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
11. Settings → Billing → Customer portal: allow cancel (at period end), switching between the three prices, and updating payment methods. The Billing page promises these.

**Twilio** (optional, for text reminders)

8a. Create a Messaging Service with a US number, and register an A2P 10DLC brand and campaign (use case: account notifications; sample message from `deadlineReminderSms` in `web/src/lib/sms/phone.ts`; opt-in: "member ticks a box on the settings page"). US carriers block unregistered traffic, and approval takes days to weeks. Keep Advanced Opt-Out on so STOP/HELP are handled. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID`.

**Anthropic**

12. Create an API key at console.anthropic.com, set a monthly spend limit, and put the key in `ANTHROPIC_API_KEY`. Reading one NOA costs cents; it uses Claude Opus 5.5.

**Vercel**

13. Import the repo with `web` as the root directory. Add every variable from `.env.example` (production values), plus `CRON_SECRET` (any long random string). `vercel.json` schedules the reminder run daily at 12:00 UTC (8:00 a.m. Eastern).
14. Add your domain and set `NEXT_PUBLIC_SITE_URL` to it. Link previews (`/opengraph-image`), `robots.txt` and `sitemap.xml` use it.
14a. Point an uptime monitor (UptimeRobot, Better Stack; free tiers are fine) at `https://<your-domain>/api/health`. It returns 200 when the app can reach the database, 503 when it can't, and lists which optional services are configured.
14b. Optional: set `ALERT_WEBHOOK_URL` to a Slack or Discord incoming webhook so server errors reach you. They're always in Vercel → Logs (search `server_error`).

**Content and legal**

15. Have a Florida attorney review `/terms` and `/privacy` (`web/src/app/terms/page.tsx`, `privacy/page.tsx`). Set `NEXT_PUBLIC_SUPPORT_EMAIL`.
16. Confirm each department's application and checklist (open decision D1). Profiles are in `jurisdiction_profiles.profile` (migration 1400); each item has `"verified"`, and the package prints "(confirm with the department)" next to every unverified one. Confirmed so far: Miami-Dade's application and its NOA and elevation copies, plus Broward's ePermits work type and contractor registration. Still to confirm: everything for the City of Miami, Broward's form and retrofit schedule columns (its PDFs blocked automated reading), wind-calc requirements, and the $2,500 Notice of Commencement threshold. Edit the JSON in the SQL editor when you confirm an item.
16a. Fill in **Company details** on `/settings` (license holder's full name, office address and phone): the filled applications print them.
17. The Business plan promises "a setup call to load your first jobs". Be ready to do those calls, or change the line in `web/src/domain/plans.ts`.

**Before real customers**

18. Delete the demo account: `npm run delete-company -- demo@permitdo.test --yes`.
19. Run the checks in §6 against production.

## 5. Day-to-day operations

- **Verify a contractor's license** (package approval requires a verification in the last 30 days): look the license up on the DBPR site, then `npm run verify-license -- <license number>`. `npm run verify-license -- --pending` lists licenses waiting.
- **Delete a company** (closed account, data deletion request): `npm run delete-company -- <license holder's email>` shows what will go; add `--yes` to delete it. This removes stored files too. The audit log keeps its rows.
- **Reminders**: the daily run is idempotent. To trigger it by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/reminders`. The JSON says how many reminders went out.
- **A customer paid for a permit but can't download it**: find the checkout in Stripe and re-send its `checkout.session.completed` event; recording is idempotent. Paid permits are in the `permit_charges` table.
- **A customer's plan looks wrong**: check the subscription in Stripe. Re-sending the latest `customer.subscription.updated` event from Stripe's dashboard fixes the plan, since the webhook sets the state it reads from Stripe.
- **Department application forms** (`web/forms`, mappings in `web/src/domain/forms/application.ts`):
  - Miami-Dade: Permit Application 123_01-52, rev. 9/25, from miamidade.gov (`/resources/economy/permits/documents/building-permit.pdf`).
  - Broward: Uniform Building Permit Application, rev. 01-08-2026 (effective 03-09-2026), the countywide BORA form.
  - City of Miami: none. Applications start online in iBuild, so only the field sheet applies.
  - Departments revise these forms and reject old versions. Every few months, download the current form. If its revision date changed, list its fields with `npm run form-fields -- <file.pdf>`, save it in `web/forms`, update `file` and `revision` in the mapping, and run `npx vitest run src/domain/forms`. The test fails if any mapped field is missing or renamed.
  - PermitDo fills only what it knows. Signatures, notary blocks, office-use fields and anything it can't know (legal description, contractor and qualifier numbers, private provider answers) are left blank, and listed on the job page under "Fill in by hand before signing".
- **AI spend**: each company gets `AI_DAILY_LIMIT` AI calls a day (default 60, document reads and reply drafts together; resets at midnight Eastern). Usage is in the `ai_calls` table. Keep a monthly spend limit on the Anthropic key as well.
- **Rotate a key**: change it at the provider, update it in Vercel, then redeploy.

## 6. Tests

From `web/`:

| Command | What it proves |
|---|---|
| `npx vitest run` | Rules engine, package snapshot, plans, reminder timing, Stripe signatures, safe redirects |
| `npm run test:tenancy` | Company A can't read, change, upload into or command company B's data; staff can't approve; an unverified license can't approve |
| `npm run audit` | The whole app in a real browser: sign-up, onboarding, a job with one of every verdict, edits, deletes, stale results, phone layout; then, once the purge migration is in, documents, package, approval, PDF, filing, corrections, reply approval and permit issued |
| `npx tsc --noEmit` and `npx eslint src` | Types and lint |

## 7. Where things are decided

- Rules (pass/fail): `web/src/domain/rules/engine.ts`, rule set `fl-hvhz-openings-1.0.0`. Code decides; AI never sets a result.
- Plans and limits: `web/src/domain/plans.ts`, mirrored in the database by `app.can_start_job` (migration 1200).
- AI prompts: `web/src/lib/ai/extract.ts` and `replies.ts`. Bump the prompt version when changing them; it's stored on every AI-read value.
- Database guards (who can approve, immutability, tenancy): `supabase/migrations`.
