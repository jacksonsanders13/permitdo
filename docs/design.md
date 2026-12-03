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
A permit checklist with the last item being checked off: three rounded bars, the third short, finished by a check mark. Indigo on light backgrounds; light indigo `#8B85F0` with a white wordmark on dark ones. The wordmark is bold with normal letter spacing. It lives in code as `web/src/components/brand.tsx`, with the browser-tab icon in `web/src/app/icon.svg`.

## Signature
**Window marks as plan-sheet tags.** Every opening mark (W1, D2) is drawn the way architectural plans tag openings: a hexagon for windows and a circle for doors (`components/mark-tag.tsx`, plus the tags inside the elevation SVG). Use it wherever a mark names an opening, and nowhere else.

## Polish rules
- **Type scale:** 40 / 22 / 18 / 15 / 13 / 12 only. `text-sm` is redefined as 13px. Body is 15px, labels are 13px, hints and meta are 12px.
- **Panels:** `components/ui/panel.tsx` holds the one Panel (16px radius), the one PanelHeader (56px tall, 20px sides), the one empty state (`py-8`), and the one Notice (info = brand tint, error = fail tint). Grids use `items-start`, so panels never stretch into empty space.
- **One primary per screen.** The setup strip owns the primary button while it's showing; panel headers are always secondary.
- **Verdict colours stay in results.** Actions are indigo or neutral. Delete only turns red on the confirming click (`intent="danger"`). Finished setup steps use ink, not green. The developer box is neutral.
- **Stale results keep full contrast** and are marked with a dashed outline plus "From the last check", never by fading. No side stripes on boxes; the active nav item uses a small leading dot.
- **Touch targets:** buttons, nav links and the rating-row picker are 44px tall on touch screens (`pointer-coarse:`), compact with a mouse.

## Job page after a check
- The setup strip guides a job only until its first check. After that, the verdict's **numbered to-fix list** is the to-do list: one line per blocker, in contractor terms, each linking to its row; the contract item carries its own button. Review notes sit on a quieter line below.
- One contract control on screen at a time (strip, to-fix list, or Permit package).
- The rating-row picker groups rows by NOA, shows size and psf in every option, marks rows that fit the opening "(fits W2)" as a picking aid, and shows the chosen row's numbers underneath (each figure kept whole on one line). Keyboard changes save on Enter or blur, not on every arrow press.
- "Fits" only counts a row whose approval is usable (not expired, marked HVHZ, NOA with its expiry) and is for the same kind of product (door rows for doors). When one fits a failing opening, the to-fix item offers a one-click "Use Table 2, … (+80 / −80 psf)" button. It only assigns the row; results go out of date and Run checks still decides.
- Below 1536px the openings table takes the full width and the side panels sit below it, side by side. Row actions (Edit, Delete) show on hover or focus with a mouse and always on touch screens.
- Screen readers hear "Problem:" and "Fix:" before each, since on screen they differ only by colour.
- An opening that fails because of its NOA says why in its own row. In the approvals panel, blocking and Review findings sit under separate badges.
- Phones: the elevation scrolls sideways at a readable scale, and the verdict plus Run checks sit in a sticky bottom bar.
- The tab title is the job's address.
- **Motion:** one easing curve, `cubic-bezier(0.22, 1, 0.36, 1)`. 140ms for press and hover, 360ms for the sheet.
- **Verdict wording** comes from one place, `lib/verdict.ts`, so the headline and the "Run checks" toast always agree.

## Landing page (2026-11-29)
Brief: first "Lovable-esque", then (owner, same day) "way too much white" and "make contractors say wow, this is a cool professional website". The landing page is a Persuade surface, so it gets full ambition; the app stays calm.
- **Ground:** deep navy `--night` #0B1422 for the hero, the story and the close; one light band (`--ground`) with rounded top for the details. The app keeps its light screens.
- **The moment (the house builds itself):** `components/landing/house-story.tsx`, a real-time Three.js house in a 440vh scroll section with a sticky stage. On load the walls rise and the roof settles. Scrolling: the windows and door slide in with their plan-sheet tags (DOM overlays pinned to the 3D points) → an indigo scan beam sweeps the facade and each opening glows pass green or fail red → the camera closes in on W2 with the callout "Rated −70 psf, needs −72" → W2 is swapped (glass flash) and passes, "Rated −80 psf". Four step captions carry How it works. Same facts as the sample job.
- **First frame:** the load entrance finishes the house (walls, roof, then the windows and door drop in), glass lit warm from inside at dusk, a tiled roof and rounded hedges. A cue says "Scroll to watch it check a house" with a "Skip to the result" link; the steps are always in an sr-only list. Fog follows the camera distance (a fixed fog dimmed the house on phones), and on phones the picture is offset down into the space under the copy.
- **Calm motion rules for the 3D:** satin glass (mirror glass flashed as the camera swung), colours ease and never switch, W2's glow is steady, callouts appear only when the camera is still and stay on screen. No idle drift, no pointer parallax.
- **Close:** the hero's address input again, and the ink house draws itself in when it scrolls into view, then each window's glass fills green in turn (`draw-on-view.tsx`, `[data-draw]` styles in globals.css).
- **Performance and fallbacks:** three.js is imported only inside that component (lazy chunk). Pixel ratio capped (1.5 on phones), shadows off on phones, rendering pauses off-screen; about 60 fps in testing. No WebGL → the ink plan-sheet drawing recoloured for navy; reduced motion → one still frame (W2 failing) and the four steps as a list, no scroll sequence.
- **Order:** nav → the 3D story (hero copy, then 4 steps) → "The same answer, on your job page" (the sample job card) → fixed rules line → light band: You stay the applicant, What it checks (a ruled schedule, no card) → navy close with the fixed house as ink lines → footer.
- **One input:** the job address, button "Start this job", with a line saying what happens next (account, then entering the NOA and openings) and that only Miami-Dade and Broward are covered.
- **Findings sell, features don't:** What it checks lists each check next to the exact words PermitDo shows when it fails, with its badge.
- The address carries through sign-up (cookie `pd_first_address`) and opens New job prefilled.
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
- Headings are set **condensed** (width 82%), semibold, normal letter spacing. It's a nod to permit placards and plan-sheet title blocks, and it's the only typographic flourish.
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

## Things this UI never does
Checked on every screen before it ships. A tell stays only when it does a job, and the reason gets written down here.

- No tags or pills. A result is a coloured dot and a coloured word, like Pass.
- No negative letter spacing, no italics for emphasis, no ALL CAPS subtitles, no trendy display serif.
- No bordered boxes inside panels. Panels are white on the grey ground with no outline, and boxes inside them use the ground colour.
- Dividers only between rows of real data, never under every header as well.
- Solid colour tokens, not 5%, 10% or 40% tints. Focus rings are the only exception.
- No eyebrows, no section numbers ("01", "Step 1 of 4"), no numbered lists unless the order matters.
- No dithering, ASCII art, squircles, mono everywhere, code-style breadcrumbs or over-detailed diagrams.
- No gradient backgrounds. The landing hero's dark scrim stays, because it keeps the text readable over the 3D house.
- No periods at the end of headings, buttons or labels.
- Say it once. No helper text that repeats the heading.
