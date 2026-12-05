"use server";

import { revalidatePath } from "next/cache";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { describeError, errorCode } from "@/lib/messages";

export async function saveLicense(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId, memberId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const fields = {
    number: String(formData.get("number") ?? "").trim(),
    license_type: String(formData.get("license_type") ?? "CGC"),
    expires_on: String(formData.get("expires_on") ?? ""),
  };
  const { data: existing } = await supabase.from("licenses").select("id, number, license_type, expires_on").eq("member_id", memberId).limit(1).maybeSingle();
  // Don't write when nothing changed.
  if (existing && existing.number === fields.number && existing.license_type === fields.license_type && existing.expires_on === fields.expires_on) {
    return done("No changes");
  }
  const { error } = existing
    ? await supabase.from("licenses").update(fields).eq("id", existing.id)
    : await supabase.from("licenses").insert({ ...fields, company_id: companyId, member_id: memberId });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save the license.");
  revalidatePath("/settings");
  return done(existing ? "License updated" : "License added");
}

/** The contracting company's details, printed on permit applications. License holder only (checked in the database too). */
export async function saveCompanyDetails(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const state = get("state").toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) return failed("Enter the state as two letters, like NC.");
  if (get("zip") && !/^\d{5}(-\d{4})?$/.test(get("zip"))) return failed("Enter a 5-digit ZIP code.");
  if (get("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get("email"))) return failed("Enter a valid email address, or leave it blank.");
  const { error } = await supabase.rpc("update_company_profile", {
    p_company: companyId,
    p_address_line: get("address_line").slice(0, 200),
    p_city: get("city").slice(0, 100),
    p_state: state,
    p_zip: get("zip"),
    p_phone: get("phone").slice(0, 30),
    p_email: get("email").slice(0, 200),
    p_qualifier_name: get("qualifier_name").slice(0, 200),
  });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save the company details.");
  revalidatePath("/settings");
  return done("Company details saved. They go on the next permit you finish.");
}

