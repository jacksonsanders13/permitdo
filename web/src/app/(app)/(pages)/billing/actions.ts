"use server";

import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { describeError } from "@/lib/messages";
import { createCheckout, createPortal, stripeConfigured } from "@/lib/stripe";

export async function startCheckout(_: ActionState, f: FormData): Promise<ActionState> {
  if (String(f.get("plan") ?? "") !== "contractor_pro") return failed("Pick a plan.");
  const { supabase, companyId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  if (!stripeConfigured()) return failed("Billing isn't set up yet. Contact PermitDo to start a plan.");
  const [{ data: company }, { data: me }] = await Promise.all([
    supabase.from("companies").select("stripe_customer_id, plan, plan_status").eq("id", companyId).single(),
    supabase.auth.getUser(),
  ]);
  // Already subscribed (or a renewal is being retried): manage it in the billing portal instead of
  // starting a second subscription that would bill twice.
  if (company?.plan === "contractor_pro" && (company.plan_status === "active" || company.plan_status === "past_due")) {
    return failed("You already have Contractor Pro. Use Manage billing to change or cancel it.");
  }
  try {
    const url = await createCheckout({ companyId, customerId: company?.stripe_customer_id ?? null, email: me.user?.email });
    return done(undefined, url, true);
  } catch (e) {
    console.error("checkout failed", e instanceof Error ? e.message : e);
    return failed("Couldn't open checkout. Try again in a moment.");
  }
}

export async function openPortal(): Promise<ActionState> {
  const { supabase, companyId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  if (!stripeConfigured()) return failed("Billing isn't set up yet.");
  const { data: company } = await supabase.from("companies").select("stripe_customer_id").eq("id", companyId).single();
  if (!company?.stripe_customer_id) return failed("There's no subscription to manage yet. Choose a plan first.");
  try {
    return done(undefined, await createPortal(company.stripe_customer_id), true);
  } catch {
    return failed("Couldn't open billing. Try again in a moment.");
  }
}
