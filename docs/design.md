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
