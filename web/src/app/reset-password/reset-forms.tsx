"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, SubmitButton } from "@/components/ui/form";
import { requestPasswordReset, updatePassword } from "../login/actions";

export function ResetRequestForm() {
  return (
    <ActionForm action={requestPasswordReset} className="flex flex-col gap-4" showMessage>
      <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
      <SubmitButton size="lg" pendingText="Sending…">Email me a reset link</SubmitButton>
    </ActionForm>
  );
}

export function NewPasswordForm({ tokenHash }: { tokenHash?: string }) {
  return (
    <ActionForm action={updatePassword} className="flex flex-col gap-4">
      {tokenHash ? <input type="hidden" name="token_hash" value={tokenHash} /> : null}
      <Field label="New password" hint="At least 8 characters"><Input name="password" type="password" required minLength={8} autoComplete="new-password" /></Field>
      <SubmitButton size="lg" pendingText="Saving…">Save new password</SubmitButton>
    </ActionForm>
  );
}
