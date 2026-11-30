"use client";

import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { saveCompanyDetails, saveInsurance, saveLicense, saveSms } from "./actions";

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
        <Field label="State"><Input name="state" maxLength={2} autoCapitalize="characters" autoComplete="address-level1" defaultValue={c?.state ?? "FL"} /></Field>
        <Field label="ZIP"><Input name="zip" pattern="\d{5}(-\d{4})?" inputMode="numeric" autoComplete="postal-code" defaultValue={c?.zip ?? ""} /></Field>
      </div>
      <Field label="Office phone"><Input name="phone" type="tel" maxLength={30} autoComplete="tel" defaultValue={c?.phone ?? ""} /></Field>
      <Field label="Office email"><Input name="email" type="email" maxLength={200} autoComplete="email" defaultValue={c?.email ?? ""} /></Field>
      <SubmitButton intent="secondary" className="col-span-2 justify-self-start" pendingText="Saving…">Save company details</SubmitButton>
    </ActionForm>
  );
}

/** Your own phone and consent. The box starts unticked unless you already opted in (TCPA: express consent). */
export function SmsForm({ phone, optedIn }: { phone: string | null; optedIn: boolean }) {
  return (
    <ActionForm action={saveSms} keepOpen className="flex flex-col gap-4">
      <Field label="Mobile number" hint="US numbers only"><Input id="sms_phone" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" defaultValue={phone ?? ""} /></Field>
      <Checkbox name="sms_opt_in" defaultChecked={optedIn} label="Text me when a corrections deadline is near" />
      <p className="text-xs text-ink-2">
        Up to 4 texts per deadline: 7 days, 2 days and the day it&apos;s due, and once if it&apos;s missed. Message and data rates may apply. Reply STOP to any text to stop, HELP for help.
      </p>
      <SubmitButton intent="secondary" pendingText="Saving…" className="self-start">Save text reminders</SubmitButton>
    </ActionForm>
  );
}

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
