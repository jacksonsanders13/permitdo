import Link from "next/link";
import { Brand } from "@/components/brand";
import { ProductPreview } from "@/components/landing/product-preview";
import { SkyLight, Skyline, skyBackground } from "@/components/landing/sky";
import { StartForm } from "@/components/landing/start-form";
import { MarkTag } from "@/components/mark-tag";
import { VerdictBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/*
 * Landing page. Direction (frontend-design + unslop):
 *  Product   PermitDo checks every window and door on a South Florida replacement permit against its NOA.
 *  Character exact, plain-spoken, sturdy; warm and welcoming here ("Lovable-esque", owner's brief).
 *  World     a Florida dawn over low houses and palms; plan sheets and NOA tables.
 *  Moment    the real job page rising out of the sky scene: windows drawn to scale, one failing.
 *  Signature window marks as plan-sheet tags.
 * Every claim on this page is something the product does today. No invented stats or testimonials.
 */
export const metadata = {
  title: { absolute: "PermitDo: check every window against its NOA before you file" },
  description: "For licensed contractors replacing impact windows and doors in Miami-Dade and Broward.",
};

const checks: { group: string; items: string[] }[] = [
  {
    group: "Every window and door",
    items: [
      "Matched to a row of its NOA's design pressure table",
      "Rated positive pressure meets what your wind calc requires",
      "Rated negative pressure meets what your wind calc requires",
      "Each unit fits the approval's maximum size",
      "Mulled units: the mullion is covered, or it goes to an engineer",
    ],
  },
  {
    group: "Every product approval",
    items: ["Not expired on the day you check", "Approved for the High-Velocity Hurricane Zone", "Approved under the current Florida Building Code"],
  },
  {
    group: "Every permit package",
    items: ["Your contractor license is active and verified with DBPR", "Liability insurance is current", "The signed contract is confirmed"],
  },
];

const steps = [
  {
    title: "Add the NOA",
    body: "Enter the Miami-Dade NOA or Florida Product Approval and the row of its table your product uses",
    visual: (
      <div className="rounded-xl bg-ground px-4 py-3 text-xs">
        <div className="text-sm font-semibold">NOA 24-0312.05</div>
        <div className="num text-ink-2">Table 1: up to 53 × 74 in, rated +70 / −70 psf</div>
      </div>
    ),
  },
  {
    title: "Add the windows and doors",
    body: "Use the marks from your plans and the required pressures from your wind calc. Sizes like 37 1/2 are fine",
    visual: (
      <div className="flex items-center gap-3 rounded-xl bg-ground px-4 py-3 text-sm">
        <MarkTag mark="W2" />
        <span className="num text-ink-2">37 1/2 × 63 in, required −72 psf</span>
      </div>
    ),
  },
  {
    title: "Run checks",
    body: "See what passes, what fails and what needs an engineer, with what to do about each one",
    visual: (
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-ground px-4 py-3">
        <VerdictBadge outcome="pass" />
        <VerdictBadge outcome="fail" />
        <VerdictBadge outcome="engineer" />
      </div>
    ),
  },
];

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-brand" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export default function LandingPage() {
  return (
    <div className="bg-ground text-ink">
      {/* ---------------------------------------------------------------- hero: the dawn scene with the product rising from it */}
      <header className="relative isolate overflow-hidden" style={{ background: skyBackground }}>
        <SkyLight />
        <Skyline />
        <nav className="relative mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-5 sm:px-8" aria-label="Main">
          <Link href="/" aria-label="PermitDo home"><Brand /></Link>
          <div className="hidden items-center gap-1 text-[15px] md:flex">
            <a href="#how" className="rounded-lg px-3 py-2 text-ink-2 transition-colors hover:text-ink">How it works</a>
            <a href="#checks" className="rounded-lg px-3 py-2 text-ink-2 transition-colors hover:text-ink">What it checks</a>
          </div>
          <div className="flex items-center gap-1">
            <Link href="/login" className="rounded-lg px-3 py-2 text-[15px] text-ink-2 transition-colors hover:text-ink">Sign in</Link>
            <Link href="/signup" className={buttonVariants({ size: "sm" })}>Create an account</Link>
          </div>
        </nav>

        <div className="relative mx-auto max-w-[1200px] px-4 pt-16 pb-44 text-center sm:px-8 sm:pt-24 sm:pb-64">
          <h1 className="display mx-auto max-w-4xl text-[40px] leading-[1.04] tracking-[-0.02em] sm:text-[64px] sm:tracking-[-0.03em]">
            Check every window against its NOA before the city does
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-ink-2 sm:text-lg">
            For licensed contractors replacing impact windows and doors in Miami-Dade and Broward. PermitDo compares each opening&apos;s size and wind pressure with its product approval and tells you what to fix before you file
          </p>
          <div className="mt-9">
            <StartForm />
          </div>
        </div>
      </header>

      {/* the product, rising over the bottom edge of the scene */}
      <section className="relative mx-auto -mt-28 max-w-[1000px] px-4 sm:-mt-44 sm:px-8" aria-label="What a checked job looks like">
        <ProductPreview />
        <p className="mt-3 text-center text-xs text-ink-3">Example job with sample data</p>
      </section>

      {/* ---------------------------------------------------------------- how it works */}
      <section id="how" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 pt-28 sm:px-8">
        <h2 className="display text-[32px] tracking-[-0.01em] sm:text-[40px] sm:tracking-[-0.02em]">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
              <span className="grid size-8 place-items-center rounded-full bg-brand-tint text-sm font-semibold text-brand-deep">{i + 1}</span>
              <div>
                <h3 className="text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-ink-2">{s.body}</p>
              </div>
              <div className="mt-auto">{s.visual}</div>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------------------------------------------------------------- what it checks */}
      <section id="checks" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 pt-28 sm:px-8">
        <div className="flex flex-col gap-8">
          <div>
            <h2 className="display text-[32px] tracking-[-0.01em] sm:text-[40px] sm:tracking-[-0.02em]">What it checks</h2>
            <p className="mt-3 max-w-xl text-ink-2">The same things plans reviewers look for, checked by fixed rules, so the same job always gets the same answer</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {checks.map((c) => (
              <div key={c.group} className="rounded-2xl border border-line bg-surface p-6">
                <h3 className="font-semibold">{c.group}</h3>
                <ul className="mt-4 flex flex-col gap-3">
                  {c.items.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm leading-snug text-ink-2">
                      <Check />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- you stay in charge */}
      <section className="mx-auto max-w-[1200px] px-4 pt-28 sm:px-8">
        <div className="grid gap-8 rounded-3xl bg-rail px-6 py-12 text-white sm:px-12 lg:grid-cols-3">
          <h2 className="display text-[32px] tracking-[-0.01em] sm:text-[40px] sm:tracking-[-0.02em] lg:col-span-3">You stay the applicant</h2>
          {[
            ["You approve every submission", "Only the license holder can approve a permit package. Office staff can prepare everything else"],
            ["Engineering goes to an engineer", "Anything outside the approval's own tables, like an uncovered mullion, is flagged for a licensed engineer's letter"],
            ["Your jobs stay yours", "Each company's jobs, documents and results are walled off from every other company"],
          ].map(([t, b]) => (
            <div key={t}>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-2 text-rail-ink">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- closing call to action */}
      <section className="mx-auto max-w-[1200px] px-4 py-28 text-center sm:px-8">
        <h2 className="display mx-auto max-w-2xl text-[32px] tracking-[-0.01em] sm:text-[48px] sm:tracking-[-0.02em]">Check your next permit before you file it</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className={buttonVariants({ size: "lg" })}>Create an account</Link>
          <Link href="/login" className={cn(buttonVariants({ intent: "secondary", size: "lg" }))}>Sign in</Link>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-ink-2 sm:px-8">
          <Brand />
          <span>Impact window and door permits for Miami-Dade and Broward</span>
          <span>© 2026 PermitDo</span>
        </div>
      </footer>
    </div>
  );
}
