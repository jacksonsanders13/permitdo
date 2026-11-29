"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { saveInsurance, saveLicense } from "./actions";

export function LicenseForm({ hasLicense }: { hasLicense: boolean }) {
  return (
    <ActionForm action={saveLicense} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4">
      <Field label="Type">
        <Select id="license_type" name="license_type"><option>CGC</option><option>CBC</option><option>CRC</option><option>Other</option></Select>
      </Field>
      <Field label="License number"><Input id="license_number" name="number" required /></Field>
      <Field label="Expires on" className="col-span-2"><Input id="license_expires" name="expires_on" type="date" required /></Field>
      <SubmitButton className="col-span-2 justify-self-start" pendingText="Saving…">{hasLicense ? "Update license" : "Add license"}</SubmitButton>
    </ActionForm>
  );
}

export function InsuranceForm() {
  return (
    <ActionForm action={saveInsurance} className="grid grid-cols-2 gap-4">
      <Field label="Kind">
        <Select id="insurance_kind" name="kind">
          <option value="general_liability">General liability</option>
          <option value="workers_comp">Workers&apos; comp</option>
          <option value="workers_comp_exemption">Workers&apos; comp exemption</option>
        </Select>
      </Field>
      <Field label="Expires on"><Input id="insurance_expires" name="expires_on" type="date" required /></Field>
      <SubmitButton className="col-span-2 justify-self-start" pendingText="Adding…">Add certificate</SubmitButton>
    </ActionForm>
  );
}
