"use server";

import { revalidatePath } from "next/cache";
import { evaluate, openingOutcomes, RULE_SET_VERSION } from "@/domain/rules/engine";
import { jobVerdict } from "@/lib/verdict";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { loadJob, toFacts } from "@/lib/job";
import { describeError, errorCode } from "@/lib/messages";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Prev = ActionState;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => (str(f, k) === "" ? NaN : Number(str(f, k)));
const fail = (err: { message?: string; code?: string } | null, fallback: string) => failed(describeError(errorCode(err)) ?? fallback);
const refresh = (jobId: string) => revalidatePath(`/jobs/${jobId}`);

/** Parse "37 1/2", "37-1/2", "37.5" or "37" into inches. NaN if it can't. */
function inches(text: string): number {
  const m = text.trim().match(/^(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?$/);
  if (!m) return NaN;
  return Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
}

// ---------------------------------------------------------------- product approvals

function approvalFields(f: FormData): { values?: Record<string, unknown>; error?: string } {
  const source = str(f, "source") === "fl_pa" ? "fl_pa" : "miami_dade_noa";
  const number = str(f, "number");
  if (!number) return { error: "Enter the approval number." };
  const expires = str(f, "expires_on");
  // Every Miami-Dade NOA has an expiration date; leaving it blank guarantees a failed check (UTA FRC-003).
  if (source === "miami_dade_noa" && !expires) return { error: "Enter the NOA's expiration date. It's on the first page of the NOA." };
  const edition = num(f, "code_edition_year");
  return {
    values: {
      source,
      number,
      revision: str(f, "revision"),
      manufacturer: str(f, "manufacturer") || null,
      product_name: str(f, "product_name") || null,
      expires_on: expires || null,
      hvhz_approved: f.get("hvhz_approved") === "on",
      code_edition_year: Number.isFinite(edition) ? edition : null,
    },
  };
}

export async function addApproval(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  const parsed = approvalFields(f);
  if (parsed.error) return failed(parsed.error);
  const { error } = await supabase.from("product_approvals").insert({ company_id: companyId, job_id: jobId, ...parsed.values });
  if (error) return error.code === "23505" ? failed("That approval is already on this job.") : fail(error, "Couldn't add the approval.");
  refresh(jobId);
  return done(`Added ${parsed.values!.number}. Next, add the rating row this job uses.`);
}

export async function updateApproval(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const parsed = approvalFields(f);
  if (parsed.error) return failed(parsed.error);
  const { error } = await supabase.from("product_approvals").update(parsed.values!).eq("id", str(f, "id"));
  if (error) return fail(error, "Couldn't save the approval.");
  refresh(jobId);
  return done(`Saved ${parsed.values!.number}`);
}

// ---------------------------------------------------------------- rating rows

function configFields(f: FormData): { values?: Record<string, unknown>; error?: string } {
  const values = {
    max_width_in: inches(str(f, "max_width_in")),
    max_height_in: inches(str(f, "max_height_in")),
    rated_pos_psf: num(f, "rated_pos_psf"),
    rated_neg_psf: Math.abs(num(f, "rated_neg_psf")),
  };
  if (Object.values(values).some((v) => !Number.isFinite(v))) return { error: "Check the sizes and pressures. Sizes can be like 37 1/2." };
  if (!str(f, "label")) return { error: "Describe the row, e.g. Table 1, laminated glass." };
  return { values: { ...values, label: str(f, "label"), mullion_covered: f.get("mullion_covered") === "on" } };
}

export async function addConfig(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  const parsed = configFields(f);
  if (parsed.error) return failed(parsed.error);
  const { error } = await supabase.from("approval_configs").insert({ company_id: companyId, job_id: jobId, product_approval_id: str(f, "product_approval_id"), ...parsed.values });
  if (error) return fail(error, "Couldn't add the rating row.");
  refresh(jobId);
  return done("Rating row added");
}

export async function updateConfig(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const parsed = configFields(f);
  if (parsed.error) return failed(parsed.error);
  const { error } = await supabase.from("approval_configs").update(parsed.values!).eq("id", str(f, "id"));
  if (error) return fail(error, "Couldn't save the rating row.");
  refresh(jobId);
  return done("Rating row saved");
}

// ---------------------------------------------------------------- openings

function openingFields(f: FormData): { values?: Record<string, unknown>; error?: string } {
  const widthText = str(f, "width");
  const heightText = str(f, "height");
  const units = Math.max(1, Math.trunc(num(f, "unit_count")) || 1);
  const sizes = {
    width_in: inches(widthText),
    height_in: inches(heightText),
    required_pos_psf: num(f, "required_pos_psf"),
    required_neg_psf: Math.abs(num(f, "required_neg_psf")),
  };
  if (Object.values(sizes).some((v) => !Number.isFinite(v))) return { error: "Check the size and required pressures. Sizes can be like 37 1/2." };
  const mark = str(f, "mark").toUpperCase();
  if (!/^[A-Z]{1,2}[0-9]{1,3}$/.test(mark)) return { error: "Marks look like W1 or D2, as on the plans." };
  const zone = num(f, "wind_zone");
  return {
    values: {
      ...sizes,
      mark,
      opening_type: str(f, "opening_type"),
      wind_zone: zone === 4 || zone === 5 ? zone : null,
      width_text: widthText,
      height_text: heightText,
      unit_count: units,
      mulled: units > 1,
      approval_config_id: str(f, "approval_config_id") || null,
    },
  };
}

export async function addOpening(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  const parsed = openingFields(f);
  if (parsed.error) return failed(parsed.error);
  const { error } = await supabase.from("openings").insert({ company_id: companyId, job_id: jobId, ...parsed.values });
  if (error) return error.code === "23505" ? failed(`${parsed.values!.mark} is already on this job.`) : fail(error, "Couldn't add the opening.");
  refresh(jobId);
  return done(`Added ${parsed.values!.mark}`);
}

export async function updateOpening(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const parsed = openingFields(f);
  if (parsed.error) return failed(parsed.error);
  const { error } = await supabase.from("openings").update(parsed.values!).eq("id", str(f, "id"));
  if (error) return error.code === "23505" ? failed(`${parsed.values!.mark} is already on this job.`) : fail(error, "Couldn't save the opening.");
  refresh(jobId);
  return done(`Saved ${parsed.values!.mark}`);
}

export async function assignConfig(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.from("openings").update({ approval_config_id: str(f, "approval_config_id") || null }).eq("id", str(f, "opening_id"));
  if (error) return fail(error, "Couldn't change the rating row.");
  refresh(jobId);
  return done(`Updated ${str(f, "mark")}`);
}

// ---------------------------------------------------------------- delete, contract

export async function deleteRow(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const table = str(f, "table");
  if (!["openings", "approval_configs", "product_approvals"].includes(table)) return failed("That can't be deleted.");
  const { supabase } = await requireCompany();
  const { error } = await supabase.from(table).delete().eq("id", str(f, "row_id"));
  if (error) return fail(error, "Couldn't delete it.");
  refresh(jobId);
  return done(`Deleted ${str(f, "label")}`);
}

export async function setContractSigned(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const signed = str(f, "signed") === "true";
  const { supabase } = await requireCompany();
  const { error } = await supabase.from("jobs").update({ contract_signed_confirmed: signed }).eq("id", jobId);
  if (error) return fail(error, "Couldn't update the contract.");
  refresh(jobId);
  return done(signed ? "Signed contract confirmed" : "Contract marked as not signed");
}

// ---------------------------------------------------------------- checks

/**
 * Run the rules engine. Facts are read AS THE USER (proving they can see the job), the engine runs
 * here on the server, and the verdict is saved by a server-only database command that refuses if
 * the job changed in the meantime.
 */
export async function runChecks(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const loaded = await loadJob(supabase, jobId);
  if (!loaded) return failed(describeError("NOT_FOUND")!);
  // Nothing meaningful to check yet (UTA FRC-009): say what's missing instead of recording an empty run.
  if (loaded.configs.length === 0) return failed("Add a product approval and its rating row first.");
  if (loaded.openings.length === 0) return failed("Add at least one window or door first.");
  const facts = toFacts(loaded);
  const findings = evaluate(facts);

  let admin;
  try {
    admin = supabaseAdmin();
  } catch {
    return failed(describeError("MISSING_SECRET_KEY")!);
  }
  const { error } = await admin.rpc("record_check_run", {
    p_job: jobId,
    p_expected_job_version: loaded.job.version,
    p_rule_set_version: RULE_SET_VERSION,
    p_findings: findings.map((x) => ({
      ruleId: x.ruleId,
      outcome: x.outcome,
      messageCode: x.messageCode,
      mark: x.subject.kind === "opening" ? x.subject.mark : null,
      subject: x.subject,
      params: x.params,
    })),
  });
  if (error) return fail(error, "Couldn't save the check results. Try again.");
  refresh(jobId);

  // Same wording as the page headline (lib/verdict.ts), so the toast and the page always agree.
  const outcomes = Object.values(openingOutcomes(facts, findings));
  const verdict = jobVerdict({
    openings: outcomes.length,
    failing: outcomes.filter((o) => o === "fail").length,
    engineer: outcomes.filter((o) => o === "engineer").length,
    packageFailCodes: findings.filter((x) => x.subject.kind === "package" && x.outcome === "fail").map((x) => x.messageCode),
    reviewApprovals: new Set(findings.filter((x) => x.subject.kind === "approval" && x.outcome === "warn").map((x) => (x.subject.kind === "approval" ? x.subject.approvalKey : ""))).size,
  });
  return done(verdict.headline);
}
