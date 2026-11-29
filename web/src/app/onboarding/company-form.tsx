"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, SubmitButton } from "@/components/ui/form";
import { createCompany } from "./actions";

export function CompanyForm() {
  return (
    <ActionForm action={createCompany} className="flex flex-col gap-4">
      <Field label="Company name" hint="As it appears on your contractor license"><Input id="company_name" name="name" required autoComplete="organization" /></Field>
      <SubmitButton size="lg" pendingText="Creating…">Create company</SubmitButton>
    </ActionForm>
  );
}
