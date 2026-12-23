---
name: PermitDo
description: Fence and shed permit paperwork for Raleigh contractors, drawn as a lot staked out before the job.
colors:
  ground: "#f3f5f2"
  surface: "#ffffff"
  ink: "#16202c"
  ink-2: "#475363"
  ink-3: "#5d6876"
  line: "#e0e5dd"
  line-strong: "#c8d0c4"
  line-input: "#8a948a"
  brand: "#d6006f"
  brand-deep: "#a8005a"
  brand-soft: "#fbd5e8"
  sod: "#dfe7d8"
  sod-deep: "#c3d2b8"
  sod-tint: "#e9efe4"
  stake: "#c9a46c"
  asphalt: "#1f252c"
  asphalt-2: "#2b333c"
  asphalt-3: "#36404b"
  asphalt-ink: "#c5ccd4"
  pass: "#0d8a5a"
  pass-ink: "#0a6e48"
  pass-bg: "#e7f4ee"
  fail: "#c93a2b"
  fail-ink: "#b02f22"
  fail-bg: "#fbebe8"
  eng: "#a86a00"
  eng-ink: "#8a5600"
  eng-bg: "#fcf2df"
typography:
  display:
    fontFamily: "Barlow Condensed, Public Sans, sans-serif"
    fontSize: "80px"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "0em"
  headline:
    fontFamily: "Barlow Condensed, Public Sans, sans-serif"
    fontSize: "48px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "0em"
  title:
    fontFamily: "Barlow Condensed, Public Sans, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "0em"
  body:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  lead:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.25rem
  caption:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1rem
rounded:
  sm: "2px"
  md: "3px"
  lg: "4px"
  xl: "6px"
  2xl: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
  3xl: "32px"
  section: "80px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.brand-deep}"
  button-primary-display:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.surface}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "0 24px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.ground}"
  button-quiet:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "32px"
  button-danger:
    backgroundColor: "{colors.fail}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-danger-hover:
    backgroundColor: "{colors.fail-ink}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "40px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.2xl}"
  panel-header:
    typography: "{typography.title}"
    padding: "0 20px"
    height: "56px"
  notice:
    backgroundColor: "{colors.sod-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  notice-error:
    backgroundColor: "{colors.fail-bg}"
    textColor: "{colors.fail-ink}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  rail:
    backgroundColor: "{colors.asphalt}"
    width: "240px"
  nav-link:
    textColor: "{colors.asphalt-ink}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "40px"
  nav-link-hover:
    backgroundColor: "{colors.asphalt-2}"
    textColor: "{colors.surface}"
  nav-link-active:
    backgroundColor: "{colors.asphalt-3}"
    textColor: "{colors.surface}"
---

# Design System: PermitDo

## Overview

**Creative North Star: "The Staked Lot"**

Every screen is a piece of ground before the job starts. Clean site ground is the page; sod-green fields are the lot; ink lines bound it; lath stakes mark the corners; pink string line and survey flags show where the new work goes; asphalt is the street, the app rail and the footer. The contractor's own job is the thing staked out, so the one place a person types or acts sits inside the string, and everything else stays quiet ground around it.

The system is drawn, not iconified. Flags, stakes and string are small SVG drawings made from the palette's own materials, and status is told with a flag shape and a word, never with colour alone. Type is a job-sign condensed face for every heading over a plain civic text face made for forms. Hierarchy comes from size alone in that one heading face: no all-caps labels, no tracking tricks, no kickers above titles.

Density follows the mode. Persuade surfaces (landing, pricing) spend space on the lot drawing and the real downloaded pages. Operate surfaces (chat, Plans, permit detail, usage, billing, settings) inherit the same ground, rail and type with less expression: white panels on ground, ruled rows, one pink action per screen.

**Key Characteristics:**
- Solid colours only; no opacity tints, no gradients
- Pink is a material, not a theme colour: flags, string line, new work on plans, and the single primary action
- Barlow Condensed 600 for every heading, Public Sans for everything else, zero letter-spacing
- Small crisp corners (2 to 8px), panels without borders
- Status as a drawn flag or dot plus a word, sitting in the text, never in a pill
- An asphalt rail on desktop that becomes a top band of tabs on phone

## Colors

A cool, near-white site ground with sod greens and ink, one hot survey-flag pink, a lath-wood tan, and asphalt darks; verdict colours exist only for check results.

### Primary
- **Survey-Flag Pink** (brand): flags, string lines, dashed distance strings, new work drawn on plans (shed fill outline, new fence run), the caret, the focus ring, and each screen's single primary action. White text on it.
- **Deep Flag Pink** (brand-deep): hover of the primary action, and pink text where a flag-coloured word must meet 4.5:1 (the "Ready" phase label, distance figures on the lot drawing, the Pending mark).
- **Selection Pink** (brand-soft): text selection, the input focus halo, and the fill of new work on a site plan. Never a panel or row background.

### Secondary
- **Sod** (sod): the lot field on the landing drawing, and full-width proof bands.
- **Deep Sod** (sod-deep): the darker step of the lot where a second field tone is needed.
- **Sod Strip** (sod-tint): the info notice background and the bare site-plan thumbnail field.

### Tertiary
- **Lath Stake** (stake): the stake under every flag and at every staked corner. Never used as a fill for text or surfaces.

### Neutral
- **Site Ground** (ground): page background, hover row fill, thumbnail wells, secondary-button hover.
- **Sheet White** (surface): panels, the Plans board, the staked form, side sheets.
- **Ink** (ink): text, lot lines (3px on the landing lot), the street edge, check-filled bought flag.
- **Ink 2** (ink-2): secondary text, table header text, quiet controls.
- **Ink 3** (ink-3): meta, captions, placeholders, open and lowered flag outlines only; holds 4.5:1 on white and ground.
- **Rule** (line): row dividers and sheet edges.
- **Strong Rule** (line-strong): secondary-button border, neutral status dots, scrollbar thumb.
- **Input Edge** (line-input): text-field borders at 3:1 non-text contrast.
- **Asphalt** (asphalt), **Asphalt 2** (asphalt-2), **Asphalt 3** (asphalt-3): the street band, app rail and footer; rail hover; rail active row.
- **Asphalt Text** (asphalt-ink): text on asphalt (9:1); white for active and hover.

### Verdict
- **Pass** (pass / pass-ink / pass-bg), **Fail** (fail / fail-ink / fail-bg), **Engineer** (eng / eng-ink / eng-bg): check results only. The bright step colours dots and strokes, the ink step colours words, the bg step is the one tinted fill (error notice). Fail also fills the confirming click of a destructive action.

### Named Rules
**The Drafted Sheet Rule.** The site plan a town receives is black and white: dash-dot property lines, hatched existing buildings, ticked dimension lines, a ruled title block and an engineer's scale. No fills or brand colour, because it has to survive a copier. The chat preview is drafted the same way, with pink only on the new work.

**The Flag Pink Rule.** Pink marks only flags, string lines, new work on plans and the one primary action on a screen. If a second element on a screen is pink and is not a flag or a string, one of them is wrong.

**The Ink Link Rule.** Links are ink with an underline (3px offset), hovering to ink 2. Pink is never a link colour.

**The Solid Ground Rule.** Every colour is a solid token. No alpha tints for fills, no gradients. The only alpha in the system is in shadows and the sheet scrim.

**The Verdict Only Rule.** Green, red and amber mean a rule check came out that way. They are never decoration or brand.

## Typography

**Display Font:** Barlow Condensed 500/600 (with Public Sans, sans-serif)
**Body Font:** Public Sans (with system-ui, sans-serif)

**Character:** Lettering off a job sign over a plain civic face made for government forms. One condensed face carries every heading; size alone makes the hierarchy.

### Hierarchy
- **Display** (600, 56px phone / 80px desktop, 0.95): the landing headline only.
- **Headline** (600, 40 to 64px, 1.05): landing section heads; 48px for each app page title (Plans, Permits).
- **Title** (600, 22px, 1.05): panel headers, sheet titles, secondary figure captions (28px for the lead figure), and the display-set pink action buttons (22px).
- **Lead** (400, 17 to 18px, relaxed): the paragraph under a headline, capped near 34rem.
- **Body** (400, 15px, 1.5): all running text and controls.
- **Label** (600, 13px): table column heads, status and phase marks, field labels (500).
- **Caption** (400, 12px): field hints and code citations.

Numbers that line up in columns use tabular figures.

### Named Rules
**The One Face Rule.** Every heading is Barlow Condensed 600 at letter-spacing 0; no heading is all caps, tracked, or preceded by a small label line.

**The Size Alone Rule.** Hierarchy is made by size and the face switch, never by colour, caps or numbering.

## Layout

Marketing pages sit in a 1280px column with 16px side gutters on phone and 32px from 640px. Sections breathe at 80px vertical (112px for the downloaded-pages section on wider screens). The landing hero is a 5:7 split at 1024px: headline and price line left, the lot drawing right, with the asphalt street band running the full width under it. On phone the order is headline, then the lot with the staked box, then the street.

The app is a two-column grid at 1024px: a 240px asphalt rail and the content. Below 1024px the rail becomes a top band: brand and Settings on one row, the nav tabs on a sideways-scrolling row under it. Pages own their own main column; chat runs full width.

Lists are boards with fixed columns, not card grids. Plans uses one white board with columns of 96px drawing, flexible job, 120px status, 120px date and 220px next action, ruled by 1px lines, 20px row sides and 16px row height padding; on phone the drawing spans the left and the rest stacks.

Touch screens get 44px targets everywhere (buttons, rail links, nav links) through a coarse-pointer rule; mouse keeps the compact 32 to 40px sizes.

## Elevation & Depth

The world is flat ground seen from above. Depth is tonal: white panels on ground, sod fields bounded by ink lines, the asphalt rail darker than everything. Shadows appear only on objects that sit on the ground as paper or a lifted sheet.

### Shadow Vocabulary
- **Staked form** (`box-shadow: 0 2px 8px rgb(22 32 44 / 0.12)`): the white job box inside the string, so it reads as a card set on the lot.
- **Printed page** (`box-shadow: 0 10px 30px rgb(22 32 44 / 0.14)`): the real downloaded pages shown on the landing.
- **Side sheet** (`box-shadow: -12px 0 32px -12px rgb(15 26 42 / 0.25)`): the right-hand sheet over a 45% asphalt scrim.
- **Focus halo** (`box-shadow: 0 0 0 3px var(--brand-soft)`): text fields on focus, with the border turning pink.

### Named Rules
**The Paper Only Rule.** Panels, rows and notices carry no shadow. Only a page, the staked form or a sheet lifts off the ground.

## Shapes

Small crisp corners, like cut lumber and printed sheets: 4px on buttons, inputs and rail links, 6px on notices, 8px on panels. The lot, the street, the house and the Plans board are square-cornered. Circles exist only as 8px status dots. Panels have no border; separation inside a surface is a single 1px rule. Drawn marks (flag, stake, string, brand checklist) are geometric SVG: a notched pennant flag on a 2px stake, a square stake with an ink edge, a 2px string.

## Components

### Buttons
Firm, plain, quick to press.
- **Shape:** gently squared (4px).
- **Primary:** brand fill, white Public Sans 600, 40px tall with 16px sides (32/40/44px for sm/md/lg). One per screen.
- **Primary display:** on the landing the primary action is set in Barlow Condensed 600 at 22px, 48px tall.
- **Hover / Focus / Press:** hover steps to brand-deep; focus is a 2px pink outline 2px off; press scales to 0.97 over 140ms; disabled drops to 45% opacity.
- **Secondary:** white with a 1px strong-rule border, ink text, ground on hover.
- **Quiet:** no fill, ink 2 text, ground on hover; used for Close and low actions.
- **Danger:** fail fill, only on the confirming click of a destructive action.

### Status and Phase Marks
Words in the text, not chips. A verdict or status is an 8px dot plus a 13px 600 label in the matching ink step. A permit phase is a drawn flag plus a word, each phase its own shape: solid pink flag Ready, ink flag with a white check Bought, open outline flag In progress, flag lowered to the stake foot Stopped.

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** surface on ground.
- **Shadow Strategy:** none (see Elevation).
- **Border:** none.
- **Internal Padding:** 20px sides; headers 56px tall with a 22px title left and an optional action right; empty states are a left-aligned 13px ink-2 line.
- **Notice:** 6px corners, 12px by 16px padding, sod-strip fill for info, fail-bg with fail-ink text for errors.

### Inputs / Fields
- **Style:** 40px tall, 1px input-edge border, white, 4px corners, 15px text, ink-3 placeholder; selects carry a drawn chevron.
- **Focus:** border turns brand with the 3px selection-pink halo, 150ms.
- **Disabled:** ground fill, ink-3 text.
- **Label:** 13px 500 ink above, 12px ink-3 hint below, 6px gaps. Checkboxes are ink-accented.

### Navigation
The app rail is asphalt, 240px. Rail links are 40px rows (44px on touch) with 4px corners and 15px 500 text in asphalt-ink; hover lifts to asphalt-2 and white; the current page sits on asphalt-3 in white with a small pink flag on a stake in front of the label. On desktop every row keeps the flag's space so labels align; on phone tabs show the flag only when active. The landing nav is plain text links (ink 2 and ink 600) at 44px height.

### Staked Box (signature)
A rectangle staked out on the lot: a 12px tan stake with an ink edge at each corner, a pink pennant flag on each, and a 2px pink string between the stake centres. The thing being staked (the job form on the landing) sits inside it on white. On first paint the string pulls taut over 900ms and the flags drop on 700ms later, staggered 120ms per corner; reduced motion shows the finished state.

### Side Sheet
A 440px right sheet on white over a 45% asphalt scrim, sliding in over 360ms on the shared ease. A 22px title, optional 13px ink-2 description, a quiet Close, and the form below.

### Site Plan
The drawn plan reuses the world: sod lot with an ink line, grey house, new shed in selection pink with a brand outline, new fence run as a dashed pink line (amber where it meets the street), setback distances in fail-ink. Labels stay sparse; no leader lines.

## Do's and Don'ts

### Do:
- **Do** put exactly one pink action on a screen, filled brand, hovering to brand-deep.
- **Do** set every heading in Barlow Condensed 600 at letter-spacing 0, and make hierarchy with size.
- **Do** tell status with a drawn flag or an 8px dot plus a word, so it never depends on colour alone.
- **Do** keep links ink with an underline at a 3px offset.
- **Do** use the one easing curve (cubic-bezier(0.22, 1, 0.36, 1)) for every transition, 140ms for presses, and switch all motion off under reduced motion.
- **Do** give touch screens 44px targets.
- **Do** keep panels white on ground with 8px corners, no border and no shadow.

### Don't:
- **Don't** use pills or chips: no rounded-full fills, rings or boxes around a status word.
- **Don't** put an eyebrow or kicker label above a heading.
- **Don't** set meta, dates or labels in a monospace face.
- **Don't** use negative letter-spacing anywhere.
- **Don't** tint with opacity: every fill is a solid token.
- **Don't** nest bordered boxes inside bordered boxes.
- **Don't** use gradients.
- **Don't** set labels in all caps.
- **Don't** end a title or heading with a period.
- **Don't** number sections decoratively.
- **Don't** use squircles or large radii; nothing past 8px.
- **Don't** over-detail diagrams: no leader lines naming every element on a plan or the lot.
- **Don't** repeat the same claim in a heading, its paragraph and its button.
- **Don't** use pink for links, hover states of non-primary controls, or decoration.
