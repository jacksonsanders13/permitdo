"use client";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/form";
import { openPortal } from "./actions";

export function ManageBillingButton() {
  return (
    <ActionForm action={openPortal} keepOpen>
      <SubmitButton intent="secondary" pendingText="Opening…">Manage billing and invoices</SubmitButton>
    </ActionForm>
  );
}
