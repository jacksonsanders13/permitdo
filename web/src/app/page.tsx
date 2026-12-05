import Link from "next/link";
import { Brand } from "@/components/brand";
import { StartForm } from "@/components/landing/start-form";
import { SitePlan } from "@/components/site-plan";
import { buttonVariants } from "@/components/ui/button";
import { samplePlan } from "@/components/sample-plan";

/*
 * Landing page. Direction:
 *  Product   Tell PermitDo the job ("10 by 12 shed at 1518 Fayetteville St"); it pulls the lot, checks the
 *            town's rules and makes the permit paperwork. Raleigh first, the rest of Wake County next.
 *  Shape     one box, like a prompt, that starts the work (owner's call, 2026-12-05).
 *  Moment    a real site plan, placed and checked by the same code the app runs.
 * Every claim on this page is something the product does today.
 */
export const metadata = {
  title: { absolute: "PermitDo: tell it the job, get the permit" },
  description: "Say the address and what you're building. PermitDo checks the lot against the town's rules, draws the site plan and fills in the application. Raleigh, NC.",
};

export default function LandingPage() {
  const s = samplePlan();
  const demo = { model: s.model, findings: s.findings.filter((f) => f.level === "pass").slice(0, 4) };
  return (
    <div className="bg-night text-white">
      <nav className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-5 sm:px-8" aria-label="Main">
        <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand inverted /></Link>
        <div className="flex items-center gap-1">
          <Link href="/pricing" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-rail-ink hover:text-white">Pricing</Link>
          <Link href="/login" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-rail-ink hover:text-white">Sign in</Link>
        </div>
      </nav>

      {/* hero: the box on the left, what comes back on the right */}
      <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 pt-12 pb-24 sm:px-8 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-16">
        <div>
          <h1 className="display max-w-xl text-[44px] leading-[1.02] text-balance sm:text-[60px]">Tell it the job, get the permit</h1>
          <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-pretty text-rail-ink">
            Say the address and what you&apos;re building. PermitDo pulls the lot, checks the town&apos;s rules, draws the site plan and fills in the application.
          </p>
          <div className="mt-8">
            <StartForm />
          </div>
          <p className="mt-8 text-sm text-rail-ink">Fences and sheds in Raleigh, NC. The rest of Wake County is next</p>
        </div>

        <figure className="rounded-2xl bg-surface p-5 text-ink sm:p-6" aria-labelledby="demo-title">
          <figcaption id="demo-title" className="text-sm text-ink-2">Sample lot: 10 by 12 shed in the back left corner, 10 ft tall</figcaption>
          <SitePlan model={demo.model} className="mx-auto mt-4 h-auto max-h-[440px] w-full" />
          <ul className="mt-5 flex flex-col gap-3 border-t border-line pt-5 text-sm">
            {demo.findings.map((f) => (
              <li key={f.message} className="flex gap-2">
                <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-pass" />
                <span>
                  {f.message}
                  <span className="block text-xs text-ink-2">{f.cite}</span>
                </span>
              </li>
            ))}
          </ul>
        </figure>
      </section>

      <section className="mx-auto grid max-w-[1200px] gap-10 px-4 pb-28 sm:px-8 md:grid-cols-3">
        {[
          ["It finds the lot", "Lot lines, owner, zoning and the house come from Wake County and City of Raleigh records, from just the address"],
          ["It checks the rules", "Setbacks, size limits, fence heights and historic districts, each with the section of the city's code it comes from"],
          ["You stay in charge", "You see the plan before anything's made, change it by saying so, and sign and file it yourself"],
        ].map(([t, b]) => (
          <div key={t}>
            <h3 className="text-lg font-semibold">{t}</h3>
            <p className="mt-2 text-pretty text-rail-ink">{b}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-[1200px] px-4 pb-28 text-center sm:px-8">
        <h2 className="display text-[32px] text-balance sm:text-[44px]">$39 a permit, or $99 a month for up to 100</h2>
        <p className="mt-3 text-rail-ink">Free until you download a finished permit</p>
        <Link href="/pricing" className={`${buttonVariants({ intent: "secondary" })} mt-6`}>See pricing</Link>
      </section>

      <footer className="border-t border-rail-active">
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
