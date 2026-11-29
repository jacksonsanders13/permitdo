import Link from "next/link";
import { Brand } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ground px-4 text-center">
      <Brand />
      <div>
        <h1 className="display text-[40px] tracking-[-0.02em]">Page not found</h1>
        <p className="mt-2 max-w-md text-ink-2">That page doesn&apos;t exist, or it belongs to a company you&apos;re not part of.</p>
      </div>
      <Link href="/jobs" className={buttonVariants({})}>Go to your jobs</Link>
    </main>
  );
}
