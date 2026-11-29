import Link from "next/link";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { NavLink } from "@/components/nav-link";
import { requireCompany } from "@/lib/company";

// Every page here is per-user (session-dependent), so instant prerendered navigation can't apply.
// This is the documented opt-out from that validation; pages still stream behind loading.tsx.
export const instant = false;

async function CompanyName() {
  const { companyName, role } = await requireCompany();
  return (
    <div className="min-w-0">
      <div className="truncate text-sm font-semibold text-white">{companyName}</div>
      <div className="text-xs text-rail-ink">{role === "qualifier" ? "License holder" : "Office staff"}</div>
    </div>
  );
}

// One sign-out style for phone and desktop: the same rail control as the nav links.
const signOutCls = "press flex h-9 pointer-coarse:h-11 items-center rounded-lg px-3 text-[15px] text-rail-ink hover:bg-white/5 hover:text-white";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="bg-rail lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        {/* Phone: brand + sign out on one row, nav tabs on the next. Desktop: a vertical rail. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3 pb-2 lg:block lg:px-5 lg:py-6">
          <Link href="/jobs" aria-label="PermitDo jobs"><Brand inverted /></Link>
          <form action="/auth/signout" method="post" className="lg:hidden">
            <button className={signOutCls}>Sign out</button>
          </form>
          <nav className="-mx-1 flex w-full items-center gap-1 lg:mx-0 lg:mt-8 lg:flex-col lg:items-stretch" aria-label="Main">
            {/* NavLink reads the URL (usePathname), so it needs a Suspense boundary under Cache Components */}
            <Suspense fallback={<span className="h-9" />}>
              <NavLink href="/jobs">Jobs</NavLink>
              <NavLink href="/settings">License &amp; insurance</NavLink>
            </Suspense>
          </nav>
        </div>
        <div className="hidden border-t border-white/10 px-5 py-4 lg:mt-auto lg:block">
          <Suspense fallback={<div className="h-9" />}>
            <CompanyName />
          </Suspense>
          <form action="/auth/signout" method="post" className="mt-2 -mx-3">
            <button className={signOutCls}>Sign out</button>
          </form>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8 lg:py-10">{children}</main>
    </div>
  );
}
