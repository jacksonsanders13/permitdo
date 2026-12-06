"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, SubmitButton } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { PERMIT_PRICE, PLANS } from "@/domain/plans";
import { completeOnboarding } from "./actions";

const COUNTIES = ["Wake", "Durham", "Johnston", "Chatham", "Harnett", "Franklin"];
const TRADES = ["Fences", "Sheds and outbuildings", "Decks", "Roofing", "Additions", "Other"];

/**
 * One question per screen, least important first, so it feels quick and the plan comes last.
 * Every answer stays in the form (hidden steps keep their inputs), and it's all saved at the end.
 * Signed out, the last button goes on to create the account, and the company is made after that.
 */
export function CompanyForm({ signedIn }: { signedIn: boolean }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [plan, setPlan] = useState("contractor_pro");
  const total = 5;
  const next = () => setStep((s) => Math.min(total - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));
  const show = (i: number) => (i === step ? "flex" : "hidden");

  return (
    <ActionForm action={completeOnboarding} className="flex flex-col gap-6">
      <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-label="Setup progress">
        <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${((step + 1) / total) * 100}%` }} />
      </div>

      <div className={cn(show(0), "flex-col gap-4")}>
        <h2 className="display text-[26px]">What&apos;s your company called?</h2>
        <Field label="Company name"><Input name="name" value={name} onChange={(e) => setName(e.currentTarget.value)} autoComplete="organization" autoFocus /></Field>
        <Button type="button" size="lg" disabled={!name.trim()} onClick={next}>Next</Button>
      </div>

      <div className={cn(show(1), "flex-col gap-4")}>
        <h2 className="display text-[26px]">Where do you work?</h2>
        <div className="flex flex-col gap-3">
          {COUNTIES.map((c) => (
            <Checkbox key={c} name="county" value={c} defaultChecked={c === "Wake"} label={c === "Wake" ? "Wake County" : `${c} County (coming soon)`} />
          ))}
        </div>
        <p className="text-sm text-ink-2">PermitDo does Raleigh first. Tick the others and you&apos;ll hear when they&apos;re added</p>
        <div className="flex gap-2"><Button type="button" intent="quiet" onClick={back}>Back</Button><Button type="button" size="lg" className="flex-1" onClick={next}>Next</Button></div>
      </div>

      <div className={cn(show(2), "flex-col gap-4")}>
        <h2 className="display text-[26px]">What do you build?</h2>
        <div className="flex flex-col gap-3">
          {TRADES.map((t) => (
            <Checkbox key={t} name="trade" value={t} label={t === "Fences" || t === "Sheds and outbuildings" ? t : `${t} (coming soon)`} />
          ))}
        </div>
        <div className="flex gap-2"><Button type="button" intent="quiet" onClick={back}>Back</Button><Button type="button" size="lg" className="flex-1" onClick={next}>Next</Button></div>
      </div>

      <div className={cn(show(3), "flex-col gap-4")}>
        <h2 className="display text-[26px]">Who holds the license?</h2>
        <p className="text-sm text-ink-2">These go on every application PermitDo fills in</p>
        <Field label="License holder's full name"><Input name="qualifier_name" autoComplete="name" /></Field>
        <Field label="Office phone"><Input name="phone" type="tel" autoComplete="tel" /></Field>
        <div className="flex gap-2"><Button type="button" intent="quiet" onClick={back}>Back</Button><Button type="button" size="lg" className="flex-1" onClick={next}>Next</Button></div>
      </div>

      <div className={cn(show(4), "flex-col gap-4")}>
        <h2 className="display text-[26px]">How do you want to pay?</h2>
        <input type="hidden" name="plan" value={plan} />
        <div className="flex flex-col gap-3">
          {PLANS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlan(p.id)}
              aria-pressed={plan === p.id}
              className={cn("rounded-2xl bg-surface p-4 text-left", plan === p.id ? "ring-2 ring-brand" : "ring-1 ring-line")}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{p.name}</span>
                <span className="num font-semibold">{p.priceMonthly ? `$${p.priceMonthly}/mo` : `$${PERMIT_PRICE}/permit`}</span>
              </span>
              <span className="mt-1 block text-sm text-ink-2">{p.priceMonthly ? `Up to ${p.permitsIncluded} permits a month. Cheaper from the 3rd permit` : "Nothing to pay until you download a finished permit"}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2"><Button type="button" intent="quiet" onClick={back}>Back</Button><SubmitButton size="lg" className="flex-1" pendingText={signedIn ? "Setting up…" : "Saving…"}>{!signedIn ? "Create my account" : plan === "contractor_pro" ? "Continue to payment" : "Start my first permit"}</SubmitButton></div>
      </div>
    </ActionForm>
  );
}
