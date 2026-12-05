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

      <section className="mx-auto max-w-[1200px] px-4 pt-16 pb-20 text-center sm:px-8 sm:pt-24">
        <h1 className="display mx-auto max-w-3xl text-[44px] leading-[1.02] text-balance sm:text-[68px]">Tell it the job, get the permit</h1>
        <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-pretty text-rail-ink sm:text-lg">
          Say the address and what you&apos;re building. PermitDo pulls the lot, checks the town&apos;s rules, draws the site plan and fills in the application.
        </p>
        <div className="mt-10 text-left">
          <StartForm />
        </div>
        <p className="mt-6 text-sm text-rail-ink">Fences and sheds in Raleigh, NC. The rest of Wake County is next</p>
      </section>

      {/* the moment: what comes back */}
      <section className="mx-auto max-w-[1100px] px-4 pb-24 sm:px-8" aria-labelledby="demo-title">
        <h2 id="demo-title" className="sr-only">An example</h2>
        <div className="rounded-3xl bg-ground p-4 text-ink sm:p-8">
          <div className="ml-auto w-fit max-w-[85%] rounded-2xl bg-ink px-4 py-2.5 text-[15px] text-white">10 by 12 shed in the back left corner, 10 feet tall (a sample lot)</div>
          <p className="mt-5 text-[15px] text-ink">Here&apos;s where it goes. Everything checks out.</p>
          <div className="mt-3 grid gap-6 rounded-2xl bg-surface p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-6">
            <SitePlan model={demo.model} className="h-auto w-full" />
            <ul className="flex flex-col gap-2 self-center text-sm">
              {demo.findings.map((f) => (
                <li key={f.message} className="flex gap-2">
                  <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-pass" />
                  <span>
                    {f.message}
                    <span className="block text-xs text-ink-3">{f.cite}</span>
                  </span>
                </li>
              ))}
              <li className="mt-2 text-ink-2">Then: the site plan to scale and Raleigh&apos;s application filled in, ready to sign and file</li>
            </ul>
          </div>
        </div>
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
