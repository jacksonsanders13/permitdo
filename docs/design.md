# PermitDo design system (v2, North Carolina)

Every new screen follows this file.

## Brief
- **Who:** small fence and shed contractors in Raleigh and Wake County, and their office staff, on a laptop at the office or a phone in the truck.
- **Job of the UI:** turn "6 foot fence around the backyard at 1518 Fayetteville" into a permit package, with as few questions as possible.
- **Feel:** a serious tool from a well-run startup. Calm, precise, quick. It doesn't look like a government form, and it doesn't sell.

## The one memorable thing
**The site plan.** The lot drawn to scale from county GIS, the house and outbuildings, and the fence or shed placed on it, with the setback dimensions that matter. It's what the city asks for and what a contractor already sketches by hand. In the chat it's an SVG (`components/site-plan.tsx`); in the package it's the same drawing in the PDF (`lib/nc/package.ts`). Everything else stays quiet.

## Tokens
| Role | Value | Use |
|---|---|---|
The app shares the landing page's plan-sheet world (2026-12-05): warm off-white ground, ink for text and actions.

| Role | Value | Use |
|---|---|---|
| Ground | `#F5F3EE` | page background (warm off-white) |
| Surface | `#FFFFFF` | panels, tables, sheets |
| Ink | `#132033` | text, primary buttons, the sidebar, the logo |
| Ink 2 | `#4B5769` | secondary text |
| Line | `#E6E1D7` | hairlines; `#D3CCBF` for controls, `#958E81` for input borders |
| Paper deep | `#EDE7DB` | notices (the `brand-tint` token) |
| Indigo | `#5048E5` | **only** the new fence or shed in a site plan, so the drawing is the one coloured thing |
| Pass | `#0D8A5A` on `#E7F4EE` | verdicts only |
| Fail | `#C93A2B` on `#FBEBE8` | verdicts only |
| Engineer / Check | `#A86A00` on `#FCF2DF` | verdicts only |

Verdict colours appear **only** where a check result is shown. Actions are ink, never green or red. One primary (ink) button per screen: Send in the chat; New permit is a quiet row.

## Logo ("Queue")
A permit checklist with the last item being checked off: three rounded bars, the third short, finished by a check mark. Indigo on light backgrounds; light indigo `#8B85F0` with a white wordmark on dark ones. The wordmark is bold with normal letter spacing. It lives in code as `web/src/components/brand.tsx`, with the browser-tab icon in `web/src/app/icon.svg`.

## Signature
**Plan-sheet drawing.** Lot lines are solid ink, existing buildings are grey (outbuildings dashed), the new work is indigo, and a dimension that breaks a rule is a dashed red line with its number. Use this drawing style wherever a lot is shown, and nowhere else.

## Polish rules
- **Type scale:** 40 / 22 / 18 / 15 / 13 / 12 only. `text-sm` is redefined as 13px. Body is 15px, labels are 13px, hints and meta are 12px.
- **Panels:** `components/ui/panel.tsx` holds the one Panel (16px radius), the one PanelHeader (56px tall, 20px sides), the one empty state (`py-8`), and the one Notice (info = brand tint, error = fail tint). Grids use `items-start`, so panels never stretch into empty space.
- **One primary per screen.** In the chat it's Send; panel headers are always secondary.
- **Verdict colours stay in results.** Actions are indigo or neutral. Delete only turns red on the confirming click (`intent="danger"`). Finished setup steps use ink, not green. The developer box is neutral.
- No side stripes on boxes; the active nav item uses a small leading dot.
- **Touch targets:** buttons, nav links and choice buttons are 44px tall on touch screens (`pointer-coarse:`), compact with a mouse.

## Permit chat
- A list of permits on the left, the conversation on the right, the composer pinned to the bottom (textarea, mic, Send), and a "Read replies aloud" toggle under it.
- One question at a time, in the order that matters (`domain/nc/conversation.ts`). Replies say what they understood ("Got it: 10 ft") before the next question.
- Cards in the chat: lot facts, the site plan with its findings beside it, choice buttons, and the ready card (download, or unlock, with the watermarked preview under a disclosure).
- A finding is a coloured dot, the sentence, and the code section under it in Ink 2.
- Phones: the list collapses, the chat takes the width, and the plan scales to fit.
- **Motion:** one easing curve, `cubic-bezier(0.22, 1, 0.36, 1)`. 140ms for press and hover.

## Landing page (2026-12-05)
- **A plan sheet, not a dark SaaS page:** warm drafting paper (`--paper` #f6f3ec, `--paper-deep`, `--rule` hairlines), ink text, an ink Start button. Indigo stays only for the new work in the drawing and in the app.
- **Hero split:** text and the box on the left, the sample site plan drawn straight on the paper on the right (`SitePlan bare`), with three of its checks under it.
- **What you download:** the three real pages for the sample shed (site plan, rules checked, Raleigh's filled application), rendered from the sample lot by the package code and saved in `public/landing/`. Regenerate them if the package layout changes.
- One text box, like Lovable: "Tell it the job, get the permit". Typing a job and pressing Start posts it to `/start` (POST only, same-site, so a link elsewhere can't plant a message), it rides along in cookie `pd_first_prompt` through onboarding and sign-up, and it's sent as the first chat message on its own.
- Below it, the sample site plan (`components/sample-plan.tsx`), three plain points, and the two prices.
- **No invented claims:** no user counts, testimonials or features that aren't built yet. Coverage is stated plainly: Raleigh fences and sheds.
- **Routes:** `/` is the landing page for signed-out visitors; signed-in users go to `/permits`.

## Onboarding
Questions in order of importance, one per screen: company name, county, what you build, license holder and phone, then the plan. Each screen has one primary button.

## Sign-in (2026-11-29)
Email + password (no email verification, by the owner's choice) plus Google. Apple sign-in was dropped for now, since PermitDo is web-only and Apple requires a paid developer account. "New to PermitDo? Create an account" leads to `/signup`. A provider that isn't switched on in Supabase shows a plain message instead of an error page.

## Copy rules
- No taglines or reassurance captions in the product (no "Checked by code, not AI", no slogans on sign-in).
- Text only where it helps someone take the next step.

## Type
- **Instrument Sans** (variable, with a width axis), one family for everything.
- Headings are set **condensed** (width 82%), semibold, normal letter spacing. It's a nod to permit placards and plan-sheet title blocks, and it's the only typographic flourish.
- Body is 15px at normal width. Numbers (sizes, psf, dates) use tabular figures.
- Sentence case everywhere. No all-caps labels, no eyebrows, no middle-dot meta strings.

## Layout
- **The flow:** describe the job in the chat, talk it through, and when it's confirmed the AI says the permit is complete and in Plans ("Open it in Plans"). The download lives on the permit's plan page, not in the chat.
- **Plans** (`/plans`): every site plan drawn so far, Finished then In progress, each the latest drawing from that permit's chat. A finished one opens `/plans/[id]`: the plan, the checks, the free watermarked preview (site plan and checks only; the application values and the city's filled form come with the download), and the download (Contractor Pro: straight download, one of the month's permits; pay as you go: $39 checkout, which returns here). One in progress opens its chat.
- **Chat history:** recent chats in a full-height column against the menu rail on desktop (nothing until the first chat), with the conversation centered in the rest of the screen, grouped Today / Previous 7 days / Earlier, with "All chats" (`/chats`): search by job or address, the last line of each chat, and Delete (two clicks) for anything not bought. Bought permits stay as records. Phones get History and New permit above the chat.
- **Usage** (`/usage`): meters like a usage page, each with its reset time: permits this month (Contractor Pro), AI reading today (15 a day until a company pays, then 60), permits going at once (unpaid only), then this month's totals. Billing links here instead of repeating the count.
- A dark ink sidebar (Permits, Plans, Usage, Billing), with Settings (gear) where sign-out used to be: top right on phones, under the company name on desktop. Content on the ground colour, left-aligned.
- **Settings** is one page of panels with a short index on the left (desktop): Account (email, role, change password, Sign out for this browser, Sign out on all devices), Company (name and the details printed on applications), Contractor license, Your work (trades and counties from onboarding), Preferences (read replies aloud, stored per browser), and Delete account (two steps, your password and typing DELETE; only the confirming button is red). A license holder's deletion cancels Contractor Pro first, then removes the company, its files and the login (`lib/account.ts`); office staff remove only their login.
- Adding things happens in a **side sheet**, not in inline forms, so the page stays readable.
- At phone width everything stacks.

## Motion (emil-design-eng)
- Buttons scale to 0.97 on press over 140ms, using `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- The side sheet slides in using `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` over 320ms.
- Toasts use Sonner's defaults.
- Nothing else animates: no hover lifts, no page-load reveals. All of it is off under `prefers-reduced-motion`.

## Libraries (pick-ui-library)
- **base-ui** for the dialog/sheet.
- **Sonner** for toasts.
- **cva + clsx** for component variants.

## Writing
Buttons say exactly what happens ("Download the permit package", "Start my first permit"). Errors say what happened and what to do. Empty states tell you the next step.

## Things this UI never does
Checked on every screen before it ships. A tell stays only when it does a job, and the reason gets written down here.

- No tags or pills. A result is a coloured dot and a coloured word, like Pass.
- No negative letter spacing, no italics for emphasis, no ALL CAPS subtitles, no trendy display serif.
- No bordered boxes inside panels. Panels are white on the grey ground with no outline, and boxes inside them use the ground colour.
- Dividers only between rows of real data, never under every header as well.
- Solid colour tokens, not 5%, 10% or 40% tints. Focus rings are the only exception.
- No eyebrows, no section numbers ("01", "Step 1 of 4"), no numbered lists unless the order matters.
- No dithering, ASCII art, squircles, mono everywhere, code-style breadcrumbs or over-detailed diagrams.
- No gradient backgrounds.
- No periods at the end of headings, buttons or labels.
- Say it once. No helper text that repeats the heading.
