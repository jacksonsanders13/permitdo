"use server";

import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { describeError } from "@/lib/messages";
import { createCheckout, createPortal, stripeConfigured } from "@/lib/stripe";

export async function startCheckout(_: ActionState, f: FormData): Promise<ActionState> {
  const plan = String(f.get("plan") ?? "");
  if (plan !== "starter" && plan !== "pro" && plan !== "business") return failed("Pick a plan.");
  const { supabase, companyId, role } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);
  if (!stripeConfigured()) return failed("Billing isn't set up yet. Contact PermitDo to start a plan.");
  const [{ data: company }, { data: me }] = await Promise.all([
    supabase.from("companies").select("stripe_customer_id").eq("id", companyId).single(),
    supabase.auth.getUser(),
  ]);
  try {
    const url = await createCheckout({ companyId, plan, customerId: company?.stripe_customer_id ?? null, email: me.user?.email });
    return done(undefined, url, true);
  } catch (e) {
    console.error("checkout failed", e instanceof Error ? e.message : e);
    return failed("Couldn't open checkout. Try again in a moment.");
  }
}

export async function openPortal(_: ActionState): Promise<ActionState> {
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
