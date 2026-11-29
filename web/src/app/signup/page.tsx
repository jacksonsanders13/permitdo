import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { OrDivider, ProviderButtons, SignUpForm } from "../login/login-forms";

export const metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <AuthShell title="Create your account" lead="Check every window and door against its NOA before you file">
      <div className="flex flex-col gap-6">
        <ProviderButtons />
        <OrDivider />
        <SignUpForm />
        <p className="border-t border-line pt-6 text-center text-sm text-ink-2">
          Already have an account? <Link href="/login" className="font-semibold text-brand-deep underline-offset-2 hover:underline">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
