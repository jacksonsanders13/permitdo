"use client";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/form";
import { openPortal, startCheckout } from "./actions";

export function ChoosePlanButton({ plan, label, primary }: { plan: string; label: string; primary: boolean }) {
  return (
    <ActionForm action={startCheckout} keepOpen>
      <input type="hidden" name="plan" value={plan} />
      <SubmitButton intent={primary ? "primary" : "secondary"} className="w-full" pendingText="Opening checkout…">{label}</SubmitButton>
    </ActionForm>
  );
}

export function ManageBillingButton() {
  return (
    <ActionForm action={openPortal} keepOpen>
      <SubmitButton intent="secondary" pendingText="Opening…">Manage billing and invoices</SubmitButton>
    </ActionForm>
  );
}
