import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Notice } from "@/components/ui/panel";
import { OrDivider, ProviderButtons, SignInForm } from "./login-forms";

export const metadata = { title: "Sign in" };

// Reads the URL, so it renders at request time inside its own Suspense boundary.
async function CallbackError({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <Notice tone="error">That sign-in didn&apos;t complete. Try again</Notice>;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell title="Sign in to PermitDo" lead="Permit checks for impact window and door replacements in Miami-Dade and Broward">
      <div className="flex flex-col gap-6">
        <Suspense fallback={null}>
          <CallbackError searchParams={searchParams} />
        </Suspense>
        <ProviderButtons />
        <OrDivider />
        <SignInForm />
        <p className="border-t border-line pt-6 text-center text-sm text-ink-2">
          New to PermitDo? <Link href="/signup" className="font-semibold text-brand-deep underline-offset-2 hover:underline">Create an account</Link>
        </p>
      </div>
    </AuthShell>
  );
}
