import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ResetRequestForm } from "./reset-forms";

export const metadata = { title: "Reset your password" };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Reset your password" lead="We'll email you a link to choose a new one">
      <div className="flex flex-col gap-6">
        <ResetRequestForm />
        <p className="border-t border-line pt-6 text-center text-sm text-ink-2">
          Remembered it? <Link href="/login" className="font-semibold text-brand-deep underline-offset-2 hover:underline">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
