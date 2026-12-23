import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { supabaseServer } from "@/lib/supabase/server";
import { CompanyForm } from "./company-form";

export const metadata = { title: "Set up your company" };

// Signed out is the usual case: the questions come first, and creating the account is the last step.
async function Onboarding() {
  const { data } = await (await supabaseServer()).auth.getClaims();
  const signedIn = !!data?.claims;
  const raw = (await cookies()).get(FIRST_PROMPT_COOKIE)?.value;
  let prompt = "";
  try {
    prompt = raw ? decodeURIComponent(raw).slice(0, 500) : "";
  } catch {}
  return (
    <>
      {prompt ? <p className="mb-6 rounded-xl bg-sod-tint px-4 py-3 text-sm text-ink">Your first job: &quot;{prompt}&quot;. Tell us who you are and we&apos;ll take it from there.</p> : null}
      <CompanyForm signedIn={signedIn} />
      {signedIn ? null : (
        <p className="mt-6 border-t border-line pt-6 text-center text-sm text-ink-2">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-ink underline hover:text-ink-2">Sign in</Link>
        </p>
      )}
    </>
  );
}

export default function OnboardingPage() {
  return (
    <AuthShell title="Set up your company" lead="You do this once. After that, you just send us jobs">
      <Suspense fallback={<div className="h-[320px]" aria-hidden="true" />}>
        <Onboarding />
      </Suspense>
    </AuthShell>
  );
}
