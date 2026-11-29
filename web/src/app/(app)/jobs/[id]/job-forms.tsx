"use client";

import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { addApproval, addConfig, addOpening, assignConfig, deleteRow, runChecks, setContractSigned } from "./actions";

export interface ConfigOption {
  id: string;
  label: string;
}

const Hidden = ({ jobId }: { jobId: string }) => <input type="hidden" name="job_id" value={jobId} />;

export function RunChecksButton({ jobId, disabled }: { jobId: string; disabled?: boolean }) {
  return (
    <ActionForm action={runChecks} keepOpen>
      <Hidden jobId={jobId} />
      <SubmitButton size="lg" disabled={disabled} pendingText="Checking…">Run checks</SubmitButton>
    </ActionForm>
  );
}

export function AddOpeningForm({ jobId, configs }: { jobId: string; configs: ConfigOption[] }) {
  return (
    <ActionForm action={addOpening} className="grid grid-cols-2 gap-4">
      <Hidden jobId={jobId} />
      <Field label="Mark" hint="As on the plans, e.g. W1 or D2"><Input name="mark" required placeholder="W1" autoCapitalize="characters" /></Field>
      <Field label="Type"><Input name="opening_type" required placeholder="Single hung" list="opening-types" /></Field>
      <datalist id="opening-types">
        <option value="Single hung" /><option value="Horizontal roller" /><option value="Casement" /><option value="Fixed" />
        <option value="French door" /><option value="Sliding glass door" />
      </datalist>
      <Field label="Width" hint="Inches. 37 1/2 works"><Input name="width" required inputMode="decimal" /></Field>
      <Field label="Height" hint="Inches"><Input name="height" required inputMode="decimal" /></Field>
      <Field label="Required positive" hint="psf, from the wind calc"><Input name="required_pos_psf" required type="number" step="0.1" min="0" inputMode="decimal" /></Field>
      <Field label="Required negative" hint="psf, as a positive number"><Input name="required_neg_psf" required type="number" step="0.1" inputMode="decimal" /></Field>
      <Field label="Units" hint="2 or more means mulled"><Input name="unit_count" type="number" min="1" defaultValue="1" /></Field>
      <Field label="Wind zone">
        <Select name="wind_zone" defaultValue=""><option value="">Not set</option><option value="4">Zone 4 (wall)</option><option value="5">Zone 5 (corner)</option></Select>
      </Field>
      <Field label="Product approval row" className="col-span-2" hint={configs.length ? undefined : "Add a product approval first, or assign one later."}>
        <Select name="approval_config_id" defaultValue="">
          <option value="">Assign later</option>
          {configs.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
      </Field>
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Adding…">Add opening</SubmitButton>
    </ActionForm>
  );
}

export function AddApprovalForm({ jobId }: { jobId: string }) {
  return (
    <ActionForm action={addApproval} className="grid grid-cols-2 gap-4">
      <Hidden jobId={jobId} />
      <Field label="Type" className="col-span-2">
        <Select name="source"><option value="miami_dade_noa">Miami-Dade NOA</option><option value="fl_pa">Florida Product Approval</option></Select>
      </Field>
      <Field label="Approval number" hint="24-0312.05 or FL12345"><Input name="number" required /></Field>
      <Field label="Revision" hint="FL approvals only, e.g. R3"><Input name="revision" /></Field>
      <Field label="Manufacturer"><Input name="manufacturer" /></Field>
      <Field label="Product"><Input name="product_name" /></Field>
      <Field label="Expires on"><Input name="expires_on" type="date" /></Field>
      <Field label="Code edition" hint="FBC year, e.g. 2023"><Input name="code_edition_year" type="number" min="2001" max="2100" /></Field>
      <Checkbox name="hvhz_approved" label="Approved for the High-Velocity Hurricane Zone" defaultChecked className="col-span-2" />
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Adding…">Add approval</SubmitButton>
    </ActionForm>
  );
}

export function AddConfigForm({ jobId, approvals }: { jobId: string; approvals: { id: string; label: string }[] }) {
  return (
    <ActionForm action={addConfig} className="grid grid-cols-2 gap-4">
      <Hidden jobId={jobId} />
      <Field label="Approval" className="col-span-2">
        <Select name="product_approval_id" required>
          {approvals.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </Select>
      </Field>
      <Field label="Row" className="col-span-2" hint="How the NOA describes it, e.g. Table 1, laminated glass, Type A anchors">
        <Input name="label" required />
      </Field>
      <Field label="Max width" hint="Inches"><Input name="max_width_in" required inputMode="decimal" /></Field>
      <Field label="Max height" hint="Inches"><Input name="max_height_in" required inputMode="decimal" /></Field>
      <Field label="Rated positive" hint="psf"><Input name="rated_pos_psf" required type="number" step="0.1" min="0" inputMode="decimal" /></Field>
      <Field label="Rated negative" hint="psf, as a positive number"><Input name="rated_neg_psf" required type="number" step="0.1" inputMode="decimal" /></Field>
      <Checkbox name="mullion_covered" label="This approval covers mullions" className="col-span-2" />
      <SubmitButton size="lg" className="col-span-2 mt-2" pendingText="Adding…">Add rating row</SubmitButton>
    </ActionForm>
  );
}

export function AssignConfig({ jobId, openingId, mark, current, configs, disabled }: { jobId: string; openingId: string; mark: string; current: string | null; configs: ConfigOption[]; disabled?: boolean }) {
  return (
    <ActionForm action={assignConfig} keepOpen>
      <Hidden jobId={jobId} />
      <input type="hidden" name="opening_id" value={openingId} />
      <input type="hidden" name="mark" value={mark} />
      <Select
        name="approval_config_id"
        defaultValue={current ?? ""}
        disabled={disabled}
        aria-label={`Product approval row for ${mark}`}
        className="h-9 w-full min-w-[14rem] truncate text-sm"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        <option value="">Not assigned</option>
        {configs.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </Select>
    </ActionForm>
  );
}

export function DeleteButton({ jobId, table, rowId, label, disabled }: { jobId: string; table: string; rowId: string; label: string; disabled?: boolean }) {
  return (
    <ActionForm action={deleteRow} keepOpen>
      <Hidden jobId={jobId} />
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="row_id" value={rowId} />
      <input type="hidden" name="label" value={label} />
      <SubmitButton intent="danger" size="sm" disabled={disabled} aria-label={`Delete ${label}`}>Delete</SubmitButton>
    </ActionForm>
  );
}

export function ContractToggle({ jobId, signed, disabled }: { jobId: string; signed: boolean; disabled?: boolean }) {
  return (
    <ActionForm action={setContractSigned} keepOpen>
      <Hidden jobId={jobId} />
      <input type="hidden" name="signed" value={signed ? "false" : "true"} />
      <SubmitButton intent={signed ? "quiet" : "secondary"} size="sm" disabled={disabled}>{signed ? "Mark not signed" : "Confirm signed"}</SubmitButton>
    </ActionForm>
  );
}
