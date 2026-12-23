"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, Input, SubmitButton } from "@/components/ui/form";
import { startPairing, verifyCode, type EnrollState } from "../actions";

function CodeForm({ factorId }: { factorId?: string }) {
  return (
    <ActionForm action={verifyCode} className="flex flex-col gap-4">
      {factorId ? <input type="hidden" name="factor" value={factorId} /> : null}
      <Field label="6-digit code"><Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus className="num h-12 text-[22px]" /></Field>
      <SubmitButton size="lg" pendingText="Checking…">Open admin</SubmitButton>
    </ActionForm>
  );
}

export function VerifyForm({ paired }: { paired: boolean }) {
  const [state, start] = useActionState<EnrollState, FormData>((prev) => startPairing(prev), {});
  if (paired) return <CodeForm />;
  if (!state.qr) {
    return (
      <form action={start} className="flex flex-col items-start gap-4">
        <p className="text-[15px] text-ink-2">Get an authenticator app on your phone first, like Google Authenticator or 1Password. You&apos;ll use it every time you open admin.</p>
        <SubmitButton size="lg" pendingText="Starting…">Pair my phone</SubmitButton>
        {state.error ? <p role="alert" className="rounded-xl bg-fail-bg px-4 py-3 text-sm text-fail-ink">{state.error}</p> : null}
      </form>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <p className="text-[15px] text-ink-2">Scan this with the app, then type the code it shows.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- an inline SVG from the sign-in service, nothing to optimize */}
      <img src={state.qr} alt="Pairing code for your authenticator app" width={200} height={200} className="bg-white p-2" />
      <p className="text-sm text-ink-2">Can&apos;t scan? Type this in: <span className="num font-semibold break-all text-ink">{state.secret}</span></p>
      <CodeForm factorId={state.factorId} />
    </div>
  );
}
