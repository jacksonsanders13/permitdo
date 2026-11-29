import Link from "next/link";
import { Brand } from "@/components/brand";
import { DrawOnView } from "@/components/landing/draw-on-view";
import { HouseStory } from "@/components/landing/house-story";
import { StartForm } from "@/components/landing/start-form";
import { PlanElevation } from "@/components/landing/plan-elevation";
import { ProductPreview } from "@/components/landing/product-preview";
import { VerdictBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { Outcome } from "@/domain/rules/types";

/*
 * Landing page. Direction (frontend-design + unslop, impeccable critique and overdrive, 2026-11-29):
 *  Product   PermitDo checks every window and door on a South Florida replacement permit against its NOA.
 *  Character exact, plain-spoken, sturdy, and on this page impressive: the owner wants contractors to
 *            think "wow, this is a cool professional website".
 *  World     night-blue job site and the architect's plan sheet: navy ground, white stucco, ink tags.
 *  Moment    one: a real-time 3D house that builds itself as you scroll, gets checked by a scan beam,
 *            shows W2 failing (−70 psf vs −72) and then fixed (components/landing/house-story.tsx).
 *  Findings sell, features don't: each check is shown with the words PermitDo uses when it fails.
 *  Signature window marks as plan-sheet tags, pinned to the 3D openings.
 * Every claim on this page is something the product does today. No invented stats or testimonials.
 */
export const metadata = {
  title: { absolute: "PermitDo: check every window against its NOA before you file" },
  description: "For licensed contractors replacing impact windows and doors in Miami-Dade and Broward.",
};

/** Each check with the exact finding PermitDo shows when it doesn't pass (lib/messages.ts). */
const checks: { group: string; items: { check: string; outcome: Outcome; finding: string }[] }[] = [
  {
    group: "Every window and door",
    items: [
      { check: "Matched to a row of its NOA's design pressure table", outcome: "fail", finding: "No product approval row assigned" },
      { check: "Rated positive pressure meets your wind calc", outcome: "fail", finding: "Positive pressure: rated +50 psf is below required +55 psf" },
      { check: "Rated negative pressure meets your wind calc", outcome: "fail", finding: "Negative pressure: rated −70 psf is below required −72 psf" },
      { check: "Each unit fits the approval's maximum size", outcome: "fail", finding: "38×80 in per unit exceeds the approval's 37×74 in" },
      { check: "Mulled units: the mullion is covered", outcome: "engineer", finding: "Mullion not covered by this approval. Needs a licensed engineer's letter." },
    ],
  },
  {
    group: "Every product approval",
    items: [
      { check: "Not expired on the day you check", outcome: "fail", finding: "Approval expired Sep 30, 2026" },
      { check: "Approved for the High-Velocity Hurricane Zone", outcome: "fail", finding: "Not approved for the High-Velocity Hurricane Zone" },
      { check: "Approved under the current Florida Building Code", outcome: "warn", finding: "Approved under the 2020 Florida Building Code (current is 2023)" },
    ],
  },
  {
    group: "Every permit package",
    items: [
      { check: "Your contractor license is active and verified with DBPR", outcome: "fail", finding: "Contractor license expired Mar 1, 2026" },
      { check: "Liability insurance is current", outcome: "fail", finding: "General liability insurance expired Jan 15, 2026" },
      { check: "The signed contract is confirmed", outcome: "fail", finding: "No signed contract confirmed for this job" },
    ],
  },
];

const sectionTitle = "display text-[32px] tracking-[-0.01em] text-balance sm:text-[44px] sm:tracking-[-0.02em]";
/** The ink drawing re-coloured for the navy ground. */
const onNight = { ["--ink" as string]: "#e6ebf2", ["--ink-3" as string]: "#8b97a8", ["--surface" as string]: "#0b1422" };

export default function LandingPage() {
  return (
    <div className="bg-night text-white">
      <nav className="relative z-20 mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-5 sm:px-8" aria-label="Main">
        <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand inverted /></Link>
        <div className="hidden items-center gap-1 text-[15px] md:flex">
          <a href="#how-steps" className="flex h-11 items-center rounded-lg px-3 text-rail-ink transition-colors hover:text-white">How it works</a>
          <a href="#checks" className="flex h-11 items-center rounded-lg px-3 text-rail-ink transition-colors hover:text-white">What it checks</a>
          <Link href="/pricing" className="flex h-11 items-center rounded-lg px-3 text-rail-ink transition-colors hover:text-white">Pricing</Link>
        </div>
        <div className="flex items-center gap-1">
          <Link href="/login" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-rail-ink transition-colors hover:text-white">Sign in</Link>
          {/* Secondary: the hero's input owns the one primary on this screen. */}
          <Link href="/signup" className={buttonVariants({ intent: "secondary", size: "sm" })}>Create an account</Link>
        </div>
      </nav>

      {/* ---------------------------------------------------------------- the moment: the house builds itself, gets checked, gets fixed */}
      <HouseStory />

      {/* ---------------------------------------------------------------- the same answer, as the app shows it */}
      <section className="mx-auto max-w-[1000px] px-4 pt-24 pb-28 sm:px-8" aria-labelledby="answer-title">
        <h2 id="answer-title" className={`${sectionTitle} text-center`}>The same answer, on your job page</h2>
        <div className="mt-10">
          <ProductPreview />
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-center text-[17px] leading-relaxed text-pretty text-rail-ink">
          Every result comes from fixed rules and the numbers you entered, so the same job always gets the same answer. You approve everything before it&apos;s filed.
        </p>
      </section>

      {/* ---------------------------------------------------------------- the details, on a light band */}
      <div className="rounded-t-[32px] bg-ground pb-28 text-ink sm:rounded-t-[48px]">
        <section className="mx-auto max-w-[1200px] px-4 pt-20 sm:px-8 sm:pt-24">
          <div className="grid gap-8 rounded-3xl bg-rail px-6 py-12 text-white sm:px-12 lg:grid-cols-3">
            <h2 className={`${sectionTitle} lg:col-span-3`}>You stay the applicant</h2>
            {[
              ["You approve every submission", "Only the license holder can approve a permit package. Office staff can prepare everything else."],
              ["Engineering goes to an engineer", "Anything outside the approval's own tables, like an uncovered mullion, is flagged for a licensed engineer's letter"],
              ["Your jobs stay yours", "Each company's jobs, documents and results are walled off from every other company's"],
            ].map(([t, b]) => (
              <div key={t}>
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-2 text-pretty text-rail-ink">{b}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="checks" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 pt-28 sm:px-8">
          <h2 className={sectionTitle}>What it checks</h2>
          <p className="mt-3 max-w-xl text-pretty text-ink-2">The same things plans reviewers look for, and the words PermitDo uses when one doesn&apos;t pass</p>
          {/* A ruled schedule, like a plan sheet's, not a card on the light band. */}
          <div className="mt-10 flex flex-col gap-10">
            {checks.map((c) => (
              <div key={c.group}>
                <h3 className="text-lg font-semibold">{c.group}</h3>
                <ul className="mt-3 divide-y divide-line-strong border-y border-line-strong">
                  {c.items.map((item) => (
                    <li key={item.check} className="grid gap-2 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-8">
                      <span className="text-[15px] leading-snug">{item.check}</span>
                      <span className="flex items-start gap-3 text-sm leading-snug text-ink-2">
                        <span className="mt-px w-[5.5rem] shrink-0"><VerdictBadge outcome={item.outcome} /></span>
                        {item.finding}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* ---------------------------------------------------------------- closing: the same house, fixed (bookend to the hero) */}
      <section className="bg-night">
        <div className="mx-auto max-w-[1200px] px-4 pt-28 text-center sm:px-8">
          <h2 className="display mx-auto max-w-2xl text-[36px] tracking-[-0.01em] text-balance sm:text-[56px] sm:tracking-[-0.02em]">Fix it on the plans, not after the city sends it back</h2>
          {/* the hero's one input again, instead of a generic sign-up pair */}
          <div className="mt-9 text-left">
            <StartForm id="start-address-end" />
          </div>
        </div>
        <DrawOnView className="mx-auto mt-14 max-w-[1100px] sm:mt-16 sm:px-8" style={onNight}>
          <PlanElevation resolved />
        </DrawOnView>
      </section>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-rail-ink sm:px-8">
          <Brand inverted />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/pricing" className="hover:text-white">Pricing</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <span>© 2026 PermitDo</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
