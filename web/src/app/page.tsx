import Link from "next/link";
import { Brand } from "@/components/brand";
import { ProductPreview } from "@/components/landing/product-preview";
import { PlanElevation } from "@/components/landing/plan-elevation";
import { StartForm } from "@/components/landing/start-form";
import { MarkTag } from "@/components/mark-tag";
import { VerdictBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { Outcome } from "@/domain/rules/types";

/*
 * Landing page. Direction (frontend-design + unslop, then impeccable critique 2026-11-29):
 *  Product   PermitDo checks every window and door on a South Florida replacement permit against its NOA.
 *  Character exact, plain-spoken, sturdy; warm and welcoming here ("Lovable-esque", owner's brief).
 *  World     the architect's plan sheet: black ink on white, opening tags, dimension strings.
 *  Moment    a plan-sheet elevation with one red revision cloud around the failing window, then the
 *            product's answer for it, and at the end the same house with the cloud gone (bookend).
 *  Findings sell, features don't: each check is shown with the words PermitDo uses when it fails.
 *  Signature window marks as plan-sheet tags.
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
      { check: "Mulled units: the mullion is covered", outcome: "engineer", finding: "Mullion not covered by this approval. Needs a licensed engineer's letter" },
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

const steps = [
  {
    title: "Add the NOA",
    body: "Enter the Miami-Dade NOA or Florida Product Approval, and the row of its table your product uses",
    visual: (
      <div className="rounded-xl border border-line bg-surface px-4 py-3 text-xs">
        <div className="text-sm font-semibold">NOA 24-0312.05</div>
        <div className="num text-ink-2">Table 1: up to 53 × 74 in, rated +70 / −70 psf</div>
      </div>
    ),
  },
  {
    title: "Add the windows and doors",
    body: "Use the marks from your plans and the pressures from your wind calc. Sizes like 37 1/2 work as written",
    visual: (
      <div className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
        <MarkTag mark="W2" />
        <span className="num text-ink-2">37 1/2 × 63 in, required −72 psf</span>
      </div>
    ),
  },
  {
    title: "Run checks",
    body: "See what passes, what fails and what needs an engineer, with what to do about each one",
    visual: (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3">
        <VerdictBadge outcome="pass" />
        <VerdictBadge outcome="fail" />
        <VerdictBadge outcome="engineer" />
      </div>
    ),
  },
];

const sectionTitle = "display text-[32px] tracking-[-0.01em] text-balance sm:text-[40px] sm:tracking-[-0.02em]";

export default function LandingPage() {
  return (
    <div className="bg-ground text-ink">
      {/* ---------------------------------------------------------------- hero: headline, one input, then the plan-sheet elevation */}
      <header className="overflow-hidden border-b border-line bg-surface">
        <nav className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-5 sm:px-8" aria-label="Main">
          <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand /></Link>
          <div className="hidden items-center gap-1 text-[15px] md:flex">
            <a href="#how" className="flex h-11 items-center rounded-lg px-3 text-ink-2 transition-colors hover:text-ink">How it works</a>
            <a href="#checks" className="flex h-11 items-center rounded-lg px-3 text-ink-2 transition-colors hover:text-ink">What it checks</a>
          </div>
          <div className="flex items-center gap-1">
            <Link href="/login" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-ink-2 transition-colors hover:text-ink">Sign in</Link>
            {/* Secondary: the hero's input owns the one primary on this screen. */}
            <Link href="/signup" className={buttonVariants({ intent: "secondary", size: "sm" })}>Create an account</Link>
          </div>
        </nav>

        <div className="mx-auto max-w-[1200px] px-4 pt-16 text-center sm:px-8 sm:pt-20">
          <h1 className="display mx-auto max-w-4xl text-[40px] leading-[1.04] tracking-[-0.02em] text-balance sm:text-[64px] sm:tracking-[-0.03em]">
            Check every window against its NOA before the city does
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-pretty text-ink-2 sm:text-lg">
            PermitDo checks each window and door against its product approval and tells you what to fix before you file. For licensed contractors in Miami-Dade and Broward
          </p>
          <div className="mt-9">
            <StartForm />
          </div>
        </div>
        <div className="mx-auto mt-14 max-w-[1100px] sm:mt-16 sm:px-8">
          <PlanElevation />
        </div>
      </header>

      {/* ---------------------------------------------------------------- the product's answer for that house */}
      <section className="mx-auto max-w-[1000px] px-4 pt-20 sm:px-8" aria-label="What a checked job looks like">
        <ProductPreview />
        <p className="mx-auto mt-6 max-w-2xl text-center text-[17px] leading-relaxed text-pretty text-ink">
          Every result comes from fixed rules and the numbers you entered, so the same job always gets the same answer. You approve everything before it&apos;s filed
        </p>
      </section>

      {/* ---------------------------------------------------------------- how it works: one strip, steps joined by a line */}
      <section id="how" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 pt-28 sm:px-8">
        <h2 className={sectionTitle}>How it works</h2>
        <ol className="relative mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
          {/* the line that joins the steps (it's a sequence) */}
          <span aria-hidden="true" className="absolute top-4 left-4 hidden h-px w-[calc(100%-2rem)] bg-line-strong md:block" />
          <span aria-hidden="true" className="absolute top-4 bottom-4 left-4 w-px bg-line-strong md:hidden" />
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-4 md:flex-col">
              <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full border border-line-strong bg-ground text-sm font-semibold text-ink">{i + 1}</span>
              <div className="flex min-w-0 flex-col gap-4">
                <div>
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1 max-w-sm text-pretty text-ink-2">{s.body}</p>
                </div>
                {s.visual}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------------------------------------------------------------- you stay in charge (the license holder's first question) */}
      <section className="mx-auto max-w-[1200px] px-4 pt-28 sm:px-8">
        <div className="grid gap-8 rounded-3xl bg-rail px-6 py-12 text-white sm:px-12 lg:grid-cols-3">
          <h2 className={`${sectionTitle} lg:col-span-3`}>You stay the applicant</h2>
          {[
            ["You approve every submission", "Only the license holder can approve a permit package. Office staff can prepare everything else"],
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

      {/* ---------------------------------------------------------------- what it checks: each check with what it says when it fails */}
      <section id="checks" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 pt-28 sm:px-8">
        <h2 className={sectionTitle}>What it checks</h2>
        <p className="mt-3 max-w-xl text-pretty text-ink-2">The same things plans reviewers look for, and the words PermitDo uses when one doesn&apos;t pass</p>
        <div className="mt-8 overflow-hidden rounded-2xl border border-line bg-surface">
          {checks.map((c) => (
            <div key={c.group} className="border-t border-line first:border-t-0">
              <h3 className="bg-ground/60 px-6 py-3 text-sm font-semibold sm:px-8">{c.group}</h3>
              <ul className="divide-y divide-line border-t border-line">
                {c.items.map((item) => (
                  <li key={item.check} className="grid gap-2 px-6 py-4 sm:px-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-8">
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

      {/* ---------------------------------------------------------------- closing: the same house, fixed (bookend to the hero) */}
      <section className="mt-28 border-t border-line bg-surface">
        <div className="mx-auto max-w-[1200px] px-4 pt-24 text-center sm:px-8">
          <h2 className="display mx-auto max-w-2xl text-[32px] tracking-[-0.01em] text-balance sm:text-[48px] sm:tracking-[-0.02em]">Fix it on the plans, not after the city sends it back</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className={buttonVariants({ size: "lg" })}>Create an account</Link>
            <Link href="/login" className={buttonVariants({ intent: "secondary", size: "lg" })}>Sign in</Link>
          </div>
        </div>
        <div className="mx-auto mt-14 max-w-[1100px] sm:mt-16 sm:px-8">
          <PlanElevation resolved />
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-ink-2 sm:px-8">
          <Brand />
          <span>© 2026 PermitDo</span>
        </div>
      </footer>
    </div>
  );
}
