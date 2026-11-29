"use server";

import { cookies } from "next/headers";
import { done, failed, type ActionState } from "@/lib/action-state";
import { FIRST_ADDRESS_COOKIE } from "@/lib/first-address";
import { requireCompany } from "@/lib/company";
import { describeError, errorCode } from "@/lib/messages";
import { newJobBlocker } from "@/domain/plans";
import { companyEntitlements, jobsThisMonth } from "@/lib/plan";

export async function createJob(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId } = await requireCompany();
  // Plan limits stop new jobs only; the database enforces the same rule (migration 1200).
  const blocker = newJobBlocker(await companyEntitlements(supabase, companyId), await jobsThisMonth(supabase, companyId));
  if (blocker) return failed(describeError(blocker)!);
  const jurisdictionId = String(formData.get("jurisdiction_id") ?? "");
  const { data: profile, error: pErr } = await supabase
    .from("jurisdiction_profiles")
    .select("id")
    .eq("jurisdiction_id", jurisdictionId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (pErr || !profile) return failed("Pick a building department.");

  const dollars = String(formData.get("contract_value") ?? "").trim();
  const { data, error } = await supabase
    .from("jobs")
    .insert({
      company_id: companyId,
      jurisdiction_id: jurisdictionId,
      jurisdiction_profile_id: profile.id,
      address_line: String(formData.get("address_line") ?? "").trim(),
      city: String(formData.get("city") ?? "").trim(),
      zip: String(formData.get("zip") ?? "").trim(),
      folio: String(formData.get("folio") ?? "").trim() || null,
      contract_value_cents: dollars ? Math.round(Number(dollars) * 100) : null,
    })
    .select("id")
    .single();
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't create the job.");
  (await cookies()).delete(FIRST_ADDRESS_COOKIE); // the landing-page address has been used
  // Return instead of redirect() so the sheet closes before we leave this page.
  return done("Job created", `/jobs/${data.id}`);
}
