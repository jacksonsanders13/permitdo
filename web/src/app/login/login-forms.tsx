"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, SubmitButton } from "@/components/ui/form";
import { signIn, signInWithProvider, signUp } from "./actions";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Google sign-in, styled per Google's button guidelines. (Apple sign-in dropped for now: web app only, 2026-11-29.) */
export function ProviderButtons() {
  return (
    <ActionForm action={signInWithProvider} keepOpen>
      <input type="hidden" name="provider" value="google" />
      <SubmitButton intent="secondary" size="lg" className="w-full" pendingText="Opening Google…">
        <GoogleMark />
        Continue with Google
      </SubmitButton>
    </ActionForm>
  );
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-xs text-ink-2" aria-hidden="true">
      <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
    </div>
  );
}

export function SignInForm({ next }: { next?: string }) {
  return (
    <ActionForm action={signIn} className="flex flex-col gap-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label="Email"><Input id="email" name="email" type="email" required autoComplete="email" /></Field>
      <Field label="Password"><Input id="password" name="password" type="password" required autoComplete="current-password" /></Field>
      <SubmitButton size="lg" pendingText="Signing in…">Sign in</SubmitButton>
      <a href="/reset-password" className="self-center text-sm text-ink-2 underline-offset-2 hover:text-ink hover:underline">Forgot your password?</a>
    </ActionForm>
  );
}

export function SignUpForm({ address, next }: { address?: string; next?: string }) {
  return (
    <ActionForm action={signUp} className="flex flex-col gap-4" showMessage>
      {address ? <input type="hidden" name="address" value={address} /> : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label="Email"><Input id="email" name="email" type="email" required autoComplete="email" /></Field>
      <Field label="Password" hint="At least 8 characters"><Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" /></Field>
      <SubmitButton size="lg" pendingText="Creating account…">Create account</SubmitButton>
    </ActionForm>
  );
}
