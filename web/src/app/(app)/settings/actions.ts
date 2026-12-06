"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { COUNTIES, TRADES } from "@/domain/company-profile";
import { deleteAccount } from "@/lib/account";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { describeError, errorCode } from "@/lib/messages";
import { supabaseServer } from "@/lib/supabase/server";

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
  const { supabase, companyId, role, companyName } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const name = get("name").slice(0, 200);
  if (!name) return failed("Enter the company's name.");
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
  if (name !== companyName) {
    const { error: renameError } = await supabase.rpc("rename_company", { p_company: companyId, p_name: name });
    if (renameError) return failed(describeError(errorCode(renameError)) ?? "Couldn't change the company name.");
  }
  revalidatePath("/", "layout");
  return done("Company details saved. They go on the next permit you finish.");
}

/** What the company builds and where it works (asked in onboarding). License holder only. */
export async function saveWork(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, companyId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  const trades = formData.getAll("trade").map(String).filter((t) => (TRADES as readonly string[]).includes(t));
  const counties = formData.getAll("county").map(String).filter((c) => (COUNTIES as readonly string[]).includes(c));
  if (!counties.length) return failed("Pick at least one county.");
  const { error } = await supabase.rpc("save_company_onboarding", { p_company: companyId, p_trades: trades, p_counties: counties });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't save that.");
  revalidatePath("/settings");
  return done("Saved");
}

/** Change the password: the current one is checked first, so a left-open laptop can't change it. */
export async function changePassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("password") ?? "");
  if (next.length < 8) return failed("Use a new password of at least 8 characters.");
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) return failed("Sign in again, then try that once more.");
  const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: current });
  if (wrong) return failed(wrong.code === "invalid_credentials" ? "That current password isn't right." : "Couldn't check your password. Try again.");
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return failed(error.code === "same_password" ? "Choose a password you haven't used here before." : error.code === "weak_password" ? "Choose a stronger password." : "Couldn't change the password. Try again.");
  return done("Password changed");
}

/** Delete the account for good. Typing DELETE is the confirmation. */
export async function deleteMyAccount(_: ActionState, formData: FormData): Promise<ActionState> {
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") return failed("Type DELETE to confirm.");
  const { userId } = await requireCompany();
  const r = await deleteAccount(userId);
  if (!r.ok) return failed(r.message);
  // The login is gone; clear this browser's session cookies too.
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  return done(undefined, "/", true);
}

/** Sign out on every phone and computer (for a lost phone, or a shared office computer). */
export async function signOutEverywhere(): Promise<void> {
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "global" });
  redirect("/login");
}

