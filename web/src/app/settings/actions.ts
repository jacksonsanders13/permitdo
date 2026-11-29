"use server";

import { redirect } from "next/navigation";
import { requireCompany } from "@/lib/company";
import { errorCode } from "@/lib/messages";

export async function saveLicense(formData: FormData) {
  const { supabase, companyId, memberId } = await requireCompany();
  const fields = {
    number: String(formData.get("number") ?? "").trim(),
    license_type: String(formData.get("license_type") ?? "CGC"),
    expires_on: String(formData.get("expires_on") ?? ""),
  };
  const { data: existing } = await supabase.from("licenses").select("id").eq("member_id", memberId).limit(1).maybeSingle();
  const { error } = existing
    ? await supabase.from("licenses").update(fields).eq("id", existing.id)
    : await supabase.from("licenses").insert({ ...fields, company_id: companyId, member_id: memberId });
  if (error) redirect(`/settings?error=${errorCode(error)}`);
  redirect("/settings?saved=1");
}

export async function saveInsurance(formData: FormData) {
  const { supabase, companyId } = await requireCompany();
  const { error } = await supabase.from("insurance_certs").insert({
    company_id: companyId,
    kind: String(formData.get("kind") ?? "general_liability"),
    expires_on: String(formData.get("expires_on") ?? ""),
  });
  if (error) redirect(`/settings?error=${errorCode(error)}`);
  redirect("/settings?saved=1");
}
