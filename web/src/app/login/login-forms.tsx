"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, SubmitButton } from "@/components/ui/form";
import { devSignIn, sendMagicLink } from "./actions";

export function DevSignInForm() {
  return (
    <ActionForm action={devSignIn} className="flex flex-col gap-4 rounded-xl border border-dashed border-eng/50 bg-eng-bg/60 p-4">
      <p className="text-sm text-ink">
        <span className="font-semibold">Developer sign-in.</span> No email needed. Works only on this laptop under <code className="text-[13px]">npm run dev</code>.
      </p>
      <Field label="Email"><Input id="dev_email" name="email" type="email" required autoComplete="email" /></Field>
      <SubmitButton size="lg" pendingText="Signing in…">Sign in now</SubmitButton>
    </ActionForm>
  );
}

export function MagicLinkForm({ secondary }: { secondary?: boolean }) {
  return (
    <ActionForm action={sendMagicLink} keepOpen className="flex flex-col gap-4">
      <Field label="Email"><Input id="email" name="email" type="email" required autoComplete="email" /></Field>
      <SubmitButton size="lg" intent={secondary ? "secondary" : "primary"} pendingText="Sending…">Email me a sign-in link</SubmitButton>
    </ActionForm>
  );
}
