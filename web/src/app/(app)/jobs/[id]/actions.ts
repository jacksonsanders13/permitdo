"use server";

import { revalidatePath } from "next/cache";
import { blockers, evaluate, openingOutcomes, RULE_SET_VERSION } from "@/domain/rules/engine";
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

export async function addApproval(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  const edition = num(f, "code_edition_year");
  const number = str(f, "number");
  if (!number) return failed("Enter the approval number.");
  const { error } = await supabase.from("product_approvals").insert({
    company_id: companyId,
    job_id: jobId,
    source: str(f, "source") === "fl_pa" ? "fl_pa" : "miami_dade_noa",
    number,
    revision: str(f, "revision"),
    manufacturer: str(f, "manufacturer") || null,
    product_name: str(f, "product_name") || null,
    expires_on: str(f, "expires_on") || null,
    hvhz_approved: f.get("hvhz_approved") === "on",
    code_edition_year: Number.isFinite(edition) ? edition : null,
  });
  if (error) return fail(error, "Couldn't add the approval.");
  refresh(jobId);
  return done(`Added ${number}`);
}

export async function addConfig(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  const values = {
    max_width_in: inches(str(f, "max_width_in")),
    max_height_in: inches(str(f, "max_height_in")),
    rated_pos_psf: num(f, "rated_pos_psf"),
    rated_neg_psf: Math.abs(num(f, "rated_neg_psf")),
  };
  if (Object.values(values).some((v) => !Number.isFinite(v))) return failed("Check the sizes and pressures. Sizes can be like 37 1/2.");
  const { error } = await supabase.from("approval_configs").insert({
    company_id: companyId,
    job_id: jobId,
    product_approval_id: str(f, "product_approval_id"),
    label: str(f, "label"),
    mullion_covered: f.get("mullion_covered") === "on",
    ...values,
  });
  if (error) return fail(error, "Couldn't add the rating row.");
  refresh(jobId);
  return done("Rating row added");
}

export async function addOpening(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  const widthText = str(f, "width");
  const heightText = str(f, "height");
  const units = Math.max(1, Math.trunc(num(f, "unit_count")) || 1);
  const values = {
    width_in: inches(widthText),
    height_in: inches(heightText),
    required_pos_psf: num(f, "required_pos_psf"),
    required_neg_psf: Math.abs(num(f, "required_neg_psf")),
  };
  if (Object.values(values).some((v) => !Number.isFinite(v))) return failed("Check the size and required pressures. Sizes can be like 37 1/2.");
  const mark = str(f, "mark").toUpperCase();
  const zone = num(f, "wind_zone");
  const { error } = await supabase.from("openings").insert({
    company_id: companyId,
    job_id: jobId,
    mark,
    opening_type: str(f, "opening_type"),
    wind_zone: zone === 4 || zone === 5 ? zone : null,
    width_text: widthText,
    height_text: heightText,
    unit_count: units,
    mulled: units > 1,
    required_dp_source: str(f, "required_dp_source") || null,
    approval_config_id: str(f, "approval_config_id") || null,
    ...values,
  });
  if (error) return error.code === "23505" ? failed(`${mark} is already on this job.`) : error.code === "23514" ? failed("Marks look like W1 or D2.") : fail(error, "Couldn't add the opening.");
  refresh(jobId);
  return done(`Added ${mark}`);
}

export async function assignConfig(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.from("openings").update({ approval_config_id: str(f, "approval_config_id") || null }).eq("id", str(f, "opening_id"));
  if (error) return fail(error, "Couldn't change the approval row.");
  refresh(jobId);
  return done(`Updated ${str(f, "mark")}`);
}

export async function deleteRow(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const table = str(f, "table");
  if (!["openings", "approval_configs", "product_approvals"].includes(table)) return failed("Can't delete that.");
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
  if (error) return fail(error, "Couldn't save the check results.");
  refresh(jobId);

  const outcomes = Object.values(openingOutcomes(facts, findings));
  const passing = outcomes.filter((o) => o === "pass" || o === "warn").length;
  const blocking = blockers(findings).length;
  return done(blocking === 0 ? `All ${outcomes.length} openings pass` : `${passing} of ${outcomes.length} openings pass, ${blocking} ${blocking === 1 ? "issue" : "issues"} to fix`);
}
