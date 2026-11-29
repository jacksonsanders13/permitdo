import { AuthShell } from "@/components/auth-shell";
import { NewPasswordForm } from "../reset-forms";

export const metadata = { title: "Choose a new password" };

/** Reached from the reset email (the callback has already signed the person in for this). */
export default function UpdatePasswordPage() {
  return (
    <AuthShell title="Choose a new password" lead="You'll stay signed in after saving it">
      <NewPasswordForm />
    </AuthShell>
  );
}
