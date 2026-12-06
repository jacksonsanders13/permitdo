import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { NewPasswordForm } from "../reset-forms";

export const metadata = { title: "Choose a new password" };

// The reset email links here with ?token_hash=…; it's checked when the form is saved.
async function FormWithToken({ searchParams }: { searchParams: PageProps<"/reset-password/update">["searchParams"] }) {
  const { token_hash } = await searchParams;
  return <NewPasswordForm tokenHash={typeof token_hash === "string" ? token_hash.slice(0, 200) : undefined} />;
}

export default function UpdatePasswordPage({ searchParams }: PageProps<"/reset-password/update">) {
  return (
    <AuthShell title="Choose a new password" lead="You'll stay signed in after saving it">
      <Suspense fallback={<div className="h-[160px]" aria-hidden="true" />}>
        <FormWithToken searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
