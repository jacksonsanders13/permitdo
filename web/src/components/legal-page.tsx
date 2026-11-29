import Link from "next/link";
import { Brand } from "@/components/brand";

/** Shared frame for Terms and Privacy: plain, readable, printable. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface text-ink">
      <nav className="mx-auto flex max-w-[760px] items-center justify-between px-4 py-5 sm:px-8" aria-label="Main">
        <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand /></Link>
        <Link href="/login" className="text-[15px] text-ink-2 hover:text-ink">Sign in</Link>
      </nav>
      <main className="mx-auto max-w-[760px] px-4 pt-8 pb-24 sm:px-8">
        <h1 className="display text-[40px] tracking-[-0.02em]">{title}</h1>
        <p className="mt-2 text-sm text-ink-2">Last updated {updated}</p>
        <div className="mt-8 flex flex-col gap-5 text-[15px] leading-relaxed [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2">{children}</div>
      </main>
    </div>
  );
}

export const supportEmail = () => process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";
