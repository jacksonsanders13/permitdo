"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import {
  addApproval,
  addConfig,
  addOpening,
  assignConfig,
  deleteRow,
  runChecks,
  setContractSigned,
  updateApproval,
  updateConfig,
  updateOpening,
} from "./actions";

export interface ConfigOption {
  id: string;
  label: string;
}

const Hidden = ({ name, value }: { name: string; value: string }) => <input type="hidden" name={name} value={value} />;

export function RunChecksButton({ jobId, disabled, reason }: { jobId: string; disabled?: boolean; reason?: string }) {
  return (
    <ActionForm action={runChecks} keepOpen className="flex flex-col items-start gap-1 sm:items-end">
      <Hidden name="job_id" value={jobId} />
      <SubmitButton size="lg" disabled={disabled} pendingText="Checking…">Run checks</SubmitButton>
      {reason ? <span className="text-xs text-ink-2">{reason}</span> : null}
    </ActionForm>
  );
}

// ---------------------------------------------------------------- opening

export interface OpeningInitial {
  id: string;
  mark: string;
  opening_type: string;
  width_text: string | null;
  height_text: string | null;
  width_in: number;
  height_in: number;
  required_pos_psf: number;
  required_neg_psf: number;
  unit_count: number;
  wind_zone: number | null;
  approval_config_id: string | null;
}

export function OpeningForm({ jobId, configs, initial }: { jobId: string; configs: ConfigOption[]; initial?: OpeningInitial }) {
  const v = initial;
  // Default rating row (UTA re-test R-04): the only one if there's one; a required choice if there are several.
  const rowDefault = v ? (v.approval_config_id ?? "") : configs.length === 1 ? configs[0].id : "";
  const mustChoose = !v && configs.length > 1;
  return (
    <ActionForm action={v ? updateOpening : addOpening} className="grid grid-cols-2 gap-4">
      <Hidden name="job_id" value={jobId} />
      {v ? <Hidden name="id" value={v.id} /> : null}
      <Field label="Mark" hint="As on the plans, e.g. W1 or D2"><Input name="mark" required placeholder="W1" autoCapitalize="characters" defaultValue={v?.mark} /></Field>
      <Field label="Type"><Input name="opening_type" required placeholder="Single hung" list="opening-types" defaultValue={v?.opening_type} /></Field>
      <datalist id="opening-types">
        <option value="Single hung" /><option value="Horizontal roller" /><option value="Casement" /><option value="Fixed" />
        <option value="French door" /><option value="Sliding glass door" />
      </datalist>
      <Field label="Width" hint="Inches, like 37 1/2"><Input name="width" required inputMode="decimal" defaultValue={v ? (v.width_text ?? String(Number(v.width_in))) : undefined} /></Field>
      <Field label="Height" hint="Inches"><Input name="height" required inputMode="decimal" defaultValue={v ? (v.height_text ?? String(Number(v.height_in))) : undefined} /></Field>
      <Field label="Required positive" hint="psf, from the wind calc"><Input name="required_pos_psf" required type="number" step="0.1" min="0" inputMode="decimal" defaultValue={v ? Number(v.required_pos_psf) : undefined} /></Field>
      <Field label="Required negative" hint="psf, as a positive number"><Input name="required_neg_psf" required type="number" step="0.1" inputMode="decimal" defaultValue={v ? Number(v.required_neg_psf) : undefined} /></Field>
      <Field label="Units" hint="2 or more means mulled"><Input name="unit_count" type="number" min="1" defaultValue={v?.unit_count ?? 1} /></Field>
      <Field label="Wind zone">
        <Select name="wind_zone" defaultValue={v?.wind_zone ? String(v.wind_zone) : ""}><option value="">Not set</option><option value="4">Zone 4 (wall)</option><option value="5">Zone 5 (corner)</option></Select>
      </Field>
      <Field label="Rating row" className="col-span-2" hint={configs.length ? "The row of its NOA that this window or door uses" : "Add a product approval and its rating row first, or pick one later"}>
        <Select name="approval_config_id" defaultValue={rowDefault} required={mustChoose}>
          <option value="" disabled={mustChoose}>{mustChoose ? "Choose a rating row" : "Pick later"}</option>
          {configs.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
      </Field>
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Saving…">{v ? "Save opening" : "Add opening"}</SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- product approval

export interface ApprovalInitial {
  id: string;
  source: "miami_dade_noa" | "fl_pa";
  number: string;
  revision: string;
  manufacturer: string | null;
  product_name: string | null;
  expires_on: string | null;
  hvhz_approved: boolean;
  code_edition_year: number | null;
}

export function ApprovalForm({ jobId, initial }: { jobId: string; initial?: ApprovalInitial }) {
  const v = initial;
  const [source, setSource] = useState<string>(v?.source ?? "miami_dade_noa");
  const isNoa = source === "miami_dade_noa";
  return (
    <ActionForm action={v ? updateApproval : addApproval} className="grid grid-cols-2 gap-4">
      <Hidden name="job_id" value={jobId} />
      {v ? <Hidden name="id" value={v.id} /> : null}
      <Field label="Type" className="col-span-2">
        <Select name="source" value={source} onChange={(e) => setSource(e.currentTarget.value)}>
          <option value="miami_dade_noa">Miami-Dade NOA</option>
          <option value="fl_pa">Florida Product Approval</option>
        </Select>
      </Field>
      <Field label="Approval number" className={isNoa ? "col-span-2" : undefined} hint={isNoa ? "Like 24-0312.05" : "Like FL12345"}><Input name="number" required defaultValue={v?.number} /></Field>
      {isNoa ? null : <Field label="Revision" hint="Like R3"><Input name="revision" defaultValue={v?.revision} /></Field>}
      <Field label="Expires on" hint={isNoa ? "Required, on page 1 of the NOA" : "Leave blank if none"}><Input name="expires_on" type="date" required={isNoa} defaultValue={v?.expires_on ?? undefined} /></Field>
      <Field label="Code edition" hint="Florida Building Code year on page 1. Without it, results show Review"><Input name="code_edition_year" type="number" min="2001" max="2100" placeholder="2023" defaultValue={v?.code_edition_year ?? undefined} /></Field>
      <Field label="Manufacturer"><Input name="manufacturer" defaultValue={v?.manufacturer ?? undefined} /></Field>
      <Field label="Product"><Input name="product_name" defaultValue={v?.product_name ?? undefined} /></Field>
      {/* Not pre-ticked: the contractor must confirm it from the document (UTA FRC-003). */}
      <Checkbox name="hvhz_approved" label="Approved for the High-Velocity Hurricane Zone (see page 1)" defaultChecked={v?.hvhz_approved ?? false} className="col-span-2" />
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Saving…">{v ? "Save approval" : "Add approval"}</SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- rating row

export interface ConfigInitial {
  id: string;
  product_approval_id: string;
  label: string;
  max_width_in: number;
  max_height_in: number;
  rated_pos_psf: number;
  rated_neg_psf: number;
  mullion_covered: boolean;
}

export function ConfigForm({ jobId, approvals, initial, approvalId }: { jobId: string; approvals: { id: string; label: string }[]; initial?: ConfigInitial; approvalId?: string }) {
  const v = initial;
  return (
    <ActionForm action={v ? updateConfig : addConfig} className="grid grid-cols-2 gap-4">
      <Hidden name="job_id" value={jobId} />
      {v ? <Hidden name="id" value={v.id} /> : null}
      {v ? null : (
        <Field label="Approval" className="col-span-2">
          <Select name="product_approval_id" required defaultValue={approvalId}>
            {approvals.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Row" className="col-span-2" hint="How the NOA describes it, like Table 1, laminated glass, Type A anchors">
        <Input name="label" required defaultValue={v?.label} />
      </Field>
      <Field label="Max width" hint="Inches"><Input name="max_width_in" required inputMode="decimal" defaultValue={v ? Number(v.max_width_in) : undefined} /></Field>
      <Field label="Max height" hint="Inches"><Input name="max_height_in" required inputMode="decimal" defaultValue={v ? Number(v.max_height_in) : undefined} /></Field>
      <Field label="Rated positive" hint="psf"><Input name="rated_pos_psf" required type="number" step="0.1" min="0" inputMode="decimal" defaultValue={v ? Number(v.rated_pos_psf) : undefined} /></Field>
      <Field label="Rated negative" hint="psf, as a positive number"><Input name="rated_neg_psf" required type="number" step="0.1" inputMode="decimal" defaultValue={v ? Number(v.rated_neg_psf) : undefined} /></Field>
      <Checkbox name="mullion_covered" label="This approval covers mullions" className="col-span-2" defaultChecked={v?.mullion_covered ?? false} />
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Saving…">{v ? "Save rating row" : "Add rating row"}</SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- inline controls

export function AssignConfig({ jobId, openingId, mark, current, configs, disabled, className }: { jobId: string; openingId: string; mark: string; current: string | null; configs: ConfigOption[]; disabled?: boolean; className?: string }) {
  return (
    <ActionForm action={assignConfig} keepOpen className={className}>
      <Hidden name="job_id" value={jobId} />
      <Hidden name="opening_id" value={openingId} />
      <Hidden name="mark" value={mark} />
      <RowSelect mark={mark} current={current} configs={configs} disabled={disabled} />
    </ActionForm>
  );
}

/** Saves on change; disabled with "Saving…" while the save is in flight (UTA re-test COS-003). */
function RowSelect({ mark, current, configs, disabled }: { mark: string; current: string | null; configs: ConfigOption[]; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Select
      name="approval_config_id"
      defaultValue={current ?? ""}
      disabled={disabled || pending}
      aria-busy={pending}
      aria-label={`Rating row for ${mark}`}
      className="h-9 w-full min-w-[11rem] truncate text-sm"
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
    >
      <option value="">{configs.length ? "Pick a rating row" : "Add a rating row first"}</option>
      {configs.map((c) => <option key={c.id} value={c.id}>{pending && c.id === current ? "Saving…" : c.label}</option>)}
    </Select>
  );
}

/**
 * Two-step delete (UTA FRC-001): the first click asks, naming anything else that will change.
 * Neutral until armed; red only at the moment of confirming (design.md: verdict colours are for results).
 */
export function ConfirmDelete({ jobId, table, rowId, label, consequence, disabled }: { jobId: string; table: string; rowId: string; label: string; consequence?: string; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <Button intent="quiet" size="sm" className="-mr-3" disabled={disabled} onClick={() => setArmed(true)} aria-label={`Delete ${label}`}>
        Delete
      </Button>
    );
  }
  return (
    <ActionForm action={deleteRow} keepOpen className="flex flex-col items-end gap-1">
      <Hidden name="job_id" value={jobId} />
      <Hidden name="table" value={table} />
      <Hidden name="row_id" value={rowId} />
      <Hidden name="label" value={label} />
      <div className="flex flex-nowrap items-center gap-2">
        <Button intent="quiet" size="sm" onClick={() => setArmed(false)}>Cancel</Button>
        <SubmitButton intent="danger" size="sm" pendingText="Deleting…">Delete {label}</SubmitButton>
      </div>
      {consequence ? <span className="max-w-64 text-right text-xs text-ink-2">{consequence}</span> : null}
    </ActionForm>
  );
}

export function ContractToggle({ jobId, signed, disabled, primary }: { jobId: string; signed: boolean; disabled?: boolean; primary?: boolean }) {
  return (
    <ActionForm action={setContractSigned} keepOpen>
      <Hidden name="job_id" value={jobId} />
      <Hidden name="signed" value={signed ? "false" : "true"} />
      <SubmitButton intent={signed ? "quiet" : primary ? "primary" : "secondary"} size="sm" className={signed ? "-mr-3" : undefined} disabled={disabled}>
        {signed ? "Mark not signed" : "Confirm signed contract"}
      </SubmitButton>
    </ActionForm>
  );
}
