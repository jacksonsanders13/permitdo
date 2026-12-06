import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { safeNext } from "@/lib/next-path";
import { decodeDraft, ONBOARDING_COOKIE } from "@/lib/onboarding";
import { OrDivider, ProviderButtons, SignUpForm } from "../login/login-forms";

export const metadata = { title: "Create an account" };

// Reads the URL and the saved onboarding answers, so it renders at request time.
async function SignUpWithParams({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const { prompt, next } = await searchParams;
  const a = typeof prompt === "string" ? prompt.slice(0, 500) : undefined;
  const n = typeof next === "string" ? safeNext(next) : undefined;
  const draft = decodeDraft((await cookies()).get(ONBOARDING_COOKIE)?.value);
  // Coming from onboarding: finish setting up the company after the account exists.
  const after = draft ? "/onboarding/finish" : n;
  return (
    <>
      {draft ? (
        <p className="rounded-xl bg-brand-tint px-5 py-4 text-lg leading-snug font-semibold text-ink">Last step. Create your account and {draft.name} is set up.</p>
      ) : a ? (
        <p className="rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">Your first permit: &quot;{a}&quot;. Create an account and PermitDo picks it up from there.</p>
      ) : null}
      <ProviderButtons next={after} />
      <OrDivider />
      <SignUpForm prompt={a} next={after} />
      <p className="border-t border-line pt-6 text-center text-sm text-ink-2">
        Already have an account?{" "}
        <Link href={after ? `/login?next=${encodeURIComponent(after)}` : "/login"} className="font-semibold text-brand-deep underline-offset-2 hover:underline">Sign in</Link>
      </p>
    </>
  );
}

export default function SignUpPage({ searchParams }: PageProps<"/signup">) {
  return (
    <AuthShell title="Create your account" lead="Tell it the job. Get the permit paperwork.">
      <div className="flex flex-col gap-6">
        <Suspense fallback={<div className="h-[360px]" aria-hidden="true" />}>
          <SignUpWithParams searchParams={searchParams} />
        </Suspense>
        <p className="text-center text-xs text-ink-2">
          By creating an account you agree to the <Link href="/terms" className="underline underline-offset-2">Terms</Link> and <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
        </p>
      </div>
    </AuthShell>
  );
}
