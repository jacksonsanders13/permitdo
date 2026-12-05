"use server";

import { failed, done, type ActionState } from "@/lib/action-state";
import { createCheckout, stripeConfigured } from "@/lib/stripe";
import { supabaseServer } from "@/lib/supabase/server";

const COUNTIES = ["Wake", "Durham", "Johnston", "Chatham", "Harnett", "Franklin"] as const;
const TRADES = ["Fences", "Sheds and outbuildings", "Decks", "Roofing", "Additions", "Other"] as const;

/**
 * Onboarding, all at once at the end: the company, where it works, what it builds, who holds the
 * license, and the plan. Contractor Pro goes on to Stripe checkout; pay as you go goes straight to work.
 */
export async function completeOnboarding(_: ActionState, f: FormData): Promise<ActionState> {
  const name = String(f.get("name") ?? "").trim().slice(0, 200);
  if (!name) return failed("Enter your company's name.");
  const counties = f.getAll("county").map(String).filter((c) => (COUNTIES as readonly string[]).includes(c));
  const trades = f.getAll("trade").map(String).filter((t) => (TRADES as readonly string[]).includes(t));
  const qualifier = String(f.get("qualifier_name") ?? "").trim().slice(0, 200);
  const phone = String(f.get("phone") ?? "").trim().slice(0, 30);
  const plan = String(f.get("plan") ?? "payg");

  const supabase = await supabaseServer();
  const { data: companyId, error } = await supabase.rpc("create_company", { p_name: name });
  if (error || !companyId) return failed("Couldn't create the company. Try again.");
  const id = String(companyId);
  await supabase.rpc("save_company_onboarding", { p_company: id, p_trades: trades, p_counties: counties.length ? counties : ["Wake"] });
  if (qualifier || phone) {
    await supabase.rpc("update_company_profile", { p_company: id, p_address_line: "", p_city: "", p_state: "NC", p_zip: "", p_phone: phone, p_email: "", p_qualifier_name: qualifier });
  }

  if (plan === "contractor_pro" && stripeConfigured()) {
    const { data: me } = await supabase.auth.getUser();
    try {
      return done(undefined, await createCheckout({ companyId: id, customerId: null, email: me.user?.email }), true);
    } catch (e) {
      console.error("onboarding checkout failed", e instanceof Error ? e.message : e);
      // the company exists; they can choose the plan under Billing
    }
  }
  // Full page load into the app layout (a client-side redirect across layouts stalls in Next 16 dev).
  return done(undefined, "/permits", true);
}
