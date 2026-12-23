import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LICENSE_TYPES, TRADES } from "@/domain/company-profile";

/*
 * Onboarding comes before sign-up: a visitor answers the company questions first, the answers wait
 * in a short-lived cookie while they create the account, and /onboarding/finish turns them into the
 * company. Signed-in people without a company skip the cookie and go straight to setUpCompany.
 */
export const ONBOARDING_COOKIE = "pd_onboarding";
export const ONBOARDING_COOKIE_OPTIONS = { maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax" as const, path: "/" };


export interface OnboardingDraft {
  name: string;
  phone: string;
  trades: string[];
  qualifier: string;
  license: { type: string; number: string; expires: string } | null;
  address: string;
  city: string;
  zip: string;
}

/** Cleans whatever came in (a form, or a cookie that could have been edited). null = no company name. */
function clean(raw: Record<string, unknown>): OnboardingDraft | null {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = str(raw.name, 200);
  if (!name) return null;
  const lic = (raw.license ?? {}) as Record<string, unknown>;
  const number = str(lic.number, 40);
  const expires = str(lic.expires, 10);
  const zip = str(raw.zip, 10);
  return {
    name,
    phone: str(raw.phone, 30),
    trades: Array.isArray(raw.trades) ? raw.trades.map(String).filter((x) => (TRADES as readonly string[]).includes(x)) : [],
    qualifier: str(raw.qualifier, 200),
    // A license needs both; with only half of it, Settings asks again.
    license: number && /^\d{4}-\d{2}-\d{2}$/.test(expires) ? { type: (LICENSE_TYPES as readonly string[]).includes(String(lic.type)) ? String(lic.type) : "Other", number, expires } : null,
    address: str(raw.address, 200),
    city: str(raw.city, 100),
    zip: /^\d{5}(-\d{4})?$/.test(zip) ? zip : "",
  };
}

export function draftFromForm(f: FormData) {
  return clean({
    name: f.get("name"),
    phone: f.get("phone"),
    trades: f.getAll("trade"),
    qualifier: f.get("qualifier_name"),
    license: { type: f.get("license_type"), number: f.get("license_number"), expires: f.get("license_expires") },
    address: f.get("address_line"),
    city: f.get("city"),
    zip: f.get("zip"),
  });
}

export const encodeDraft = (d: OnboardingDraft) => encodeURIComponent(JSON.stringify(d));

export function decodeDraft(raw: string | undefined): OnboardingDraft | null {
  if (!raw) return null;
  try {
    return clean(JSON.parse(decodeURIComponent(raw)));
  } catch {
    return null;
  }
}

/** Creates the company for the signed-in user and says where to go next. */
export async function setUpCompany(supabase: SupabaseClient, d: OnboardingDraft): Promise<string | null> {
  const { data: companyId, error } = await supabase.rpc("create_company", { p_name: d.name });
  if (error || !companyId) return null;
  const id = String(companyId);
  const { data: me } = await supabase.auth.getUser();
  await Promise.all([
    supabase.rpc("save_company_onboarding", { p_company: id, p_trades: d.trades, p_counties: ["Wake"] }),
    supabase.rpc("update_company_profile", { p_company: id, p_address_line: d.address, p_city: d.city, p_state: "NC", p_zip: d.zip, p_phone: d.phone, p_email: me.user?.email ?? "", p_qualifier_name: d.qualifier }),
  ]);
  if (d.license && me.user) {
    const { data: member } = await supabase.from("members").select("id").eq("company_id", id).eq("user_id", me.user.id).maybeSingle();
    if (member) {
      const { error: licenseError } = await supabase.from("licenses").insert({ company_id: id, member_id: member.id, number: d.license.number, license_type: d.license.type, expires_on: d.license.expires });
      // The company exists either way; the license can be added in Settings.
      if (licenseError) console.error("onboarding license failed", licenseError.code);
    }
  }
  return "/jobs";
}
