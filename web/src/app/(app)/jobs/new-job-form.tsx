"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { createJob } from "./actions";

export function NewJobForm({ jurisdictions, prefill }: { jurisdictions: { id: string; name: string }[]; prefill?: { line: string; city: string; zip: string } }) {
  return (
    <ActionForm action={createJob} className="flex flex-col gap-4">
      <Field label="Building department">
        {/* Empty first option: "required" then forces a real choice instead of silently using the first one (UTA FRC-011). */}
        <Select id="jurisdiction_id" name="jurisdiction_id" required defaultValue="">
          <option value="" disabled>Choose the building department</option>
          {jurisdictions.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
        </Select>
      </Field>
      <Field label="Street address"><Input id="address_line" name="address_line" required autoComplete="street-address" defaultValue={prefill?.line} /></Field>
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
        <Field label="City"><Input id="city" name="city" required defaultValue={prefill?.city} /></Field>
        <Field label="ZIP"><Input id="zip" name="zip" required pattern="\d{5}(-\d{4})?" inputMode="numeric" defaultValue={prefill?.zip} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Folio number" hint="Property ID on the tax bill, optional"><Input id="folio" name="folio" /></Field>
        <Field label="Contract value" hint="Dollars, optional"><Input id="contract_value" name="contract_value" type="number" min="0" step="0.01" inputMode="decimal" /></Field>
      </div>
      <SubmitButton size="lg" className="mt-2" pendingText="Creating job…">Create job</SubmitButton>
    </ActionForm>
  );
}
