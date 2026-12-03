"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import type { DocKind } from "@/lib/documents";
import { confirmProposal, readDocument, rejectProposal } from "./ai-actions";
import { addComment, approveReply, attachReplyEngineerLetter, draftReplies, recordCommentLetter, saveReply } from "./corrections-actions";
import { DocumentUpload } from "./document-upload";
import { acknowledgeEngineer, approvePackage, attachEngineerLetter, buildPackage, markIssued, recordSubmission, savePermitNumbers, unlockJobPermit } from "./lifecycle-actions";

/** Unlock the approved package's downloads: one Contractor Pro permit, or a $39 checkout. */
export function UnlockJobPermitButton({ jobId, priceLabel }: { jobId: string; priceLabel: string }) {
  return (
    <ActionForm action={unlockJobPermit} keepOpen className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="job_id" value={jobId} />
      <SubmitButton pendingText="Unlocking…">Download the package</SubmitButton>
      <span className="text-sm text-ink-2">{priceLabel}</span>
    </ActionForm>
  );
}

const Hidden = ({ name, value }: { name: string; value: string }) => <input type="hidden" name={name} value={value} />;

// ---------------------------------------------------------------- documents

export function UploadSheetBody({ jobId, companyId }: { jobId: string; companyId: string }) {
  return <DocumentUpload jobId={jobId} companyId={companyId} label="Choose files" />;
}

export function ReadDocumentButton({ jobId, documentId }: { jobId: string; documentId: string }) {
  return (
    <ActionForm action={readDocument} keepOpen>
      <Hidden name="job_id" value={jobId} />
      <Hidden name="document_id" value={documentId} />
      <SubmitButton intent="secondary" size="sm" pendingText="Reading… (about a minute)">Read with AI</SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- AI proposals

export interface ProposalField {
  field: string;
  label: string;
  value: string;
  kind: "text" | "date" | "bool" | "source";
}

/** One AI-read item, every field editable, shown with where it came from. Nothing counts until "Add to job". */
export function ProposalForm({ jobId, documentId, targetKey, fields }: { jobId: string; documentId: string; targetKey: string; fields: ProposalField[] }) {
  return (
    <div className="flex flex-col gap-3">
      <ActionForm action={confirmProposal} keepOpen className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Hidden name="job_id" value={jobId} />
        <Hidden name="document_id" value={documentId} />
        <Hidden name="target_key" value={targetKey} />
        {fields.map((f) =>
          f.kind === "bool" ? (
            <Field key={f.field} label={f.label}>
              <Select name={f.field} defaultValue={f.value === "true" ? "true" : "false"}>
                <option value="true">Yes</option>
                <option value="false">No, or not stated</option>
              </Select>
            </Field>
          ) : f.kind === "source" ? (
            <Field key={f.field} label={f.label}>
              <Select name={f.field} defaultValue={f.value || "miami_dade_noa"}>
                <option value="miami_dade_noa">Miami-Dade NOA</option>
                <option value="fl_pa">Florida Product Approval</option>
              </Select>
            </Field>
          ) : (
            <Field key={f.field} label={f.label} hint={f.value ? undefined : "Not found in the document"}>
              <Input name={f.field} type={f.kind === "date" ? "date" : "text"} defaultValue={f.value} />
            </Field>
          ),
        )}
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <SubmitButton size="sm" pendingText="Adding…">Add to job</SubmitButton>
          <span className="text-xs text-ink-2">Check each value against the document first</span>
        </div>
      </ActionForm>
      <ActionForm action={rejectProposal} keepOpen>
        <Hidden name="job_id" value={jobId} />
        <Hidden name="document_id" value={documentId} />
        <Hidden name="target_key" value={targetKey} />
        <SubmitButton intent="quiet" size="sm" className="-ml-3" pendingText="Dismissing…">Dismiss</SubmitButton>
      </ActionForm>
    </div>
  );
}

// ---------------------------------------------------------------- engineer letters

export function EngineerLetterUpload({ jobId, companyId, itemId, kind = "engineer_letter" }: { jobId: string; companyId: string; itemId: string; kind?: DocKind }) {
  const router = useRouter();
  return (
    <DocumentUpload
      jobId={jobId}
      companyId={companyId}
      fixedKind={kind}
      label="Upload the engineer's letter"
      onUploaded={async (documentId) => {
        const r = await attachEngineerLetter({ jobId, itemId, documentId });
        if (r.ok) toast.success(r.message);
        else toast.error(r.error);
        router.refresh();
      }}
    />
  );
}

export function AcknowledgeEngineerButton({ jobId, itemId }: { jobId: string; itemId: string }) {
  return (
    <ActionForm action={acknowledgeEngineer} keepOpen>
      <Hidden name="job_id" value={jobId} />
      <Hidden name="item_id" value={itemId} />
      <SubmitButton intent="secondary" size="sm" pendingText="Saving…">I&apos;ve read it: acknowledge</SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- package

export function BuildPackageButton({ jobId, primary }: { jobId: string; primary: boolean }) {
  return (
    <ActionForm action={buildPackage} keepOpen>
      <Hidden name="job_id" value={jobId} />
      <SubmitButton intent={primary ? "primary" : "secondary"} pendingText="Building…">Build the permit package</SubmitButton>
    </ActionForm>
  );
}

export function ApprovePackageForm({ jobId, packageId, jobVersion }: { jobId: string; packageId: string; jobVersion: number }) {
  const [ok, setOk] = useState(false);
  return (
    <ActionForm action={approvePackage} keepOpen className="flex flex-col gap-3">
      <Hidden name="job_id" value={jobId} />
      <Hidden name="package_id" value={packageId} />
      <Hidden name="job_version" value={String(jobVersion)} />
      <Checkbox label="I've reviewed this package. As the license holder and applicant, I approve it for filing." checked={ok} onChange={(e) => setOk(e.currentTarget.checked)} />
      <div>
        <SubmitButton disabled={!ok} pendingText="Approving…">Approve package</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function RecordSubmissionForm({ jobId, packageId, today, minDate }: { jobId: string; packageId: string; today: string; minDate: string }) {
  return (
    <ActionForm action={recordSubmission} keepOpen className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Hidden name="job_id" value={jobId} />
      <Hidden name="package_id" value={packageId} />
      <Field label="Filed on"><Input name="submitted_on" type="date" defaultValue={today} min={minDate} max={today} required /></Field>
      <Field label="Portal confirmation" hint="Optional"><Input name="portal_confirmation" /></Field>
      <Field label="City application number" hint="Optional, add later if you like"><Input name="city_application_no" /></Field>
      <div className="sm:col-span-3"><SubmitButton pendingText="Saving…">Record the filing</SubmitButton></div>
    </ActionForm>
  );
}

export function PermitNumbersForm({ jobId, applicationNo }: { jobId: string; applicationNo: string | null }) {
  return (
    <ActionForm action={savePermitNumbers} keepOpen className="flex flex-wrap items-end gap-2">
      <Hidden name="job_id" value={jobId} />
      <Field label="City application number"><Input name="city_application_no" defaultValue={applicationNo ?? ""} className="w-56" /></Field>
      <SubmitButton intent="secondary" pendingText="Saving…">Save</SubmitButton>
    </ActionForm>
  );
}

export function MarkIssuedForm({ jobId, today }: { jobId: string; today: string }) {
  return (
    <ActionForm action={markIssued} keepOpen className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Hidden name="job_id" value={jobId} />
      <Field label="Permit number"><Input name="permit_no" required /></Field>
      <Field label="Issued on"><Input name="issued_on" type="date" defaultValue={today} max={today} required /></Field>
      <div className="flex items-end"><SubmitButton intent="secondary" pendingText="Saving…">Record the permit</SubmitButton></div>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- corrections

export function CommentLetterForm({ jobId, companyId, today, letterDocs }: { jobId: string; companyId: string; today: string; letterDocs: { id: string; name: string }[] }) {
  return (
    <div className="flex flex-col gap-4">
      {letterDocs.length === 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ink-2">Upload the city&apos;s comment letter first</p>
          <DocumentUpload jobId={jobId} companyId={companyId} fixedKind="comment_letter" label="Upload the comment letter" />
        </div>
      ) : null}
      <ActionForm action={recordCommentLetter} className="grid grid-cols-1 gap-4">
        <Hidden name="job_id" value={jobId} />
        <Field label="Letter">
          <Select name="document_id" defaultValue={letterDocs[0]?.id ?? ""}>
            {letterDocs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            <option value="">No file, I&apos;ll type the comments</option>
          </Select>
        </Field>
        <Field label="Received on"><Input name="received_on" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Response due" hint="The deadline printed on the letter. You'll get email reminders before it."><Input name="due_on" type="date" /></Field>
        <SubmitButton size="lg" pendingText="Recording… (reading the letter can take a minute)">Record the letter</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function AddCommentForm({ jobId, letterId }: { jobId: string; letterId: string }) {
  return (
    <ActionForm action={addComment} className="grid grid-cols-1 gap-4">
      <Hidden name="job_id" value={jobId} />
      <Hidden name="letter_id" value={letterId} />
      <Field label="Discipline" hint="Optional, like Building or Structural"><Input name="discipline" /></Field>
      <Field label="Comment"><textarea name="body" required rows={5} className="w-full rounded-lg border border-line-input bg-surface px-3 py-2 text-[15px] text-ink outline-none focus:border-focus" /></Field>
      <SubmitButton size="lg" pendingText="Adding…">Add comment</SubmitButton>
    </ActionForm>
  );
}

export function DraftRepliesButton({ jobId, letterId }: { jobId: string; letterId: string }) {
  return (
    <ActionForm action={draftReplies} keepOpen>
      <Hidden name="job_id" value={jobId} />
      <Hidden name="letter_id" value={letterId} />
      <SubmitButton intent="secondary" size="sm" pendingText="Drafting…">Draft replies with AI</SubmitButton>
    </ActionForm>
  );
}

export function ReplyForm({ jobId, commentId, body, isNew }: { jobId: string; commentId: string; body: string; isNew: boolean }) {
  return (
    <ActionForm action={saveReply} keepOpen className="flex flex-col gap-2">
      <Hidden name="job_id" value={jobId} />
      <Hidden name="comment_id" value={commentId} />
      <label className="sr-only" htmlFor={`reply-${commentId}`}>Reply</label>
      <textarea id={`reply-${commentId}`} name="body" defaultValue={body} rows={4} className="w-full rounded-lg border border-line-input bg-surface px-3 py-2 text-[15px] text-ink outline-none focus:border-focus" placeholder="Write the reply to this comment" />
      {isNew ? <Checkbox name="needs_engineer" label="This needs an engineer's letter" /> : null}
      <div><SubmitButton intent="secondary" size="sm" pendingText="Saving…">Save reply</SubmitButton></div>
    </ActionForm>
  );
}

export function ApproveReplyButton({ jobId, replyId }: { jobId: string; replyId: string }) {
  return (
    <ActionForm action={approveReply} keepOpen>
      <Hidden name="job_id" value={jobId} />
      <Hidden name="reply_id" value={replyId} />
      <SubmitButton size="sm" pendingText="Approving…">Approve reply</SubmitButton>
    </ActionForm>
  );
}

export function ReplyEngineerUpload({ jobId, companyId, replyId }: { jobId: string; companyId: string; replyId: string }) {
  const router = useRouter();
  return (
    <DocumentUpload
      jobId={jobId}
      companyId={companyId}
      fixedKind="engineer_letter"
      label="Attach the engineer's letter"
      onUploaded={async (documentId) => {
        const r = await attachReplyEngineerLetter({ jobId, replyId, documentId });
        if (r.ok) toast.success(r.message);
        else toast.error(r.error);
        router.refresh();
      }}
    />
  );
}
