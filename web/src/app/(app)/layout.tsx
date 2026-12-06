import Link from "next/link";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { NavLink } from "@/components/nav-link";
import { requireCompany } from "@/lib/company";

// Every page here is per-user (session-dependent), so instant prerendered navigation can't apply.
// This is the documented opt-out from that validation; pages still stream behind loading.tsx.
export const instant = false;

async function CompanyName() {
  const { companyName } = await requireCompany();
  return <div className="min-w-0 truncate text-sm font-semibold text-white">{companyName}</div>;
}

/** Only when it matters: a failed Contractor Pro payment. Nothing ever locks a company out. */
async function PlanBanner() {
  const { supabase, companyId } = await requireCompany();
  const { data: c } = await supabase.from("companies").select("plan, plan_status").eq("id", companyId).single();
  const text = c?.plan === "contractor_pro" && c.plan_status === "past_due" ? "Your last Contractor Pro payment didn't go through. Update your card to keep your plan." : null;
  if (!text) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">
      <span>{text}</span>
      <Link href="/billing" className="font-semibold text-brand-deep underline underline-offset-2">Go to billing</Link>
    </div>
  );
}

// Settings sits where sign-out used to (phone: top right; desktop: under the company name). Sign out
// itself lives in Settings. Same rail control style as the nav links.
const settingsCls = "press flex h-9 pointer-coarse:h-11 items-center gap-2 rounded-lg px-3 text-[15px] text-rail-ink transition-colors hover:bg-rail-hover hover:text-white";

function Gear() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="bg-rail lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        {/* Phone: brand + sign out on one row, nav tabs on the next. Desktop: a vertical rail. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3 pb-2 lg:block lg:px-5 lg:py-6">
          <Link href="/permits" aria-label="PermitDo permits"><Brand inverted /></Link>
          <Link href="/settings" className={`${settingsCls} lg:hidden`}><Gear />Settings</Link>
          {/* Phone: one row that scrolls sideways if it has to; desktop: a column. */}
          <nav className="-mx-1 flex w-full items-center gap-1 overflow-x-auto whitespace-nowrap lg:mx-0 lg:mt-8 lg:flex-col lg:items-stretch lg:overflow-visible" aria-label="Main">
            {/* NavLink reads the URL (usePathname), so it needs a Suspense boundary under Cache Components */}
            <Suspense fallback={<span className="h-9" />}>
              <NavLink href="/permits">Permits</NavLink>
              <NavLink href="/plans">Plans</NavLink>
              <NavLink href="/usage">Usage</NavLink>
              <NavLink href="/billing">Billing</NavLink>
            </Suspense>
          </nav>
        </div>
        <div className="hidden px-5 py-4 lg:mt-auto lg:block">
          <Suspense fallback={<div className="h-9" />}>
            <CompanyName />
          </Suspense>
          <Link href="/settings" className={`${settingsCls} mt-2 -mx-3`}><Gear />Settings</Link>
        </div>
      </aside>
      {/* Chat pages (data-chat) take the full width on desktop: their list sits against the rail. */}
      <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8 lg:py-10 lg:has-[[data-chat]]:max-w-none lg:has-[[data-chat]]:p-0">
        <Suspense fallback={null}>
          <PlanBanner />
        </Suspense>
        {children}
      </main>
    </div>
  );
}
