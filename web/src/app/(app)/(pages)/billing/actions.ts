"use server";

import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { describeError } from "@/lib/messages";
import { createPortal, stripeConfigured } from "@/lib/stripe";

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
