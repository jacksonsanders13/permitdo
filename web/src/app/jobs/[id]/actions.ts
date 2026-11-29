"use server";

import { redirect } from "next/navigation";
import { evaluate, RULE_SET_VERSION } from "@/domain/rules/engine";
import { requireCompany } from "@/lib/company";
import { loadJob, toFacts } from "@/lib/job";
import { errorCode } from "@/lib/messages";
import { supabaseAdmin } from "@/lib/supabase/admin";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => (str(f, k) === "" ? NaN : Number(str(f, k)));
const back = (jobId: string, error?: string): never => redirect(`/jobs/${jobId}${error ? `?error=${error}` : ""}`);

/** Parse "37 1/2", "37.5" or "37-1/2" into inches. Returns NaN if it can't. */
function inches(text: string): number {
  const m = text.trim().match(/^(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?$/);
  if (!m) return NaN;
  return Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
}

export async function addApproval(formData: FormData) {
  const jobId = str(formData, "job_id");
  const { supabase, companyId } = await requireCompany();
  const source = str(formData, "source") === "fl_pa" ? "fl_pa" : "miami_dade_noa";
  const edition = num(formData, "code_edition_year");
  const { error } = await supabase.from("product_approvals").insert({
    company_id: companyId,
    job_id: jobId,
    source,
    number: str(formData, "number"),
    revision: str(formData, "revision"),
    manufacturer: str(formData, "manufacturer") || null,
    product_name: str(formData, "product_name") || null,
    expires_on: str(formData, "expires_on") || null,
    hvhz_approved: formData.get("hvhz_approved") === "on",
    code_edition_year: Number.isFinite(edition) ? edition : null,
  });
  if (error) back(jobId, errorCode(error));
  back(jobId);
}

export async function addConfig(formData: FormData) {
  const jobId = str(formData, "job_id");
  const { supabase, companyId } = await requireCompany();
  const values = {
    max_width_in: inches(str(formData, "max_width_in")),
    max_height_in: inches(str(formData, "max_height_in")),
    rated_pos_psf: num(formData, "rated_pos_psf"),
    rated_neg_psf: Math.abs(num(formData, "rated_neg_psf")),
  };
  if (Object.values(values).some((v) => !Number.isFinite(v))) back(jobId, "INVALID_INPUT");
  const { error } = await supabase.from("approval_configs").insert({
    company_id: companyId,
    job_id: jobId,
    product_approval_id: str(formData, "product_approval_id"),
    label: str(formData, "label"),
    mullion_covered: formData.get("mullion_covered") === "on",
    ...values,
  });
  if (error) back(jobId, errorCode(error));
  back(jobId);
}

export async function addOpening(formData: FormData) {
  const jobId = str(formData, "job_id");
  const { supabase, companyId } = await requireCompany();
  const widthText = str(formData, "width");
  const heightText = str(formData, "height");
  const unitCount = Math.max(1, Math.trunc(num(formData, "unit_count")) || 1);
  const values = {
    width_in: inches(widthText),
    height_in: inches(heightText),
    required_pos_psf: num(formData, "required_pos_psf"),
    required_neg_psf: Math.abs(num(formData, "required_neg_psf")),
  };
  if (Object.values(values).some((v) => !Number.isFinite(v))) back(jobId, "INVALID_INPUT");
  const zone = num(formData, "wind_zone");
  const { error } = await supabase.from("openings").insert({
    company_id: companyId,
    job_id: jobId,
    mark: str(formData, "mark").toUpperCase(),
    opening_type: str(formData, "opening_type"),
    wind_zone: zone === 4 || zone === 5 ? zone : null,
    width_text: widthText,
    height_text: heightText,
    unit_count: unitCount,
    mulled: unitCount > 1,
    required_dp_source: str(formData, "required_dp_source") || null,
    approval_config_id: str(formData, "approval_config_id") || null,
    ...values,
  });
  if (error) back(jobId, errorCode(error));
  back(jobId);
}

export async function assignConfig(formData: FormData) {
  const jobId = str(formData, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase
    .from("openings")
    .update({ approval_config_id: str(formData, "approval_config_id") || null })
    .eq("id", str(formData, "opening_id"));
  if (error) back(jobId, errorCode(error));
  back(jobId);
}

export async function deleteRow(formData: FormData) {
  const jobId = str(formData, "job_id");
  const table = str(formData, "table");
  if (!["openings", "approval_configs", "product_approvals"].includes(table)) back(jobId, "INVALID_INPUT");
  const { supabase } = await requireCompany();
  const { error } = await supabase.from(table).delete().eq("id", str(formData, "row_id"));
  if (error) back(jobId, errorCode(error));
  back(jobId);
}

export async function setContractSigned(formData: FormData) {
  const jobId = str(formData, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.from("jobs").update({ contract_signed_confirmed: formData.get("signed") === "true" }).eq("id", jobId);
  if (error) back(jobId, errorCode(error));
  back(jobId);
}

/**
 * Run the rules engine. Facts are read AS THE USER (so they must be able to see the job),
 * the engine runs here on the server, and the verdict is recorded by a server-only database
 * command that refuses if the job changed in the meantime.
 */
export async function runChecks(formData: FormData) {
  const jobId = str(formData, "job_id");
  const { supabase } = await requireCompany();
  const loaded = await loadJob(supabase, jobId);
  if (!loaded) back(jobId, "NOT_FOUND");
  const findings = evaluate(toFacts(loaded!));

  let admin;
  try {
    admin = supabaseAdmin();
  } catch {
    back(jobId, "MISSING_SECRET_KEY");
  }
  const { error } = await admin!.rpc("record_check_run", {
    p_job: jobId,
    p_expected_job_version: loaded!.job.version,
    p_rule_set_version: RULE_SET_VERSION,
    p_findings: findings.map((f) => ({
      ruleId: f.ruleId,
      outcome: f.outcome,
      messageCode: f.messageCode,
      mark: f.subject.kind === "opening" ? f.subject.mark : null,
      subject: f.subject,
      params: f.params,
    })),
  });
  if (error) back(jobId, errorCode(error));
  back(jobId);
}
