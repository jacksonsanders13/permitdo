import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { safeNext } from "@/lib/next-path";
import { OrDivider, ProviderButtons, SignUpForm } from "../login/login-forms";

export const metadata = { title: "Create an account" };

// Reads the URL (what was typed on the landing page, or an invite to return to), so it renders at request time.
async function SignUpWithParams({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const { prompt, next } = await searchParams;
  const a = typeof prompt === "string" ? prompt.slice(0, 500) : undefined;
  const n = typeof next === "string" ? safeNext(next) : undefined;
  return (
    <>
      {a ? <p className="rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">Your first permit: &quot;{a}&quot;. Create an account and PermitDo picks it up from there.</p> : null}
      <SignUpForm prompt={a} next={n} />
      <p className="border-t border-line pt-6 text-center text-sm text-ink-2">
        Already have an account?{" "}
        <Link href={n ? `/login?next=${encodeURIComponent(n)}` : "/login"} className="font-semibold text-brand-deep underline-offset-2 hover:underline">Sign in</Link>
      </p>
    </>
  );
}

export default function SignUpPage({ searchParams }: PageProps<"/signup">) {
  return (
    <AuthShell title="Create your account" lead="Tell it the job. Get the permit paperwork.">
      <div className="flex flex-col gap-6">
        <ProviderButtons />
        <OrDivider />
        <Suspense fallback={<div className="h-[220px]" aria-hidden="true" />}>
          <SignUpWithParams searchParams={searchParams} />
        </Suspense>
        <p className="text-center text-xs text-ink-2">
          By creating an account you agree to the <Link href="/terms" className="underline underline-offset-2">Terms</Link> and <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
        </p>
      </div>
    </AuthShell>
  );
}
