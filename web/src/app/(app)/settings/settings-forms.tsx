"use client";

import { useState, useSyncExternalStore } from "react";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { COUNTIES, countyLabel, TRADES, tradeLabel } from "@/domain/company-profile";
import { changePassword, saveCompanyDetails, saveLicense, saveWork, signOutEverywhere } from "./actions";

/** What the company builds and where it works. */
export function WorkForm({ trades, counties }: { trades: string[]; counties: string[] }) {
  return (
    <ActionForm action={saveWork} keepOpen className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-[13px] font-medium text-ink">What you build</legend>
        {TRADES.map((t) => <Checkbox key={t} name="trade" value={t} defaultChecked={trades.includes(t)} label={tradeLabel(t)} />)}
      </fieldset>
      <fieldset className="flex flex-col gap-3">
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

export function SignOutEverywhere() {
  return (
    <form action={signOutEverywhere}>
      <SubmitButton intent="secondary" pendingText="Signing out…">Sign out on all devices</SubmitButton>
    </form>
  );
}

/** Same switch as under the chat box; it lives in this browser. */
const VOICE_KEY = "permitdo:voice";
const readVoice = () => {
  try {
    return localStorage.getItem(VOICE_KEY) === "on";
  } catch {
    return false;
  }
};
const onStorage = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};
export function VoicePreference() {
  // Read from this browser after hydration (the server can't know), and re-read after each change.
  const stored = useSyncExternalStore(onStorage, readVoice, () => false);
  const [override, setOn] = useState<boolean | null>(null);
  const on = override ?? stored;
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="text-[15px] text-ink">Read replies aloud</div>
        <div className="text-sm text-ink-2">{on ? "On in this browser" : "Off in this browser"}</div>
      </div>
      <Button
        intent="secondary"
        aria-pressed={on}
        onClick={() => {
          const next = !on;
          setOn(next);
          if (!next) window.speechSynthesis?.cancel();
          try {
            localStorage.setItem(VOICE_KEY, next ? "on" : "off");
          } catch {
            // private mode: nothing to keep
          }
        }}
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
