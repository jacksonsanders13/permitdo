import Link from "next/link";
import { Brand } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";
import { FILING_PRICE } from "@/domain/service";

export const metadata = { title: "Pricing", description: `$${FILING_PRICE} for each permit we file, paid after it's filed. No monthly plan. For contractors in Wake County, NC.`, alternates: { canonical: "/pricing" } };

const INCLUDED = ["The application, filled out", "The site plan, for fences and sheds", "Filing it with the town or county", "Answering the permit office", "Fixing and resending it if they want changes", "Scheduling the inspection"];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-ground text-ink">
      <nav className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-5 sm:px-8" aria-label="Main">
        <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand /></Link>
        <Link href="/login" className="flex h-11 items-center px-3 text-[15px] font-semibold text-ink hover:text-ink-2">Sign in</Link>
      </nav>
      <main className="mx-auto grid max-w-[1280px] gap-12 px-4 pt-12 pb-24 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:pt-20">
        <div>
          <h1 className="display text-[56px] leading-[0.95] text-balance sm:text-[80px]">${FILING_PRICE} a permit</h1>
          <p className="mt-6 max-w-[34rem] text-[18px] leading-relaxed text-ink-2">You pay after we file it. There&apos;s no monthly plan and nothing to pay to sign up.</p>
          <Link href="/onboarding" className={buttonVariants({ size: "lg" }) + " mt-8"}>Set up my company</Link>
        </div>
        <div>
          <h2 className="display text-[28px]">What you get</h2>
          <ul className="mt-4 flex flex-col text-[17px]">
            {INCLUDED.map((x) => <li key={x} className="border-t border-line-strong py-3.5">{x}</li>)}
          </ul>
          <h2 className="display mt-10 text-[28px]">What&apos;s separate</h2>
          <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">The town&apos;s own permit fee, which goes to the town. We tell you what it is before we file. If a job needs a survey or an engineer&apos;s drawing, you pay whoever does that.</p>
        </div>
      </main>
    </div>
  );
}
