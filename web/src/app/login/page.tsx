import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { devLoginEnabled } from "@/lib/dev-login";
import { DevSignInForm, MagicLinkForm } from "./login-forms";

export const metadata = { title: "Sign in" };

// Reads the URL, so it renders at request time inside its own Suspense boundary.
async function LinkError({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <p className="rounded-xl bg-fail-bg px-4 py-3 text-sm text-ink" role="alert">That sign-in link has expired or was already used. Request a new one.</p>;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  const dev = devLoginEnabled();
  return (
    <AuthShell title="Sign in" lead="We'll email you a link. There's no password to remember.">
      <div className="flex flex-col gap-6">
        <Suspense fallback={null}>
          <LinkError searchParams={searchParams} />
        </Suspense>
        {dev ? <DevSignInForm /> : null}
        <MagicLinkForm secondary={dev} />
      </div>
    </AuthShell>
  );
}
