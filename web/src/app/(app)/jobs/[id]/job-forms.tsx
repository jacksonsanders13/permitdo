"use client";

import { useRef, useState } from "react";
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
  updateJobDetails,
  updateOpening,
} from "./actions";

/** A rating row as the pickers show it: grouped under its NOA, with the numbers the fix depends on. */
export interface ConfigOption {
  id: string;
  /** "NOA 24-0312.05" */
  approval: string;
  /** "Table 1, laminated glass" */
  row: string;
  /** "up to 53 × 74 in, +70 / −70 psf" */
  spec: string;
}
const optionText = (c: ConfigOption) => `${c.row}, ${c.spec}`;

/** Options grouped by NOA, so the NOA isn't repeated in every option. `meets` marks rows that satisfy this opening. */
function RowOptions({ configs, meets, pendingId }: { configs: ConfigOption[]; meets?: { ids: string[]; mark: string }; pendingId?: string | null }) {
  const groups = [...new Set(configs.map((c) => c.approval))];
  return groups.map((g) => (
    <optgroup key={g} label={g}>
      {configs.filter((c) => c.approval === g).map((c) => (
        <option key={c.id} value={c.id}>
          {pendingId === c.id ? "Saving…" : optionText(c)}
          {/* "fits", not "meets" or "passes": a picking aid from size and ratings, not a verdict */}
          {meets?.ids.includes(c.id) ? ` (fits ${meets.mark})` : ""}
        </option>
      ))}
    </optgroup>
  ));
}

const Hidden = ({ name, value }: { name: string; value: string }) => <input type="hidden" name={name} value={value} />;

/**
 * The to-fix list's one-click fix: assigns the row PermitDo found for this opening. It only assigns;
 * the results go out of date and Run checks still decides (code decides, people approve).
 */
export function UseRowButton({ jobId, openingId, mark, configId, label, detail, disabled }: { jobId: string; openingId: string; mark: string; configId: string; label: string; detail: string; disabled?: boolean }) {
  return (
    <ActionForm action={assignConfig} keepOpen className="flex flex-col items-start gap-1 sm:items-end">
      <Hidden name="job_id" value={jobId} />
      <Hidden name="opening_id" value={openingId} />
      <Hidden name="mark" value={mark} />
      <Hidden name="approval_config_id" value={configId} />
      <SubmitButton intent="secondary" size="sm" disabled={disabled} pendingText="Assigning…">{label}</SubmitButton>
      <span className="max-w-64 text-xs text-ink-2 sm:text-right">{detail}</span>
    </ActionForm>
  );
}

export function RunChecksButton({ jobId, disabled, reason, secondary, className }: { jobId: string; disabled?: boolean; reason?: string; secondary?: boolean; className?: string }) {
  return (
    <ActionForm action={runChecks} keepOpen className={className ?? "flex flex-col items-start gap-1 sm:items-end"}>
      <Hidden name="job_id" value={jobId} />
      <SubmitButton size="lg" intent={secondary ? "secondary" : "primary"} disabled={disabled} pendingText="Checking…">Run checks</SubmitButton>
      {reason ? <span className="text-xs text-ink-2">{reason}</span> : null}
    </ActionForm>
  );
}

// ---------------------------------------------------------------- job details

export interface JobDetailsInitial {
  id: string;
  address_line: string;
  city: string;
  zip: string;
  folio: string | null;
  contract_value_cents: number | null;
  owner_name: string | null;
  owner_mailing_address: string | null;
  owner_phone: string | null;
  owner_email: string | null;
  owner_mailing_city: string | null;
  owner_mailing_state: string | null;
  owner_mailing_zip: string | null;
}

/** What the permit application asks for besides the openings: owner, folio, job value. */
export function JobDetailsForm({ job }: { job: JobDetailsInitial }) {
  return (
    <ActionForm action={updateJobDetails} className="flex flex-col gap-4">
      <Hidden name="job_id" value={job.id} />
      <Field label="Street address"><Input name="address_line" required autoComplete="street-address" defaultValue={job.address_line} /></Field>
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
        <Field label="City"><Input name="city" required defaultValue={job.city} /></Field>
        <Field label="ZIP"><Input name="zip" required pattern="\d{5}(-\d{4})?" inputMode="numeric" defaultValue={job.zip} /></Field>
      </div>
      <Field label="Property owner" hint="As on the deed or tax bill"><Input name="owner_name" maxLength={200} autoComplete="off" defaultValue={job.owner_name ?? ""} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Owner's phone"><Input name="owner_phone" type="tel" maxLength={30} autoComplete="off" defaultValue={job.owner_phone ?? ""} /></Field>
        <Field label="Owner's email"><Input name="owner_email" type="email" maxLength={200} autoComplete="off" defaultValue={job.owner_email ?? ""} /></Field>
      </div>
      <Field label="Owner's mailing address" hint="Leave blank if it's the job address"><Input name="owner_mailing_address" maxLength={300} autoComplete="off" defaultValue={job.owner_mailing_address ?? ""} /></Field>
      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_7.5rem] gap-3">
        <Field label="City"><Input name="owner_mailing_city" maxLength={100} autoComplete="off" defaultValue={job.owner_mailing_city ?? ""} /></Field>
        <Field label="State"><Input name="owner_mailing_state" maxLength={2} autoCapitalize="characters" autoComplete="off" defaultValue={job.owner_mailing_state ?? ""} /></Field>
        <Field label="ZIP"><Input name="owner_mailing_zip" pattern="\d{5}(-\d{4})?" inputMode="numeric" autoComplete="off" defaultValue={job.owner_mailing_zip ?? ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Folio number" hint="Property ID on the tax bill"><Input name="folio" defaultValue={job.folio ?? ""} /></Field>
        <Field label="Job value" hint="Dollars, from the contract"><Input name="contract_value" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={job.contract_value_cents == null ? "" : String(job.contract_value_cents / 100)} /></Field>
      </div>
      <SubmitButton pendingText="Saving…">Save details</SubmitButton>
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
      <Field label="Mark" hint="As on the plans, like W1 or D2"><Input name="mark" required autoCapitalize="characters" defaultValue={v?.mark} /></Field>
      <Field label="Type" hint="Like single hung or French door"><Input name="opening_type" required list="opening-types" defaultValue={v?.opening_type} /></Field>
      <datalist id="opening-types">
        <option value="Single hung" /><option value="Horizontal roller" /><option value="Casement" /><option value="Fixed" />
        <option value="French door" /><option value="Sliding glass door" />
      </datalist>
      <Field label="Width" hint="Inches, like 37 1/2"><Input name="width" required inputMode="decimal" defaultValue={v ? (v.width_text ?? String(Number(v.width_in))) : undefined} /></Field>
      <Field label="Height" hint="Inches"><Input name="height" required inputMode="decimal" defaultValue={v ? (v.height_text ?? String(Number(v.height_in))) : undefined} /></Field>
      <Field label="Required positive" hint="psf, from the wind calc"><Input name="required_pos_psf" required type="number" step="0.1" min="0" inputMode="decimal" defaultValue={v ? Number(v.required_pos_psf) : undefined} /></Field>
      <Field label="Required negative" hint="psf, as a positive number"><Input name="required_neg_psf" required type="number" step="0.1" min="0" inputMode="decimal" defaultValue={v ? Number(v.required_neg_psf) : undefined} /></Field>
      <Field label="Units" hint="2 or more means mulled"><Input name="unit_count" type="number" min="1" defaultValue={v?.unit_count ?? 1} /></Field>
      <Field label="Wind zone">
        <Select name="wind_zone" defaultValue={v?.wind_zone ? String(v.wind_zone) : ""}><option value="">Not set</option><option value="4">Zone 4 (wall)</option><option value="5">Zone 5 (corner)</option></Select>
      </Field>
      <Field label="Rating row" className="col-span-2" hint={configs.length ? "The row of its NOA that this window or door uses" : "Add a product approval and its rating row first, or pick one later"}>
        <Select name="approval_config_id" defaultValue={rowDefault} required={mustChoose}>
          <option value="" disabled={mustChoose}>{mustChoose ? "Choose a rating row" : "Pick later"}</option>
          <RowOptions configs={configs} />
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
      <Field label="Code edition" hint="Florida Building Code year on page 1. Without it, results show Review"><Input name="code_edition_year" type="number" min="2001" max="2100" defaultValue={v?.code_edition_year ?? undefined} /></Field>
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
      <Field label="Rated negative" hint="psf, as a positive number"><Input name="rated_neg_psf" required type="number" step="0.1" min="0" inputMode="decimal" defaultValue={v ? Number(v.rated_neg_psf) : undefined} /></Field>
      <Checkbox name="mullion_covered" label="This approval covers mullions" className="col-span-2" defaultChecked={v?.mullion_covered ?? false} />
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Saving…">{v ? "Save rating row" : "Add rating row"}</SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- inline controls

export function AssignConfig({ jobId, openingId, mark, current, configs, meets, disabled, className }: { jobId: string; openingId: string; mark: string; current: string | null; configs: ConfigOption[]; meets: string[]; disabled?: boolean; className?: string }) {
  const chosen = configs.find((c) => c.id === current);
  return (
    <ActionForm action={assignConfig} keepOpen className={className}>
      <Hidden name="job_id" value={jobId} />
      <Hidden name="opening_id" value={openingId} />
      <Hidden name="mark" value={mark} />
      <RowSelect mark={mark} current={current} configs={configs} meets={meets} disabled={disabled} />
      {/* The chosen row's numbers, readable without opening the menu. */}
      {/* each figure kept whole on one line ("+70 / −70 psf" never splits) */}
      {chosen ? (
        <span className="num mt-1 block text-xs text-ink-2">
          {[chosen.approval, ...chosen.spec.split(", ")].map((part, i) => (
            <span key={i} className="whitespace-nowrap">{i ? ", " : ""}{part}</span>
          ))}
        </span>
      ) : null}
    </ActionForm>
  );
}

/**
 * Saves as soon as a row is picked with the mouse or touch. With the keyboard, arrowing through a
 * closed select fires `change` on every keypress (Chromium on Windows), so keyboard changes save on
 * Enter or when focus leaves instead of on every step.
 */
function RowSelect({ mark, current, configs, meets, disabled }: { mark: string; current: string | null; configs: ConfigOption[]; meets: string[]; disabled?: boolean }) {
  const { pending } = useFormStatus();
  const viaKeyboard = useRef(false);
  const dirty = useRef(false);
  const save = (el: HTMLSelectElement) => {
    if (!dirty.current) return;
    dirty.current = false;
    el.form?.requestSubmit();
  };
  return (
    <Select
      name="approval_config_id"
      defaultValue={current ?? ""}
      disabled={disabled || pending}
      aria-busy={pending}
      aria-label={`Rating row for ${mark}`}
      className="h-10 w-full min-w-[12rem] truncate text-sm pointer-coarse:h-11"
      onPointerDown={() => (viaKeyboard.current = false)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          save(e.currentTarget);
        } else viaKeyboard.current = true;
      }}
      onChange={(e) => {
        dirty.current = true;
        if (!viaKeyboard.current) save(e.currentTarget);
      }}
      onBlur={(e) => save(e.currentTarget)}
    >
      <option value="">{configs.length ? "Pick a rating row" : "Add a rating row first"}</option>
      <RowOptions configs={configs} meets={{ ids: meets, mark }} pendingId={pending ? current : null} />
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
