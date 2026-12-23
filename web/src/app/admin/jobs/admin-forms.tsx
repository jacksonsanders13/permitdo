"use client";

import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { STATUS, STATUSES } from "@/domain/service";
import type { ServiceJob } from "@/lib/service";
import { addNote, messageContractor, updateJob } from "../actions";

/** `key` it by updated_at so the fields follow the saved job. */
export function UpdateForm({ job, authorized }: { job: ServiceJob; authorized: boolean }) {
  return (
    <ActionForm action={updateJob} keepOpen className="flex flex-col gap-4">
      <input type="hidden" name="job" value={job.id} />
      <input type="hidden" name="was" value={job.status} />
      <Field label="Status" hint={authorized ? undefined : "You can't mark it filed until they sign permission"}>
        <Select name="status" defaultValue={job.status}>
          {STATUSES.map((s) => <option key={s} value={s} disabled={s === "filed" && !authorized && job.status !== "filed"}>{STATUS[s].admin}</option>)}
        </Select>
      </Field>
      <Field label="Permit office"><Input name="jurisdiction" defaultValue={job.jurisdiction ?? ""} placeholder="City of Raleigh" maxLength={100} /></Field>
      <Field label="Permit number"><Input name="permit_number" defaultValue={job.permit_number ?? ""} maxLength={60} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Town's fee"><Input name="fee" inputMode="decimal" defaultValue={job.town_fee_cents === null ? "" : (job.town_fee_cents / 100).toFixed(2)} placeholder="0.00" /></Field>
        <Field label="Inspection"><Input name="inspection_on" type="date" defaultValue={job.inspection_on ?? ""} /></Field>
      </div>
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </ActionForm>
  );
}

export function MessageForm({ jobId, canAsk }: { jobId: string; canAsk: boolean }) {
  return (
    <ActionForm action={messageContractor} keepOpen className="flex flex-col gap-3">
      <input type="hidden" name="job" value={jobId} />
      <Field label="Message the contractor"><Textarea name="body" rows={3} maxLength={2000} /></Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {canAsk ? <Checkbox name="needs_info" value="yes" label="I need their answer first" /> : <span />}
        <SubmitButton pendingText="Sending…">Send</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function NoteForm({ jobId }: { jobId: string }) {
  return (
    <ActionForm action={addNote} keepOpen className="flex flex-col gap-3">
      <input type="hidden" name="job" value={jobId} />
      <Field label="Add a note" hint="Only you see notes"><Textarea name="body" rows={2} maxLength={2000} /></Field>
      <SubmitButton intent="secondary" className="self-start" pendingText="Saving…">Save note</SubmitButton>
    </ActionForm>
  );
}
