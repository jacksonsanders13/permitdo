"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { saveCompanyDetails, saveLicense } from "./actions";

export interface CompanyDetails {
  address_line: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  email: string | null;
  qualifier_name: string | null;
}

/** What permit applications ask about the contractor. Prefilled so saving one field can't blank the others. */
export function CompanyDetailsForm({ current }: { current: CompanyDetails | null }) {
  const c = current;
  return (
    <ActionForm action={saveCompanyDetails} keepOpen className="grid grid-cols-2 gap-4">
      <Field label="License holder's full name" hint="As on the state license" className="col-span-2"><Input name="qualifier_name" maxLength={200} autoComplete="name" defaultValue={c?.qualifier_name ?? ""} /></Field>
      <Field label="Company address" className="col-span-2"><Input name="address_line" maxLength={200} autoComplete="street-address" defaultValue={c?.address_line ?? ""} /></Field>
      <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_4.5rem_7.5rem] gap-3">
        <Field label="City"><Input name="city" maxLength={100} autoComplete="address-level2" defaultValue={c?.city ?? ""} /></Field>
        <Field label="State"><Input name="state" maxLength={2} autoCapitalize="characters" autoComplete="address-level1" defaultValue={c?.state ?? "NC"} /></Field>
        <Field label="ZIP"><Input name="zip" pattern="\d{5}(-\d{4})?" inputMode="numeric" autoComplete="postal-code" defaultValue={c?.zip ?? ""} /></Field>
      </div>
      <Field label="Office phone"><Input name="phone" type="tel" maxLength={30} autoComplete="tel" defaultValue={c?.phone ?? ""} /></Field>
      <Field label="Office email"><Input name="email" type="email" maxLength={200} autoComplete="email" defaultValue={c?.email ?? ""} /></Field>
      <SubmitButton intent="secondary" className="col-span-2 justify-self-start" pendingText="Saving…">Save company details</SubmitButton>
    </ActionForm>
  );
}

/** Prefilled with the current license so changing one field can't silently reset the others. */
export function LicenseForm({ current }: { current: { number: string; license_type: string; expires_on: string } | null }) {
  return (
    <ActionForm action={saveLicense} className="grid grid-cols-2 gap-4">
      <Field label="License" className="col-span-2">
        <Select id="license_type" name="license_type" defaultValue={current?.license_type ?? "NC GC"}>
          <option value="NC GC">NC general contractor</option>
          <option value="Other">Other</option>
        </Select>
      </Field>
      <Field label="License number"><Input id="license_number" name="number" required defaultValue={current?.number} /></Field>
      <Field label="Expires on"><Input id="license_expires" name="expires_on" type="date" required defaultValue={current?.expires_on} /></Field>
      <SubmitButton intent="secondary" className="col-span-2 justify-self-start" pendingText="Saving…">{current ? "Save license" : "Add license"}</SubmitButton>
    </ActionForm>
  );
}
