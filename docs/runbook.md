# PermitDo runbook

How to set PermitDo up, launch it, and run it day to day. Every setting named here is listed in `web/.env.example`.

## 1. What's in the box

| Area | Where | Needs |
|---|---|---|
| Landing prompt, sign-up, onboarding (company, county, trades, license holder, plan) | `/`, `/start`, `/signup`, `/onboarding` | Supabase |
| Permit chat (type or talk) | `/permits`, `src/lib/nc/engine.ts` | Supabase + `SUPABASE_SECRET_KEY` |
| Lot lookup | `src/lib/nc/gis.ts` | nothing (public Wake County and City of Raleigh GIS) |
| Rules and placement | `src/domain/nc` | nothing |
| Reading loose wording | `src/lib/nc/ai.ts` | `ANTHROPIC_API_KEY` (optional) |
| Permit package PDF (site plan, rules checked, filled application) | `/permits/[id]/preview`, `/permits/[id]/pdf` | blank form in `web/forms` |
| Paying for a permit, Contractor Pro | `/billing`, `/pricing`, `/api/stripe/webhook` | Stripe keys and price ids |
| Company details and license number | `/settings` | Supabase |
| Team invites | `/team` | `RESEND_API_KEY`, `EMAIL_FROM` |
| Terms and Privacy | `/terms`, `/privacy` | NC attorney review before launch |

Without the optional keys, each feature says plainly that it isn't set up, and the rest keeps working.

## 2. Coverage, and what isn't confirmed

- **Supported:** City of Raleigh planning jurisdiction (Wake parcel `PLANNING_JURISDICTION = RA`), residential zoning R-1, R-2, R-4, R-6, R-10. Fences and sheds.
- **Rules used:** Raleigh UDO Sec. 6.7.2 (accessory structures, Tables E, F and G) and Sec. 7.2.8 (fences), read December 5, 2026. Code: `web/src/domain/nc/raleigh.ts`. The package prints the date the rules were checked.
- **Not supported yet:** everything outside Raleigh's jurisdiction, including unincorporated Wake County. The chat says so and stops. Wake County's UDO couldn't be read automatically (Municode blocks it), so its rules aren't confirmed. Get them from Wake County Planning (919-856-6310) or the UDO PDF before adding it.
- **GIS isn't a survey.** Lot lines and buildings come from Wake County and City of Raleigh GIS. The site plan says so and tells the contractor to check it against the survey.

GIS sources (all NC State Plane feet, EPSG 2264):

| Data | Endpoint |
|---|---|
| Parcels | `maps.wake.gov/arcgis/rest/services/Property/Parcels/MapServer/0` |
| Streets | `maps.wake.gov/arcgis/rest/services/Transportation/StreetsAddrRng/MapServer/0` |
| Zoning | `maps.raleighnc.gov/arcgis/rest/services/Planning/Zoning/MapServer/0` |
| Overlays | `maps.raleighnc.gov/arcgis/rest/services/Planning/Overlays/MapServer` |
| Building footprints | `maps.raleighnc.gov/arcgis/rest/services/Energov/Energov/MapServer/5` |

If one of these moves, the chat says it couldn't look the lot up. `NC_LIVE=1 npx vitest run src/lib/nc` checks them all against a real address.

## 3. Local setup

```powershell
cd web
copy .env.example .env.local    # then fill in at least the "required" block
npm install
npm run dev                     # http://localhost:3000
```

## 4. Database

Migrations live in `supabase/migrations` and are applied in filename order. All are applied to the `permitdo` project, including `20261205001800_nc_permit_requests.sql`. The Florida-era tables (jobs, openings, packages and so on) are still there, unused; leave them until there's a reason to drop them.

After any database change, check Supabase > Advisors > Security. Expected notices that are by design:

- "RLS enabled, no policy" on `email_sends` and `outbox_events`: server-only tables.
- "Signed-in users can execute SECURITY DEFINER function" on the command functions (`accept_invite`, `save_company_onboarding`, …): each one checks the caller's company and role itself.

## 5. Launch checklist (owner)

**Supabase**

1. Authentication > Providers > Email: turn on **Confirm email**, then set `REQUIRE_EMAIL_VERIFICATION=true`.
2. Authentication > SMTP: use Resend's SMTP (smtp.resend.com, user `resend`, password = your Resend API key), so sign-up and password emails come from your domain.
3. Authentication > URL configuration: set Site URL to your domain, and add `https://<your-domain>/auth/callback` to Redirect URLs.
4. Authentication > Policies: turn on **Leaked password protection**.
5. Check the project's plan: point-in-time backups need a paid plan.

**Resend**

6. Add and verify your domain (DNS records). Create an API key. Set `RESEND_API_KEY` and `EMAIL_FROM`.

**Stripe** (test mode first, then live)

7. Create two prices: **Contractor Pro**, $99 monthly (recurring), and **Permit**, $39 one-time. Put their ids in `STRIPE_PRICE_CONTRACTOR_PRO` and `STRIPE_PRICE_PERMIT`. Pricing rules live in `web/src/domain/plans.ts` (Pro covers 100 permits a calendar month, Eastern time; the database counts them in `claim_permit`, and extras are $39 each).
8. Developers > Webhooks: add `https://<your-domain>/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `customer.subscription.created`, `.updated` and `.deleted`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
9. Settings > Billing > Customer portal: allow cancel (at period end) and updating payment methods.

**Anthropic** (optional)

10. Create an API key at console.anthropic.com, set a monthly spend limit, and put it in `ANTHROPIC_API_KEY`. It only reads wording; a message costs a fraction of a cent.

**Vercel**

11. Import the repo with `web` as the root directory. Add every variable from `.env.example`.
12. Add your domain and set `NEXT_PUBLIC_SITE_URL` to it.
13. Point an uptime monitor at `https://<your-domain>/api/health` (200 when the database is reachable, 503 when not).
14. Optional: set `ALERT_WEBHOOK_URL` to a Slack or Discord webhook so server errors reach you.

**Content and legal**

15. Have a North Carolina attorney review `/terms` and `/privacy`. Set `NEXT_PUBLIC_SUPPORT_EMAIL`.
16. File one real fence permit and one real shed permit in Raleigh with a package from PermitDo, and fix whatever the city asks for, before charging anyone.

## 6. Running the filing service

PermitDo files permits for contractors since December 2026: they send jobs, you prepare and file them from `/admin`.

**Turn it on (once)**

1. Run `supabase/migrations/20261223002100_filing_service.sql` on the database, before the new site goes live. It only adds things.
2. In Supabase, Authentication > Multi-factor: turn on **Authenticator app (TOTP)**.
3. Sign up on the site with the email you'll run it from, using a password you use nowhere else.
4. In the Supabase SQL editor, make that login an admin (this is the only way to add one; the site and the server key can't):

   ```sql
   insert into public.platform_admins (user_id, note)
   select id, 'owner' from auth.users where email = 'you@example.com';
   ```

5. Open `/admin` **right away** and pair your phone. Until a phone is paired, whoever has the password could pair theirs.
6. Set `ADMIN_EMAIL`. In Stripe, make a one-time price for filing and set `STRIPE_PRICE_FILING`; it has to match `FILING_PRICE` in `web/src/domain/service.ts`.

**Before the first real filing**: have a North Carolina attorney read the permission text (`authorizationText` in `web/src/domain/service.ts`) and `/terms`, and ask each permit office whether an agent may submit for a contractor and how.

- **Remove an admin**: `delete from public.platform_admins where user_id = (select id from auth.users where email = '...');`
- **Lost your phone**: in the SQL editor, `delete from auth.mfa_factors where user_id = (select id from auth.users where email = '...');`, then pair again right away.
- **Who did what**: `/admin/log`. The table only takes new rows.

## 7. Day-to-day operations

- **Delete a company** (closed account, data deletion request): `npm run delete-company -- <license holder's email>` shows what will go; add `--yes` to delete it.
- **A customer paid but can't download**: find the checkout in Stripe and re-send its `checkout.session.completed` event; recording is idempotent. Paid permits are in `permit_charges` (subject type `request`).
- **A customer's plan looks wrong**: re-send the latest `customer.subscription.updated` event from Stripe.
- **Raleigh's application form**: `web/forms/raleigh-residential-permit-application-rev-2025-08-20.pdf`, mapping in `web/src/lib/nc/package.ts`. When the city posts a new revision, list its fields with `npm run form-fields -- <file.pdf>`, save it in `web/forms`, update `RALEIGH_FORM_FILE`, and run `npx vitest run src/lib/forms`. The test fails if a mapped field is missing.
- **Raleigh changes a rule**: edit `web/src/domain/nc/raleigh.ts`, update the date in `RALEIGH_SOURCE`, and run `npx vitest run src/domain/nc`.
- **AI spend**: each company gets `AI_DAILY_LIMIT` AI calls a day (default 60). Usage is in the `ai_calls` table.
- **Rotate a key**: change it at the provider, update it in Vercel, redeploy.

## 8. Tests

From `web/`:

| Command | What it proves |
|---|---|
| `npx vitest run` | Lot geometry, Raleigh rules, shed placement, fence layout, the chat steps, form filling, plans, Stripe signatures |
| `npm run test:tenancy` | Company A can't read, change or command company B's data, including permit chats and paid permits; staff can't change company setup |
| `npm run audit` | The whole app in a real browser against live GIS: landing prompt, sign-up, onboarding, a shed that can't fit, a fence that does, a change, preview, locked download, Contractor Pro download, a bad address, phone layout |
| `../supabase/tests/run.sh` | On a throwaway local Postgres: a company can't see another's jobs, admin needs the list and a recent second step, nothing is filed without signed permission, the log can't be changed |
| `npx tsc --noEmit` and `npx eslint src` | Types and lint |

## 9. Where things are decided

- Pass/fail: `web/src/domain/nc/raleigh.ts`. Code decides; AI never sets a result.
- Where a shed goes and how a fence runs: `web/src/domain/nc/placement.ts`.
- What the chat asks and in what order: `web/src/domain/nc/conversation.ts`.
- What we file, statuses, the filing price and the permission text: `web/src/domain/service.ts`.
- Plans and limits (older do-it-yourself permits): `web/src/domain/plans.ts`, mirrored in the database by `claim_permit`.
- Database guards (tenancy, who can change what): `supabase/migrations`.
