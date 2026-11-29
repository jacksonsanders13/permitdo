"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { saveInsurance, saveLicense } from "./actions";

/** Prefilled with the current license so changing one field can't silently reset the others (UTA re-test R-11). */
export function LicenseForm({ current }: { current: { number: string; license_type: string; expires_on: string } | null }) {
  return (
    <ActionForm action={saveLicense} className="grid grid-cols-2 gap-4">
      <Field label="License type" className="col-span-2">
        <Select id="license_type" name="license_type" defaultValue={current?.license_type ?? "CGC"}>
          <option value="CGC">CGC, Certified General Contractor</option>
          <option value="CBC">CBC, Certified Building Contractor</option>
          <option value="CRC">CRC, Certified Residential Contractor</option>
          <option value="Other">Other</option>
        </Select>
      </Field>
      <Field label="License number"><Input id="license_number" name="number" required defaultValue={current?.number} /></Field>
      <Field label="Expires on"><Input id="license_expires" name="expires_on" type="date" required defaultValue={current?.expires_on} /></Field>
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Saving…">{current ? "Save license" : "Add license"}</SubmitButton>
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
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Adding…">Add certificate</SubmitButton>
    </ActionForm>
  );
}
