"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { setVoicePref, useVoicePref } from "@/components/voice-pref";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { COUNTIES, countyLabel, TRADES, tradeLabel, LICENSE_TYPES, licenseLabel } from "@/domain/company-profile";
import { changePassword, deleteMyAccount, saveCompanyDetails, saveLicense, saveWork, signOutEverywhere } from "./actions";

/** What the company builds and where it works. */
export function WorkForm({ trades, counties }: { trades: string[]; counties: string[] }) {
  return (
    <ActionForm action={saveWork} keepOpen className="flex flex-col gap-6">
      {/* two columns, so the "coming soon" ones don't make a long list */}
      <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <legend className="mb-3 text-[13px] font-medium text-ink">What you build</legend>
        {TRADES.map((t) => <Checkbox key={t} name="trade" value={t} defaultChecked={trades.includes(t)} label={tradeLabel(t)} />)}
      </fieldset>
      <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <legend className="mb-3 text-[13px] font-medium text-ink">Where you work</legend>
        {COUNTIES.map((c) => <Checkbox key={c} name="county" value={c} defaultChecked={counties.includes(c)} label={countyLabel(c)} />)}
      </fieldset>
      <SubmitButton intent="secondary" className="self-start" pendingText="Saving…">Save</SubmitButton>
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changePassword} keepOpen className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Current password"><Input name="current" type="password" required autoComplete="current-password" /></Field>
      <Field label="New password" hint="At least 8 characters"><Input name="password" type="password" required minLength={8} autoComplete="new-password" /></Field>
      <SubmitButton intent="secondary" className="justify-self-start sm:col-span-2" pendingText="Changing…">Change password</SubmitButton>
    </ActionForm>
  );
}

/** Top right of Settings, where people look for it. Goes to the home page. */
export function SignOutButton() {
  return (
    <form action="/auth/signout" method="post">
      <Button type="submit" intent="secondary">Sign out</Button>
    </form>
  );
}

export function SignOutEverywhere() {
  return (
    <form action={signOutEverywhere} className="-ml-4 self-start">
      <SubmitButton intent="quiet" pendingText="Signing out…">Sign out on all devices</SubmitButton>
    </form>
  );
}

/**
 * Two steps: "Delete account" opens the confirmation, and only the confirming button is red
 * (design rule: red at the moment of commitment). Typing DELETE is checked on the server too.
 */
export function DeleteAccount({ companyName, isQualifier, hasPassword }: { companyName: string; isQualifier: boolean; hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  if (!open) {
    return <Button intent="secondary" className="self-start" onClick={() => setOpen(true)}>Delete account</Button>;
  }
  return (
    <ActionForm action={deleteMyAccount} className="flex flex-col gap-4">
      <p className="text-[15px] text-ink">
        {isQualifier
          ? `This deletes ${companyName}, every permit and file in it, and your login, and cancels Contractor Pro. It can't be undone.`
          : "This deletes your login. The company and its permits stay with the license holder. It can't be undone."}
      </p>
      {hasPassword ? <Field label="Your password"><Input name="password" type="password" required autoComplete="current-password" /></Field> : null}
      <Field label="Type DELETE to confirm"><Input name="confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.currentTarget.value)} /></Field>
      <div className="flex flex-wrap gap-3">
        <SubmitButton intent="danger" disabled={typed.trim().toUpperCase() !== "DELETE"} pendingText="Deleting…">Delete for good</SubmitButton>
        <Button intent="quiet" onClick={() => { setOpen(false); setTyped(""); }}>Cancel</Button>
      </div>
    </ActionForm>
  );
}

/** Same switch as under the chat box; it lives in this browser. */
export function VoicePreference() {
  const on = useVoicePref();
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="text-[15px] text-ink">Read replies aloud</div>
        <div className="text-sm text-ink-2">{on ? "On in this browser" : "Off in this browser"}</div>
      </div>
      <Button
        intent="secondary"
        aria-pressed={on}
        onClick={() => setVoicePref(!on)}
      >
        {on ? "Turn off" : "Turn on"}
      </Button>
    </div>
  );
}

export interface CompanyDetails {
  name: string;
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
      <Field label="Company name" className="col-span-2"><Input name="name" required maxLength={200} autoComplete="organization" defaultValue={c?.name ?? ""} /></Field>
      <Field label="License holder's full name" className="col-span-2"><Input name="qualifier_name" maxLength={200} autoComplete="name" defaultValue={c?.qualifier_name ?? ""} /></Field>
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
          {LICENSE_TYPES.map((t) => <option key={t} value={t}>{licenseLabel(t)}</option>)}
        </Select>
      </Field>
      <Field label="License number"><Input id="license_number" name="number" required defaultValue={current?.number} /></Field>
      <Field label="Expires on"><Input id="license_expires" name="expires_on" type="date" required defaultValue={current?.expires_on} /></Field>
      <SubmitButton intent="secondary" className="col-span-2 justify-self-start" pendingText="Saving…">{current ? "Save license" : "Add license"}</SubmitButton>
    </ActionForm>
  );
}
