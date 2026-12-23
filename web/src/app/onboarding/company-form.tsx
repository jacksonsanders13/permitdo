"use client";

import { useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { LICENSE_TYPES, licenseLabel, NEW_TRADES } from "@/domain/company-profile";
import { completeOnboarding } from "./actions";

const TOTAL = 4;

/**
 * Everything a permit office asks about the contractor, asked once: after this, a job only needs an
 * address and what's being done. One question per screen; every answer stays in the form (hidden steps
 * keep their inputs) and it's all saved at the end. Only the company's name and phone are required, so nobody is
 * stopped by a license number they don't have on them. Signed out, the last button goes on to create the account.
 */
export function CompanyForm({ signedIn }: { signedIn: boolean }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const go = (to: number) => {
    setStep(Math.max(0, Math.min(TOTAL - 1, to)));
    top.current?.scrollIntoView({ block: "nearest" });
  };
  const ready = !!name.trim() && phone.replace(/\D/g, "").length >= 10;
  const show = (i: number) => cn(i === step ? "flex" : "hidden", "flex-col gap-4");
  const last = step === TOTAL - 1;

  return (
    <ActionForm action={completeOnboarding} className="flex flex-col gap-6">
      <div ref={top} className="h-1.5 overflow-hidden rounded-sm bg-line" role="progressbar" aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step + 1} aria-label="Setup progress">
        <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${((step + 1) / TOTAL) * 100}%` }} />
      </div>

      <div className={show(0)}>
        <h2 className="display text-[26px]">Who are we filing for?</h2>
        <Field label="Company name"><Input name="name" value={name} onChange={(e) => setName(e.currentTarget.value)} autoComplete="organization" autoFocus /></Field>
        <Field label="Your cell phone" hint="So we can reach you about a job"><Input name="phone" type="tel" value={phone} onChange={(e) => setPhone(e.currentTarget.value)} autoComplete="tel" placeholder="(919) 555-0123" /></Field>
      </div>

      <div className={show(1)}>
        <h2 className="display text-[26px]">What permits do you need?</h2>
        <div className="flex flex-col gap-3">
          {NEW_TRADES.map((t) => <Checkbox key={t} name="trade" value={t} label={t} />)}
        </div>
      </div>

      <div className={show(2)}>
        <h2 className="display text-[26px]">Who holds the license?</h2>
        <p className="text-sm text-ink-2">The permit office asks for this. Don&apos;t have it on you? Skip it and add it later.</p>
        <Field label="License holder's full name"><Input name="qualifier_name" autoComplete="name" /></Field>
        <Field label="License">
          <Select name="license_type" defaultValue="NC GC">{LICENSE_TYPES.map((t) => <option key={t} value={t}>{licenseLabel(t)}</option>)}</Select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="License number"><Input name="license_number" autoComplete="off" /></Field>
          <Field label="Expires on"><Input name="license_expires" type="date" /></Field>
        </div>
      </div>

      <div className={show(3)}>
        <h2 className="display text-[26px]">Where&apos;s your office?</h2>
        <p className="text-sm text-ink-2">Your home address is fine if that&apos;s where you work from. It goes on the application.</p>
        <Field label="Street address"><Input name="address_line" autoComplete="street-address" /></Field>
        <div className="grid grid-cols-[1fr_110px] gap-4">
          <Field label="City"><Input name="city" autoComplete="address-level2" /></Field>
          <Field label="ZIP"><Input name="zip" inputMode="numeric" autoComplete="postal-code" /></Field>
        </div>
      </div>

      <div className="flex gap-2">
        {step ? <Button intent="quiet" size="lg" onClick={() => go(step - 1)}>Back</Button> : null}
        {last ? (
          <SubmitButton key="save" size="lg" className="flex-1" pendingText={signedIn ? "Setting up…" : "Saving…"}>{signedIn ? "Finish" : "Create my account"}</SubmitButton>
        ) : (
          // keys keep this click from landing on the submit button that takes its place
          <Button key="next" size="lg" className="flex-1" disabled={!ready} onClick={() => go(step + 1)}>Next</Button>
        )}
      </div>
    </ActionForm>
  );
}
