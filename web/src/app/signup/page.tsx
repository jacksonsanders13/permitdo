import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { OrDivider, ProviderButtons, SignUpForm } from "../login/login-forms";

export const metadata = { title: "Create an account" };

// Reads the URL (an address typed on the landing page), so it renders at request time.
async function SignUpWithAddress({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const { address } = await searchParams;
  const a = typeof address === "string" ? address : undefined;
  return (
    <>
      {a ? <p className="rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">Your first job: {a}</p> : null}
      <SignUpForm address={a} />
    </>
  );
}

export default function SignUpPage({ searchParams }: PageProps<"/signup">) {
  return (
    <AuthShell title="Create your account" lead="Check every window and door against its NOA before you file">
      <div className="flex flex-col gap-6">
        <ProviderButtons />
        <OrDivider />
        <Suspense fallback={<SignUpForm />}>
          <SignUpWithAddress searchParams={searchParams} />
        </Suspense>
        <p className="border-t border-line pt-6 text-center text-sm text-ink-2">
          Already have an account? <Link href="/login" className="font-semibold text-brand-deep underline-offset-2 hover:underline">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
