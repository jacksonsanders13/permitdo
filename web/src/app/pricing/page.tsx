import Link from "next/link";
import { Brand } from "@/components/brand";
import { PlanCards } from "@/components/plan-cards";
import { buttonVariants } from "@/components/ui/button";
import { TRIAL_DAYS } from "@/domain/plans";

export const metadata = { title: "Pricing", description: "Plans for licensed contractors replacing impact windows and doors in Miami-Dade and Broward." };

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-ground text-ink">
      <nav className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-5 sm:px-8" aria-label="Main">
        <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand /></Link>
        <div className="flex items-center gap-1">
          <Link href="/login" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-ink-2 hover:text-ink">Sign in</Link>
          <Link href="/signup" className={buttonVariants({ intent: "secondary", size: "sm" })}>Create an account</Link>
        </div>
      </nav>
      <main className="mx-auto max-w-[1100px] px-4 pt-12 pb-24 sm:px-8">
        <h1 className="display text-center text-[40px] tracking-[-0.02em] sm:text-[52px]">Pricing</h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-ink-2">Start with {TRIAL_DAYS} days of Pro, free. No card needed to start.</p>
        <div className="mt-12">
          <PlanCards action={(p) => <Link href="/signup" className={buttonVariants({ intent: p.highlight ? "primary" : "secondary" }) + " w-full"}>Start free trial</Link>} />
        </div>
        <p className="mt-8 text-center text-xs text-ink-2">Prices in US dollars, billed monthly after the trial. Cancel anytime.</p>
      </main>
    </div>
  );
}
