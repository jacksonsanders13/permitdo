# PermitDo

Permit prep for impact window and door replacements in South Florida.

If you've pulled a window permit in Miami-Dade or Broward, you know how it goes. You match every opening on the plans to a row in a 40-page NOA, check the size against the table, check the design pressure against the wind calc, make sure the approval hasn't expired, and fill in the same address and license number on three different forms. Miss one thing, like a −70 psf window going in where the calc says −72, and the city sends it back two weeks later.

PermitDo does the checking before you file. You enter the job (or upload the NOAs and wind calc and let it read them), and it goes opening by opening and tells you exactly what passes, what fails and why, and what to change. When everything passes, it builds the permit package and fills in the county's application for you.

## How it works

1. **Set up the job.** Address, the product approvals you're using, and each opening from the plans: mark, size, and required pressures from the wind calc.
2. **Run checks.** Every window and door is checked against its approval: size within the table, rated pressure at or above what's required, approval not expired, approved for the High Velocity Hurricane Zone, mullions covered. FL product approvals are looked up on floridabuilding.org to make sure they haven't been revoked.
3. **Fix what fails.** Each problem comes with the fix. If another row on an approval you already have would work, it's one click.
4. **Build and approve the package.** A single PDF with the opening schedule, approvals, engineer's letters, an application field sheet and the department's upload checklist. Only the license holder can approve it.
5. **File it yourself.** For Miami-Dade and Broward you also get their actual permit application PDF, already filled in. You sign it and file it on the department's portal.
6. **Handle corrections.** Log the comment letter and its due date, draft replies, and get reminders by email or text before the deadline.

## A few rules it sticks to

- **Code makes every call.** Pass/fail is plain, tested code comparing numbers. The AI only reads documents and drafts replies, and a person confirms everything it pulls out before it counts.
- **The contractor files.** PermitDo never submits anything to a city portal, never signs anything, and never acts as the contractor.
- **Out of table means engineer.** If an opening is outside what the approval covers, it gets flagged for a licensed engineer's letter. No guessing.
- **Every approval is frozen.** An approved package is locked with a hash. Change anything on the job and you build a new version.

## Coverage

| Department | Checks | Filled application |
|---|---|---|
| Miami-Dade County (unincorporated) | Yes | Permit Application 123_01-52 |
| Broward County (unincorporated) | Yes | Uniform Building Permit Application |
| City of Miami | Yes | Online only (iBuild), so you get the field sheet |

Residential window and door replacements only, for now.

## Built with

Next.js 16, React 19, Tailwind, Supabase (Postgres with row-level security, auth, storage), pdf-lib, Claude for document reading, Stripe, Resend and Twilio. Set up to deploy on Vercel.

Company data is separated in the database itself, not just in the app. There's a test that signs in as one company and tries to read, change and delete another company's data every way it can.

## Running it locally

You'll need Node 20+ and a Supabase project.

```bash
cd web
cp .env.example .env.local   # fill in at least the "required" block
npm install
npm run dev                  # http://localhost:3000
```

Apply the migrations in `supabase/migrations` in order. `npm run seed-demo` adds a demo account with a sample job.

AI reading, email, texts and billing each switch on when their keys are set. Without them, everything else still works and the app says what isn't set up.

## Tests

```bash
npm test               # rules engine, package, forms, plans, reminders
npm run test:tenancy   # one company can't touch another's data
npm run audit          # the whole app in a real browser, sign-up to permit issued
```

## Repo layout

```
web/                  the Next.js app
  src/domain/         pure logic: rules engine, package snapshot, form mappings
  src/lib/            database, AI, email, SMS, Stripe, floridabuilding.org lookup
  forms/              the departments' blank application PDFs
  e2e/                browser audit and tenancy test
supabase/migrations   schema, security policies, database commands
docs/                 specs, design notes, runbook
```

## Status

Built and tested, getting ready for its first contractors.

---

© 2026 Jackson Sanders. All rights reserved. The code is public to read, but it isn't licensed for reuse.
