"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        // Active: a surface step plus a small brand dot leading the label (no side stripe), not a coloured fill.
        "flex h-9 items-center gap-2.5 rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 pointer-coarse:h-11",
        "before:size-1.5 before:shrink-0 before:rounded-full",
        active ? "bg-rail-active text-white before:bg-brand-light" : "text-rail-ink before:bg-transparent hover:bg-rail-hover hover:text-white",
      )}
    >
      {children}
    </Link>
  );
}
