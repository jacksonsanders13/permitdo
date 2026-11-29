"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" || path.startsWith("/jobs") : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        // Active: a surface step plus the brand as a small marker (unslop details pass), not a coloured fill.
        "relative flex h-9 items-center rounded-lg px-3 text-[15px] font-medium transition-colors duration-150",
        active
          ? "bg-white/10 text-white before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-brand-light"
          : "text-rail-ink hover:bg-white/5 hover:text-white",
      )}
    >
      {children}
    </Link>
  );
}
