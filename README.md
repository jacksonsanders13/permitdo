# PermitDo

Fence and shed permits in Raleigh, NC, by just telling it the job.

Small jobs still need a zoning permit, and the paperwork takes longer than the fence. You have to find the lot lines, figure out the setbacks for that zoning, check the height limits, draw a site plan and fill in the city's application. PermitDo does that part.

You type or say something like "6 foot privacy fence around the backyard at 1518 Fayetteville St". It finds the lot in Wake County's records, checks the zoning, asks the few things it still needs (how tall, what style, what the job's worth), places the fence or shed, and checks it against Raleigh's rules. When it passes, you get a drawn site plan, a summary of every rule it checked, and the city's application filled in.

## How it works

1. **Describe the job.** Type or talk. Say where it goes in plain words: "back left corner", "along the rear line".
2. **It looks up the lot.** Lot lines, owner, zoning, overlays, the house and other buildings, all from public Wake County and City of Raleigh GIS.
3. **It asks what's missing.** One question at a time.
4. **It places and checks it.** Setbacks, height, floor-area caps, distance from other buildings, street-side fence rules. If something breaks a rule it says which one, and you can say "make it 8 feet" or "move it left 3 feet".
5. **You download and file.** Preview is free. Pay when you download the finished package. You file it yourself in Raleigh's portal.

## A few rules it sticks to

- **Code makes every call.** Pass/fail is plain, tested code comparing numbers. AI only helps read loose wording.
- **The contractor files.** PermitDo never submits anything, never signs anything.
- **GIS isn't a survey.** The site plan says so and tells you to check it against the property survey.

## Coverage

| Where | Fences | Sheds |
|---|---|---|
| City of Raleigh (R-1 through R-10) | Yes (portal only, you get the site plan and values) | Yes, with the Residential Permit Application filled in |

Unincorporated Wake County and the other towns are next.

## Pricing

$39 per permit, paid when you download it. Or Contractor Pro, $99 a month for up to 100 permits.

## Built with

Next.js 16, React 19, Tailwind, Supabase (Postgres with row-level security, auth, storage), pdf-lib, Claude for reading loose wording, Stripe and Resend. Set up to deploy on Vercel.

Company data is separated in the database itself, not just in the app. There's a test that signs in as one company and tries to read, change and delete another company's data every way it can.

## Running it locally

You'll need Node 20+ and a Supabase project.

```bash
cd web
cp .env.example .env.local   # fill in at least the "required" block
npm install
npm run dev                  # http://localhost:3000
```

Apply the migrations in `supabase/migrations` in order.

AI, email and billing each switch on when their keys are set. Without them, everything else still works.

## Tests

```bash
npm test               # lot geometry, Raleigh rules, placement, the chat, form filling
npm run test:tenancy   # one company can't touch another's data
npm run audit          # the whole app in a real browser against live GIS
```

## Repo layout

```
web/                  the Next.js app
  src/domain/nc/      pure logic: lot geometry, Raleigh rules, placement, the chat state machine
  src/lib/nc/         GIS lookups, the chat engine, the permit package PDF
  forms/              the city's blank application PDF
  e2e/                browser audit and tenancy test
supabase/migrations   schema, security policies, database commands
docs/                 design notes, runbook
```

## Status

Built and tested, getting ready for its first contractors.

---

© 2026 Jackson Sanders. All rights reserved. The code is public to read, but it isn't licensed for reuse.
