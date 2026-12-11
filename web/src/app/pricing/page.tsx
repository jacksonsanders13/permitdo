import Link from "next/link";
import { Brand } from "@/components/brand";
import { PlanCards } from "@/components/plan-cards";
import { buttonVariants } from "@/components/ui/button";
import { PERMIT_PRICE } from "@/domain/plans";

export const metadata = { title: "Pricing", description: `$${PERMIT_PRICE} a permit, or Contractor Pro at $99 a month for up to 100. For contractors in Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County, NC.`, alternates: { canonical: "/pricing" } };

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-ground text-ink">
      <nav className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-5 sm:px-8" aria-label="Main">
        <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand /></Link>
        <div className="flex items-center gap-1">
          <Link href="/login" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-ink-2 hover:text-ink">Sign in</Link>
          <Link href="/onboarding" className={buttonVariants({ intent: "secondary", size: "sm" })}>Create an account</Link>
        </div>
      </nav>
      <main className="mx-auto max-w-[1100px] px-4 pt-12 pb-24 sm:px-8">
        <h1 className="display text-center text-[40px] sm:text-[52px]">Pricing</h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-ink-2">Fill in and check as many permits as you like for free. You pay when you download a finished one.</p>
        <div className="mt-12">
          <PlanCards className="mx-auto"
            action={(p) => (
              <Link href="/onboarding" className={buttonVariants({ intent: p.highlight ? "primary" : "secondary" }) + " w-full"}>
                {p.highlight ? "Start with Contractor Pro" : "Start free"}
              </Link>
            )}
          />
        </div>
        <p className="mt-8 text-center text-xs text-ink-2">Prices in US dollars. Contractor Pro is billed monthly; cancel anytime.</p>
      </main>
    </div>
  );
}
