"use server";

import { redirect } from "next/navigation";
import { requireCompany } from "@/lib/company";
import { errorCode } from "@/lib/messages";

export async function createJob(formData: FormData) {
  const { supabase, companyId } = await requireCompany();
  const jurisdictionId = String(formData.get("jurisdiction_id") ?? "");
  const { data: profile } = await supabase
    .from("jurisdiction_profiles")
    .select("id")
    .eq("jurisdiction_id", jurisdictionId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!profile) redirect("/?error=INVALID_INPUT");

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
  if (error) redirect(`/?error=${errorCode(error)}`);
  redirect(`/jobs/${data.id}`);
}
