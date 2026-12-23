"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { AUTHORIZATION_VERSION, authorizationText, FILING_PRICE, isBillable, isJobKind } from "@/domain/service";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { describeError, errorCode } from "@/lib/messages";
import { notifyAdmin } from "@/lib/notify";
import { allowed, allowedAll } from "@/lib/rate-limit";
import { loadJob } from "@/lib/service";
import { prepareJob } from "@/lib/service-prep";
import { createPermitCheckout, filingPaymentsOn } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/admin";

const get = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const BUSY = "That's a lot at once. Wait a minute, then try again.";

/** Send a job to PermitDo. The database checks membership; the prep then runs on what was written. */
export async function sendJob(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, companyId, userId } = await requireCompany();
  const kind = get(f, "kind");
  const address = get(f, "address").slice(0, 200);
  const description = get(f, "description").slice(0, 2000);
  if (!isJobKind(kind)) return failed("Pick what the job is.");
  if (!address) return failed("Enter the job's address.");
  if (!description) return failed("Say what the job is, like \"10 by 12 shed in the back left corner\".");
  if (!(await allowedAll([[`job:user:${userId}`, 60, 6], [`job:company:${companyId}`, 86400, 60]]))) return failed(BUSY);
  const { data: id, error } = await supabase.rpc("create_service_job", { p_company: companyId, p_kind: kind, p_address: address, p_description: description });
  if (error || !id) return failed(describeError(errorCode(error)) ?? "Couldn't send that job. Try again.");
  (await cookies()).delete(FIRST_PROMPT_COOKIE);
  await prepareJob({ companyId, userId, jobId: String(id) });
  after(() => notifyAdmin(String(id), "new"));
  revalidatePath("/jobs");
  return done("Job sent", `/jobs/${id}`);
}

export async function replyToJob(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, companyId, userId } = await requireCompany();
  const jobId = get(f, "job");
  const body = get(f, "body").slice(0, 2000);
  if (!body) return failed("Type your answer first.");
  if (!(await allowedAll([[`chat:user:${userId}`, 60, 20], [`chat:company:${companyId}`, 86400, 600]]))) return failed(BUSY);
  const { error } = await supabase.rpc("reply_service_job", { p_job: jobId, p_body: body });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't send that. Try again.");
  await prepareJob({ companyId, userId, jobId, said: body });
  after(() => notifyAdmin(jobId, "reply"));
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${jobId}`);
  return done();
}

export async function cancelJob(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireCompany();
  const jobId = get(f, "job");
  const { error } = await supabase.rpc("cancel_service_job", { p_job: jobId });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't cancel that. Try again.");
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${jobId}`);
  return done("Job cancelled");
}

/** The license holder signs once; every permit after that is covered. The exact words are stored. */
export async function signPermission(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, companyId, companyName, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const name = get(f, "signed_name").slice(0, 200);
  if (name.length < 2) return failed("Type your full name to sign.");
  if (f.get("agree") !== "yes") return failed("Tick the box to agree.");
  const { error } = await supabase.rpc("sign_filing_authorization", { p_company: companyId, p_name: name, p_statement: authorizationText(companyName).join("\n\n"), p_version: AUTHORIZATION_VERSION });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save your signature. Try again.");
  revalidatePath("/jobs");
  revalidatePath("/settings");
  return done("Signed. We can file for you now.");
}

export async function takeBackPermission(): Promise<ActionState> {
  const { supabase, companyId } = await requireCompany();
  const { error } = await supabase.rpc("revoke_filing_authorization", { p_company: companyId });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't change that. Try again.");
  revalidatePath("/jobs");
  revalidatePath("/settings");
  return done("Permission taken back. We won't file anything new.");
}

/** Pay for a permit that's been filed. Stripe's webhook records it. */
export async function payForJob(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, companyId, userId } = await requireCompany();
  const found = await loadJob(supabase, companyId, get(f, "job"));
  if (!found) return failed(describeError("NOT_FOUND")!);
  if (found.paid) return failed("This one is already paid.");
  if (!isBillable(found.job.status)) return failed("There's nothing to pay until it's filed.");
  if (!filingPaymentsOn()) return failed("Online payment isn't switched on yet. We'll send you an invoice.");
  if (!(await allowed(`pay:user:${userId}`, 600, 20))) return failed(BUSY);
  const [{ data: company }, { data: me }] = await Promise.all([supabaseAdmin().from("companies").select("stripe_customer_id").eq("id", companyId).single(), supabase.auth.getUser()]);
  try {
    const url = await createPermitCheckout({ companyId, subject: { type: "service", id: found.job.id }, customerId: company?.stripe_customer_id ?? null, email: me.user?.email, returnPath: `/jobs/${found.job.id}` });
    return done(undefined, url, true);
  } catch (e) {
    console.error("filing checkout failed", e instanceof Error ? e.message : e);
    return failed(`Couldn't open checkout for the $${FILING_PRICE}. Try again in a moment.`);
  }
}
