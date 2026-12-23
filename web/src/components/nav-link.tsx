"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

/** A rail link. The page you're on gets a pink survey flag in front of it and a lighter step of asphalt. */
/** `exact`: only this page (plus `match` prefixes), for a section's home whose address starts all the others. */
export function NavLink({ href, children, exact = false, match = [] }: { href: string; children: React.ReactNode; exact?: boolean; match?: string[] }) {
  const path = usePathname();
  const active = (exact ? path === href : path.startsWith(href)) || match.some((m) => path.startsWith(m));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-10 items-center gap-2.5 rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 pointer-coarse:h-11",
        active ? "bg-asphalt-3 text-white" : "text-asphalt-ink hover:bg-asphalt-2 hover:text-white",
      )}
    >
      {/* desktop keeps the flag's space on every row so labels line up; phone tabs only show it when active */}
      <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true" className={cn("shrink-0", !active && "max-lg:hidden")}>
        {active ? (
          <>
            <rect x="0.5" y="0.5" width="1.6" height="13" fill="var(--stake)" />
            <path d="M2.1 1h9l-2.4 2.8 2.4 2.8h-9z" fill="var(--brand)" />
          </>
        ) : null}
      </svg>
      {children}
    </Link>
  );
}
