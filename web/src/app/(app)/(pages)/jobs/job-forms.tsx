"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, SubmitButton, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { JOB_KINDS } from "@/domain/service";
import { cancelJob, payForJob, replyToJob, sendJob, signPermission, takeBackPermission } from "./actions";

const HINTS: Record<string, string> = {
  fence: "6 ft wood privacy fence around the backyard, about $4,000",
  shed: "10 by 12 shed, 9 ft tall, back left corner, about $3,500",
  deck: "12 by 16 deck off the back door, 3 ft off the ground",
  plumbing: "Swapping a 50 gallon gas water heater, same spot in the garage",
  electrical: "Panel upgrade, 100 to 200 amps",
  hvac: "Replacing a 3 ton heat pump, same location",
};

export function NewJobForm({ initial }: { initial?: { kind?: string; address?: string; description?: string } }) {
  const [kind, setKind] = useState(initial?.kind ?? "");
  return (
    <ActionForm action={sendJob} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-medium text-ink">What&apos;s the job?</legend>
        <div className="flex flex-wrap gap-2">
          {JOB_KINDS.map(([id, label]) => (
            <label key={id} className={cn("press flex h-11 cursor-pointer items-center rounded-lg border px-4 text-[15px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus", kind === id ? "border-ink bg-ink font-semibold text-white" : "border-line-input bg-surface text-ink hover:bg-ground")}>
              <input type="radio" name="kind" value={id} checked={kind === id} onChange={() => setKind(id)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Job address"><Input name="address" defaultValue={initial?.address} placeholder="1518 Fayetteville St, Raleigh" autoComplete="off" maxLength={200} /></Field>
      <Field label="What are you doing?" hint="Say it like you'd text it. We'll ask if we need more.">
        <Textarea name="description" rows={4} maxLength={2000} defaultValue={initial?.description} placeholder={HINTS[kind] ?? HINTS.shed} />
      </Field>
      <SubmitButton size="lg" pendingText={kind === "fence" || kind === "shed" ? "Looking up the lot…" : "Sending…"}>Send the job</SubmitButton>
    </ActionForm>
  );
}

export function ReplyForm({ jobId, waiting }: { jobId: string; waiting: boolean }) {
  return (
    <ActionForm action={replyToJob} keepOpen className="flex flex-col gap-3">
      <input type="hidden" name="job" value={jobId} />
      <Field label={waiting ? "Your answer" : "Send a message"}><Textarea name="body" rows={2} maxLength={2000} /></Field>
      <SubmitButton intent={waiting ? "primary" : "secondary"} className="self-start" pendingText="Sending…">Send</SubmitButton>
    </ActionForm>
  );
}

export function CancelJobForm({ jobId }: { jobId: string }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" onClick={() => setSure(true)} className="min-h-11 self-start text-sm font-semibold text-ink underline hover:text-ink-2">Cancel this job</button>;
  return (
    <ActionForm action={cancelJob} keepOpen className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="job" value={jobId} />
      <SubmitButton intent="danger" pendingText="Cancelling…">Yes, cancel it</SubmitButton>
      <button type="button" onClick={() => setSure(false)} className="min-h-11 text-sm text-ink-2 hover:text-ink">Keep it</button>
    </ActionForm>
  );
}

export function PayForm({ jobId, label }: { jobId: string; label: string }) {
  return (
    <ActionForm action={payForJob} keepOpen>
      <input type="hidden" name="job" value={jobId} />
      <SubmitButton size="lg" className="w-full" pendingText="Opening checkout…">{label}</SubmitButton>
    </ActionForm>
  );
}

export function SignForm({ defaultName }: { defaultName?: string }) {
  return (
    <ActionForm action={signPermission} className="flex flex-col gap-4">
      <Checkbox name="agree" value="yes" label="I'm the license holder and I agree" />
      <Field label="Type your full name to sign"><Input name="signed_name" defaultValue={defaultName} autoComplete="name" maxLength={200} /></Field>
      <SubmitButton pendingText="Signing…">Sign</SubmitButton>
    </ActionForm>
  );
}

export function TakeBackForm() {
  return (
    <ActionForm action={takeBackPermission} keepOpen>
      <SubmitButton intent="secondary" pendingText="Saving…">Take back permission</SubmitButton>
    </ActionForm>
  );
}
