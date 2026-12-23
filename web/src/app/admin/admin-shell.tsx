import Link from "next/link";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { NavLink } from "@/components/nav-link";

/** The admin frame: the app's asphalt rail, laid across the top so it never looks like a contractor's screen. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="bg-asphalt">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-8">
          <Link href="/admin" aria-label="PermitDo admin" className="flex min-h-11 items-center gap-3"><Brand inverted /><span className="text-[15px] text-asphalt-ink">Admin</span></Link>
          <nav aria-label="Admin" className="-mx-1 flex items-center gap-1 overflow-x-auto whitespace-nowrap">
            <Suspense fallback={<span className="h-10" />}>
              <NavLink href="/admin" match={["/admin/jobs"]} exact>Queue</NavLink>
              <NavLink href="/admin/customers">Customers</NavLink>
              <NavLink href="/admin/log">Log</NavLink>
            </Suspense>
          </nav>
          <form action="/auth/signout" method="post" className="ml-auto"><button type="submit" className="min-h-11 text-[15px] text-asphalt-ink hover:text-white">Sign out</button></form>
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
