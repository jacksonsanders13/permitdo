import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { JobFacts } from "@/domain/rules/types";
import { floridaDateOf, todayInFlorida } from "./dates";

export interface JobRow {
  id: string;
  company_id: string;
  jurisdiction_profile_id: string;
  address_line: string;
  city: string;
  zip: string;
  folio: string | null;
  contract_value_cents: number | null;
  contract_signed_confirmed: boolean;
  owner_name: string | null;
  owner_mailing_address: string | null;
  status: string;
  version: number;
  jurisdictions: { name: string; code: string } | null;
  owner_phone: string | null;
  owner_email: string | null;
  owner_mailing_city: string | null;
  owner_mailing_state: string | null;
  owner_mailing_zip: string | null;
  jurisdiction_profiles: { hvhz: boolean; current_code_edition_year: number } | null;
}
export interface ApprovalRow {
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
export interface ConfigRow {
  id: string;
  product_approval_id: string;
  label: string;
  max_width_in: number;
  max_height_in: number;
  rated_pos_psf: number;
  rated_neg_psf: number;
  mullion_covered: boolean;
}
export interface OpeningRow {
  id: string;
  mark: string;
  opening_type: string;
  wind_zone: number | null;
  width_in: number;
  height_in: number;
  width_text: string | null;
  height_text: string | null;
  unit_count: number;
  mulled: boolean;
  required_pos_psf: number;
  required_neg_psf: number;
  approval_config_id: string | null;
}

export interface FindingRow {
  rule_id: string;
  outcome: "pass" | "fail" | "engineer" | "warn";
  message_code: string;
  params: Record<string, unknown>;
  opening_id: string | null;
}

export const approvalKey = (a: Pick<ApprovalRow, "source" | "number" | "revision">) => `${a.source}:${a.number}:${a.revision}`;

/** Everything on the job page, read AS THE USER (row-level security applies). Null if not visible. */
export async function loadJob(supabase: SupabaseClient, jobId: string) {
  // jobs has two foreign keys to jurisdiction_profiles (the plain one and the composite
  // "profile belongs to this jurisdiction" one), so the embed must name which to follow.
  const { data: job, error } = await supabase
    .from("jobs")
    .select("*, jurisdictions(name, code), jurisdiction_profiles!jobs_jurisdiction_profile_id_fkey(hvhz, current_code_edition_year)")
    .eq("id", jobId)
    .maybeSingle<JobRow>();
  if (error) throw new Error(`Loading job failed: ${error.message}`);
  if (!job) return null;

  const [approvals, configs, openings, licenses, insurance, runs] = await Promise.all([
    supabase.from("product_approvals").select("*").eq("job_id", jobId).order("number").returns<ApprovalRow[]>(),
    supabase.from("approval_configs").select("*").eq("job_id", jobId).order("label").returns<ConfigRow[]>(),
    supabase.from("openings").select("*").eq("job_id", jobId).order("mark").returns<OpeningRow[]>(),
    supabase.from("licenses").select("expires_on, verified_at").eq("company_id", job.company_id).order("expires_on", { ascending: false }).limit(1),
    supabase.from("insurance_certs").select("kind, expires_on").eq("company_id", job.company_id),
    supabase.from("check_runs").select("id, job_version, ran_at").eq("job_id", jobId).order("seq", { ascending: false }).limit(1),
  ]);

  // Never turn a failed query into an empty list: that hides bugs as "no data".
  for (const r of [approvals, configs, openings, licenses, insurance, runs]) {
    if (r.error) throw new Error(`Loading job data failed: ${r.error.message}`);
  }
  const latestRun = runs.data?.[0] ?? null;
  let findings: unknown[] = [];
  if (latestRun) {
    const f = await supabase.from("findings").select("rule_id, outcome, message_code, params, opening_id").eq("check_run_id", latestRun.id);
    if (f.error) throw new Error(`Loading findings failed: ${f.error.message}`);
    findings = f.data;
  }

  return {
    job,
    approvals: approvals.data ?? [],
    configs: configs.data ?? [],
    openings: openings.data ?? [],
    license: licenses.data?.[0] ?? null,
    insurance: insurance.data ?? [],
    latestRun,
    findings: findings as FindingRow[],
  };
}

export type LoadedJob = NonNullable<Awaited<ReturnType<typeof loadJob>>>;

/** Convert what the user can see into the rules engine's input. */
export function toFacts(d: LoadedJob, fbcLookups: JobFacts["fbcLookups"] = {}): JobFacts {
  const keyById = new Map(d.approvals.map((a) => [a.id, approvalKey(a)]));
  return {
    checkDate: todayInFlorida(),
    jurisdiction: {
      hvhz: d.job.jurisdiction_profiles?.hvhz ?? true,
      currentCodeEditionYear: d.job.jurisdiction_profiles?.current_code_edition_year ?? 2023,
    },
    company: {
      licenseExpiresOn: d.license?.expires_on ?? null,
      licenseVerifiedOn: d.license?.verified_at ? floridaDateOf(d.license.verified_at) : null,
      insurance: d.insurance.map((i) => ({ kind: i.kind, expiresOn: i.expires_on })),
    },
    contractSignedConfirmed: d.job.contract_signed_confirmed,
    approvals: d.approvals.map((a) => ({
      key: approvalKey(a),
      source: a.source,
      number: a.number,
      revision: a.revision,
      expiresOn: a.expires_on,
      hvhzApproved: a.hvhz_approved,
      codeEditionYear: a.code_edition_year,
    })),
    configs: d.configs.map((c) => ({
      id: c.id,
      approvalKey: keyById.get(c.product_approval_id) ?? "",
      label: c.label,
      maxWidthIn: Number(c.max_width_in),
      maxHeightIn: Number(c.max_height_in),
      ratedPosPsf: Number(c.rated_pos_psf),
      ratedNegPsf: Number(c.rated_neg_psf),
      mullionCovered: c.mullion_covered,
    })),
    openings: d.openings.map((o) => ({
      mark: o.mark,
      widthIn: Number(o.width_in),
      heightIn: Number(o.height_in),
      unitCount: o.unit_count,
      mulled: o.mulled,
      requiredPosPsf: Number(o.required_pos_psf),
      requiredNegPsf: Number(o.required_neg_psf),
      configId: o.approval_config_id,
    })),
    // floridabuilding.org results (lib/fbc.ts), fetched by runChecks; anything missing reads "not verified".
    fbcLookups,
  };
}
