"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { readFee, STATUSES } from "@/domain/service";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireAdmin, requireListedAdmin } from "@/lib/admin";
import { describeError, errorCode } from "@/lib/messages";
import { notifyContractor } from "@/lib/notify";
import { allowed, TOO_MANY } from "@/lib/rate-limit";

const get = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function refresh(jobId: string) {
  revalidatePath("/admin");
  revalidatePath(`/admin/jobs/${jobId}`);
  revalidatePath(`/jobs/${jobId}`);
  revalidatePath("/jobs");
}

export async function updateJob(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const jobId = get(f, "job");
  const status = get(f, "status");
  if (!(STATUSES as string[]).includes(status)) return failed("Pick a status.");
  const fee = readFee(get(f, "fee"));
  if (fee === undefined) return failed("Enter the town's fee as a dollar amount, like 75 or 124.50.");
  const inspection = get(f, "inspection_on");
  if (inspection && !/^\d{4}-\d{2}-\d{2}$/.test(inspection)) return failed("Enter the inspection date.");
  const { error } = await supabase.rpc("admin_update_job", { p_job: jobId, p_status: status, p_jurisdiction: get(f, "jurisdiction").slice(0, 100), p_permit_number: get(f, "permit_number").slice(0, 60), p_town_fee_cents: fee, p_inspection_on: inspection || null });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save that. Try again.");
  if (status !== get(f, "was")) after(() => notifyContractor(jobId, "status"));
  refresh(jobId);
  return done("Saved");
}

export async function messageContractor(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const jobId = get(f, "job");
  const body = get(f, "body").slice(0, 2000);
  if (!body) return failed("Type a message first.");
  const { error } = await supabase.rpc("admin_message", { p_job: jobId, p_body: body, p_needs_info: f.get("needs_info") === "yes" });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't send that. Try again.");
  after(() => notifyContractor(jobId, "message"));
  refresh(jobId);
  return done("Sent");
}

export async function addNote(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const jobId = get(f, "job");
  const body = get(f, "body").slice(0, 2000);
  if (!body) return failed("Type a note first.");
  const { error } = await supabase.rpc("admin_note", { p_job: jobId, p_body: body });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save that. Try again.");
  refresh(jobId);
  return done("Note saved");
}

export type EnrollState = ActionState & { factorId?: string; qr?: string; secret?: string };

/**
 * First time only: pairs an authenticator app with this login. Refused once one is paired, so
 * someone holding just the password can't add their own.
 */
export async function startPairing(_: EnrollState): Promise<EnrollState> {
  const { supabase, userId } = await requireListedAdmin();
  if (!(await allowed(`admin-pair:${userId}`, 3600, 10))) return failed(TOO_MANY);
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return failed("Couldn't check your sign-in. Try again.");
  if (factors.all.some((x) => x.status === "verified")) return failed("An authenticator is already paired. Enter its code instead.");
  // Clear half-finished tries: Supabase limits how many can wait.
  for (const x of factors.all) await supabase.auth.mfa.unenroll({ factorId: x.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "PermitDo", friendlyName: "Admin" });
  if (error || !data) return failed("Couldn't start. Check that authenticator apps are switched on in Supabase (Authentication, Multi-factor).");
  return { ...done(), factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Checks the six digits. Works for the first pairing and every sign-in after. */
export async function verifyCode(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, userId } = await requireListedAdmin();
  const code = get(f, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return failed("Enter the 6 digits from your authenticator app.");
  if (!(await allowed(`admin-code:${userId}`, 600, 8))) return failed(TOO_MANY);
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const paired = factors?.all.find((x) => x.status === "verified" && x.factor_type === "totp");
  // Only while nothing is paired may the form name the factor being set up.
  const factorId = paired?.id ?? factors?.all.find((x) => x.id === get(f, "factor"))?.id;
  if (!factorId) return failed("Pair your authenticator app first.");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return failed("That code didn't work. Wait for a new one and try again.");
  return done(undefined, "/admin", true);
}
