"use server";

import { revalidatePath } from "next/cache";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { describeError, errorCode } from "@/lib/messages";
import { toE164 } from "@/lib/sms/phone";

export async function saveLicense(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId, memberId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const fields = {
    number: String(formData.get("number") ?? "").trim(),
    license_type: String(formData.get("license_type") ?? "CGC"),
    expires_on: String(formData.get("expires_on") ?? ""),
  };
  const { data: existing } = await supabase.from("licenses").select("id, number, license_type, expires_on").eq("member_id", memberId).limit(1).maybeSingle();
  // Any member edit clears DBPR verification (by design), so don't write when nothing changed.
  if (existing && existing.number === fields.number && existing.license_type === fields.license_type && existing.expires_on === fields.expires_on) {
    return done("No changes");
  }
  const { error } = existing
    ? await supabase.from("licenses").update(fields).eq("id", existing.id)
    : await supabase.from("licenses").insert({ ...fields, company_id: companyId, member_id: memberId });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save the license.");
  revalidatePath("/settings");
  return done(existing ? "License updated. PermitDo will re-verify it." : "License added. PermitDo will verify it with DBPR.");
}

/** The contracting company's details, printed on permit applications. License holder only (checked in the database too). */
export async function saveCompanyDetails(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const state = get("state").toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) return failed("Enter the state as two letters, like FL.");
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
  return done("Company details saved. They go on the next package you build.");
}

/** Each member's own text-message reminders. Consent is an unticked box the member ticks themselves. */
export async function saveSms(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId } = await requireCompany();
  const raw = String(formData.get("phone") ?? "").trim();
  const optIn = formData.get("sms_opt_in") === "on";
  const phone = raw ? toE164(raw) : null;
  if (raw && !phone) return failed("Enter a US mobile number, like (305) 555-0123.");
  if (optIn && !phone) return failed("Enter your mobile number to get text reminders.");
  const { error } = await supabase.rpc("set_my_sms", { p_company: companyId, p_phone: phone, p_opt_in: optIn });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save your text reminder settings.");
  revalidatePath("/settings");
  return done(optIn ? "Text reminders on" : "Text reminders off");
}

export async function saveInsurance(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const { error } = await supabase.from("insurance_certs").insert({
    company_id: companyId,
    kind: String(formData.get("kind") ?? "general_liability"),
    expires_on: String(formData.get("expires_on") ?? ""),
  });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't add the certificate.");
  revalidatePath("/settings");
  return done("Certificate added");
}
