import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const instant = false;

/** Bare on purpose: each page checks who's asking first, then draws AdminShell. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
