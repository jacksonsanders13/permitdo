import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Notice } from "@/components/ui/panel";
import { safeNext } from "@/lib/next-path";
import { OrDivider, ProviderButtons, SignInForm } from "./login-forms";

export const metadata = { title: "Sign in" };

// Reads the URL (a failed callback, or where to go after signing in), so it renders at request time
// inside its own Suspense boundary.
async function SignInWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error, next } = await searchParams;
  const n = typeof next === "string" ? safeNext(next) : undefined;
  return (
    <>
      {error ? <Notice tone="error">That link didn&apos;t work. It may have expired or been used already. Try again</Notice> : null}
      {n?.startsWith("/invite/") ? <Notice>Sign in, or create an account with the email address the invite was sent to</Notice> : null}
      <ProviderButtons next={n} />
      <OrDivider />
      <SignInForm next={n} />
      <p className="border-t border-line pt-6 text-center text-sm text-ink-2">
        New to PermitDo?{" "}
        {/* New companies answer the setup questions first; invited staff go straight to an account. */}
        <Link href={n ? `/signup?next=${encodeURIComponent(n)}` : "/onboarding"} className="font-semibold text-brand-deep underline-offset-2 hover:underline">Create an account</Link>
      </p>
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell title="Sign in to PermitDo" lead="Tell it the job, get the permit paperwork">
      <div className="flex flex-col gap-6">
        {/* Placeholder is a plain block, not a second form (two forms would duplicate field ids). */}
        <Suspense fallback={<div className="h-[340px]" aria-hidden="true" />}>
          <SignInWithParams searchParams={searchParams} />
        </Suspense>
      </div>
    </AuthShell>
  );
}
