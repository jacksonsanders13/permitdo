"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { buildSnapshot, canonicalJson, type DepartmentProfile } from "@/domain/package/snapshot";
import { RULE_SET_VERSION } from "@/domain/rules/engine";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { loadJob } from "@/lib/job";
import { loadLifecycle } from "@/lib/lifecycle";
import { describeError, errorCode } from "@/lib/messages";
import { checksCurrent, openingResults, reviewNotes } from "@/lib/results";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { todayInFlorida } from "@/lib/dates";
import { unlockPermit } from "@/lib/permits";

type Prev = ActionState;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const fail = (err: { message?: string; code?: string } | null, fallback: string) => failed(describeError(errorCode(err)) ?? fallback);
const refresh = (jobId: string) => revalidatePath(`/jobs/${jobId}`);

// ---------------------------------------------------------------- permit (what's paid for)

/** Unlock this job's approved package downloads: one Contractor Pro permit, or a $39 Stripe checkout. */
export async function unlockJobPermit(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  const { data: pkg } = await supabase.from("package_versions").select("id").eq("job_id", jobId).eq("status", "approved").limit(1).maybeSingle();
  if (!pkg) return failed("Approve the package first.");
  const { data: me } = await supabase.auth.getUser();
  const r = await unlockPermit({ companyId, subject: { type: "job", id: jobId }, returnPath: `/jobs/${jobId}`, email: me.user?.email });
  if (r.kind === "unavailable") return failed(r.message);
  if (r.kind === "checkout") return done(undefined, r.url, true);
  refresh(jobId);
  return done("Package unlocked. Download it below.");
}

// ---------------------------------------------------------------- package

/**
 * Build a draft package from the current check results. Facts are read AS THE USER; the draft is
 * written by a server-only database command that re-checks the job is still exactly what was checked.
 */
export async function buildPackage(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, userId, companyName } = await requireCompany();
  const d = await loadJob(supabase, jobId);
  if (!d) return failed(describeError("NOT_FOUND")!);
  if (!checksCurrent(d)) return failed(describeError("STALE_CHECKS")!);
  const life = await loadLifecycle(supabase, jobId);
  // The package records each engineer's letter, so they have to be in before it's built.
  if (life.engineerItems.some((e) => e.status !== "resolved")) return failed(describeError("ENGINEER_ITEMS_OPEN")!);

  const [run, license, insurance, profile, company] = await Promise.all([
    supabase.from("check_runs").select("id, ran_at, facts_hash").eq("id", d.latestRun!.id).single(),
    supabase.from("licenses").select("number, license_type, expires_on").eq("company_id", d.job.company_id).order("expires_on", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("insurance_certs").select("kind, expires_on, created_at").eq("company_id", d.job.company_id).order("created_at", { ascending: false }),
    // The department's forms and checklist, as of the profile version the job was created under.
    supabase.from("jurisdiction_profiles").select("profile").eq("id", d.job.jurisdiction_profile_id).maybeSingle<{ profile: DepartmentProfile }>(),
    supabase.from("companies").select("address_line, city, state, zip, phone, email, qualifier_name").eq("id", d.job.company_id).maybeSingle(),
  ]);
  if (run.error || !run.data) return failed("Couldn't read the check results. Try again.");
  if (profile.error) return failed("Couldn't read the building department's requirements. Try again.");
  // Latest certificate of each kind (settings keeps history).
  const latestByKind = new Map<string, { kind: string; expires_on: string }>();
  for (const i of insurance.data ?? []) if (!latestByKind.has(i.kind)) latestByKind.set(i.kind, i);

  const snapshot = buildSnapshot({
    job: { ...d.job, jurisdictionName: d.job.jurisdictions?.name ?? "", jurisdictionCode: d.job.jurisdictions?.code ?? "" },
    profile: profile.data?.profile ?? null,
    companyName,
    company: company.data ?? null,
    license: license.data ?? null,
    insurance: [...latestByKind.values()],
    ruleSetVersion: RULE_SET_VERSION,
    checkRun: run.data,
    approvals: d.approvals,
    configs: d.configs,
    openings: d.openings,
    openingResults: openingResults(d),
    engineerItems: life.engineerItems,
    documents: life.documents,
    reviewNotes: reviewNotes(d),
  });
  const sha = createHash("sha256").update(canonicalJson(snapshot)).digest("hex");

  let admin;
  try {
    admin = supabaseAdmin();
  } catch {
    return failed(describeError("MISSING_SECRET_KEY")!);
  }
  const { error } = await admin.rpc("create_package_draft", {
    p_job: jobId,
    p_user: userId,
    p_expected_job_version: d.job.version,
    p_snapshot: snapshot,
    p_content_sha256: sha,
  });
  if (error) return fail(error, "Couldn't build the package. Try again.");
  refresh(jobId);
  return done("Package built. Review it, then the license holder approves it.");
}

/** Only the license holder, with an active verified license and current insurance (database guards G1–G5). */
export async function approvePackage(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("approve_package", { p_package_version_id: str(f, "package_id"), p_expected_job_version: Number(str(f, "job_version")) });
  if (error) return fail(error, "Couldn't approve the package. Try again.");
  refresh(jobId);
  return done("Package approved. File it on the city portal, then record the filing here.");
}

export async function recordSubmission(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const submittedOn = str(f, "submitted_on") || todayInFlorida();
  const { error } = await supabase.rpc("record_submission", {
    p_package_version_id: str(f, "package_id"),
    p_submitted_on: submittedOn,
    p_portal_confirmation: str(f, "portal_confirmation") || null,
  });
  if (error) return fail(error, "Couldn't record the filing. Try again.");
  const appNo = str(f, "city_application_no");
  if (appNo) {
    const { error: pErr } = await supabase.from("permits").update({ city_application_no: appNo }).eq("job_id", jobId);
    if (pErr) return fail(pErr, "Filing recorded, but the application number didn't save. Add it again.");
  }
  refresh(jobId);
  return done("Filing recorded");
}

export async function savePermitNumbers(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.from("permits").update({ city_application_no: str(f, "city_application_no") || null }).eq("job_id", jobId);
  if (error) return fail(error, "Couldn't save it. Try again.");
  refresh(jobId);
  return done("Saved");
}

export async function markIssued(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("mark_permit_issued", { p_job: jobId, p_permit_no: str(f, "permit_no"), p_issued_on: str(f, "issued_on") || todayInFlorida() });
  if (error) return fail(error, "Couldn't record the permit. Try again.");
  refresh(jobId);
  return done("Permit recorded as issued");
}

// ---------------------------------------------------------------- engineer items

/** Called by the upload form right after the letter is uploaded. */
export async function attachEngineerLetter(input: { jobId: string; itemId: string; documentId: string }): Promise<ActionState> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.from("engineer_items").update({ document_id: input.documentId }).eq("id", input.itemId).eq("job_id", input.jobId);
  if (error) return fail(error, "Couldn't attach the letter. Try again.");
  refresh(input.jobId);
  return done("Letter attached. The license holder acknowledges it next.");
}

export async function acknowledgeEngineer(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("acknowledge_engineer_item", { p_id: str(f, "item_id") });
  if (error) return fail(error, "Couldn't acknowledge it. Try again.");
  refresh(jobId);
  return done("Engineer's letter acknowledged");
}
