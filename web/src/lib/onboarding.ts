import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createCheckout, stripeConfigured } from "./stripe";

/*
 * Onboarding comes before sign-up: a visitor answers the company questions first, the answers wait
 * in a short-lived cookie while they create the account, and /onboarding/finish turns them into the
 * company. Signed-in people without a company skip the cookie and go straight to setUpCompany.
 */
export const ONBOARDING_COOKIE = "pd_onboarding";
export const ONBOARDING_COOKIE_OPTIONS = { maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax" as const, path: "/" };

export const COUNTIES = ["Wake", "Durham", "Johnston", "Chatham", "Harnett", "Franklin"] as const;
export const TRADES = ["Fences", "Sheds and outbuildings", "Decks", "Roofing", "Additions", "Other"] as const;

export interface OnboardingDraft {
  name: string;
  counties: string[];
  trades: string[];
  qualifier: string;
  phone: string;
  plan: "payg" | "contractor_pro";
}

/** Cleans whatever came in (a form, or a cookie that could have been edited). null = no company name. */
function clean(raw: { name?: unknown; counties?: unknown; trades?: unknown; qualifier?: unknown; phone?: unknown; plan?: unknown }): OnboardingDraft | null {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const list = (v: unknown, allowed: readonly string[]) => (Array.isArray(v) ? v.map(String).filter((x) => allowed.includes(x)) : []);
  const name = str(raw.name, 200);
  if (!name) return null;
  const counties = list(raw.counties, COUNTIES);
  return {
    name,
    counties: counties.length ? counties : ["Wake"],
    trades: list(raw.trades, TRADES),
    qualifier: str(raw.qualifier, 200),
    phone: str(raw.phone, 30),
    plan: raw.plan === "contractor_pro" ? "contractor_pro" : "payg",
  };
}

export function draftFromForm(f: FormData) {
  return clean({ name: f.get("name"), counties: f.getAll("county"), trades: f.getAll("trade"), qualifier: f.get("qualifier_name"), phone: f.get("phone"), plan: f.get("plan") });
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

/** Creates the company for the signed-in user and says where to go next (Stripe checkout or the app). */
export async function setUpCompany(supabase: SupabaseClient, d: OnboardingDraft): Promise<string | null> {
  const { data: companyId, error } = await supabase.rpc("create_company", { p_name: d.name });
  if (error || !companyId) return null;
  const id = String(companyId);
  await supabase.rpc("save_company_onboarding", { p_company: id, p_trades: d.trades, p_counties: d.counties });
  if (d.qualifier || d.phone) {
    await supabase.rpc("update_company_profile", { p_company: id, p_address_line: "", p_city: "", p_state: "NC", p_zip: "", p_phone: d.phone, p_email: "", p_qualifier_name: d.qualifier });
  }
  if (d.plan === "contractor_pro" && stripeConfigured()) {
    const { data: me } = await supabase.auth.getUser();
    try {
      return await createCheckout({ companyId: id, customerId: null, email: me.user?.email });
    } catch (e) {
      console.error("onboarding checkout failed", e instanceof Error ? e.message : e);
      // the company exists; they can choose the plan under Billing
    }
  }
  return "/permits";
}
