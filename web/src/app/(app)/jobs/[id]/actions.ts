"use server";

import { revalidatePath } from "next/cache";
import { evaluate, openingOutcomes, RULE_SET_VERSION } from "@/domain/rules/engine";
import { jobVerdict } from "@/lib/verdict";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { loadJob, toFacts } from "@/lib/job";
import { approvalFields as approvalFieldsOf, configFields as configFieldsOf, openingFields as openingFieldsOf } from "@/lib/fact-input";
import { describeError, errorCode } from "@/lib/messages";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Prev = ActionState;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => (str(f, k) === "" ? NaN : Number(str(f, k)));
const fail = (err: { message?: string; code?: string } | null, fallback: string) => failed(describeError(errorCode(err)) ?? fallback);
const refresh = (jobId: string) => revalidatePath(`/jobs/${jobId}`);

// Validation is shared with the AI confirm screen (lib/fact-input.ts), so both paths agree.
const approvalFields = (f: FormData) => approvalFieldsOf((k) => f.get(k));
const configFields = (f: FormData) => configFieldsOf((k) => f.get(k));
const openingFields = (f: FormData) => openingFieldsOf((k) => f.get(k));

// ---------------------------------------------------------------- product approvals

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
