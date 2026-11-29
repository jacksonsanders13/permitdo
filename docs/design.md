# PermitDo design system (v1)

Built with the `frontend-design` and `emil-design-eng` skills. Every new screen follows this file.

## Brief
- **Who:** small licensed contractors and their office staff in Miami-Dade and Broward, on a laptop at the office or a phone in the truck.
- **Job of the UI:** show what's blocking a permit, and make it fast to fix.
- **Feel:** a serious tool from a well-run startup. Calm, precise, quick. It doesn't look like a government form, and it doesn't sell.

## The one memorable thing
**The elevation.** On a job, the openings are drawn to scale as a row of windows and doors, each one framed in its check result. It's the picture a contractor already thinks in (an opening schedule on a plan sheet), and it answers "what's wrong with this job?" at a glance. Everything else stays quiet.

## Tokens
| Role | Value | Use |
|---|---|---|
| Ground | `#F5F6F8` | page background |
| Surface | `#FFFFFF` | panels, tables, sheets |
| Ink | `#132033` | text, primary buttons, sidebar |
| Ink 2 | `#4B5769` | secondary text |
| Line | `#E2E6EB` | hairlines; `#C9D0D9` for inputs |
| Brand (indigo) | `#5048E5`; light `#8B85F0` on dark | logo, primary buttons, focus rings, active nav |
| Pass | `#0D8A5A` on `#E7F4EE` | verdicts only |
| Fail | `#C93A2B` on `#FBEBE8` | verdicts only |
| Engineer / Check | `#A86A00` on `#FCF2DF` | verdicts only |

Verdict colours appear **only** where a check result is shown. Actions are indigo, never green or red.

## Logo ("Queue")
A permit checklist with the last item being checked off: three rounded bars, the third short, finished by a check mark. Indigo on light backgrounds; light indigo `#8B85F0` with a white wordmark on dark ones. The wordmark is bold with tight tracking (−0.03em). It lives in code as `web/src/components/brand.tsx`, with the browser-tab icon in `web/src/app/icon.svg`.

## Signature (unslop pass, 2026-11-29)
**Window marks as plan-sheet tags.** Every opening mark (W1, D2) is drawn the way architectural plans tag openings: a hexagon for windows and a circle for doors (`components/mark-tag.tsx`, plus the tags inside the elevation SVG). Use it wherever a mark names an opening, and nowhere else.

## Rules added in the unslop polish pass
Polished with [unslop](https://heydamir.design/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.
- **Type scale:** 40 / 22 / 18 / 15 / 13 / 12 only. `text-sm` is redefined as 13px. Negative tracking only on the 32–40px titles. Body is 15px, labels are 13px, hints and meta are 12px.
- **Panels:** `components/ui/panel.tsx` holds the one Panel (16px radius), the one PanelHeader (56px tall, 20px sides), the one empty state (`py-8`), and the one Notice (info = brand tint, error = fail tint). Grids use `items-start`, so panels never stretch into empty space.
- **One primary per screen.** The setup strip owns the primary button while it's showing; panel headers are always secondary.
- **Verdict colours stay in results.** Actions are indigo or neutral. Delete only turns red on the confirming click (`intent="danger"`). Finished setup steps use ink, not green. The developer box is neutral.
- **Stale results keep full contrast** and are marked with a grey left rule plus "From the last check", never by fading.
- **Motion:** one easing curve, `cubic-bezier(0.22, 1, 0.36, 1)`. 140ms for press and hover, 360ms for the sheet.
- **Verdict wording** comes from one place, `lib/verdict.ts`, so the headline and the "Run checks" toast always agree.

## Landing page (2026-11-29)
Brief: "Lovable-esque", meaning a big centred headline, one inviting input and the product shown underneath. Unslop pass 2 (same day) removed the sky gradient at the owner's request. **No hue gradients anywhere on the page.**
- **Hero visual:** a front elevation drawn like an architect's plan sheet (`components/landing/plan-elevation.tsx`). It's black ink on white, every opening carries its plan-sheet tag, and dimension strings run underneath. The only colour is one red revision cloud around W2, with the callout "Rated −70 psf, needs −72". Phones get their own viewBox (W1, W2 and D1), so the cloud and callout are never cropped. No motion.
- **Varied sections:** How it works is one strip of three steps joined by a line. What it checks is one wide panel, with the window checks leading on the left and the approval and package checks stacked on the right.
- **One input:** the job address ("Check this job"). It carries through sign-up (cookie `pd_first_address`) and opens New job prefilled.
- **The moment:** the real job page (elevation, verdict, one failing opening with its fix) rises out of the scene, built with the app's own components and labelled as sample data.
- **Sections:** How it works (3 real steps), What it checks (only rules the engine actually runs), You stay the applicant (the hard limits from the brief), and a closing call to action.
- **No invented claims:** no user counts, testimonials or features that aren't built yet.
- **Routes:** `/` is the landing page for signed-out visitors, and signed-in users are sent to `/jobs`.

## Sign-in (2026-11-29)
Email + password (no email verification, by the owner's choice) plus Google. Apple sign-in was dropped for now, since PermitDo is web-only and Apple requires a paid developer account. "New to PermitDo? Create an account" leads to `/signup`. A provider that isn't switched on in Supabase shows a plain message instead of an error page.

## Copy rules
- No taglines or reassurance captions in the product (no "Checked by code, not AI", no slogans on sign-in).
- Text only where it helps someone take the next step.

## Type
- **Instrument Sans** (variable, with a width axis), one family for everything.
- Headings are set **condensed** (width 82%), semibold, tight tracking. It's a nod to permit placards and plan-sheet title blocks, and it's the only typographic flourish.
- Body is 15px at normal width. Numbers (sizes, psf, dates) use tabular figures.
- Sentence case everywhere. No all-caps labels, no eyebrows, no middle-dot meta strings.

## Layout
- A dark ink sidebar (company, Jobs, License & insurance, sign out), with content on the ground colour, left-aligned, max 1200px.
- **Job page:** a header row (address on the left, Run checks on the right), the elevation, a one-sentence verdict, then a two-column layout: openings on the left (wide), package checks and product approvals on the right.
- Adding things happens in a **side sheet**, not in inline forms, so the page stays readable.
- At phone width everything stacks: header, elevation, verdict, openings, then the side panels.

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
Buttons say exactly what happens ("Add opening", "Run checks"). Errors say what happened and what to do. Empty states tell you the next step.
