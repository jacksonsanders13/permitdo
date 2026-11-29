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
        "flex h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-100",
        active ? "bg-white/10 text-white" : "text-rail-ink hover:bg-white/5 hover:text-white",
      )}
    >
      {children}
    </Link>
  );
}
