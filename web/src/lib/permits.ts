import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PERMIT_PRICE, PRO_MONTHLY_PERMITS } from "@/domain/plans";
import { createPermitCheckout, stripeConfigured, type PermitSubject } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Has this permit been paid for (by Pro allowance or by card)? Read AS THE USER. */
export async function permitPaid(supabase: SupabaseClient, subject: PermitSubject) {
  const { data } = await supabase.from("permit_charges").select("id").eq("subject_type", subject.type).eq("subject_id", subject.id).maybeSingle();
  return !!data;
}

export type UnlockResult = { kind: "unlocked" } | { kind: "checkout"; url: string } | { kind: "unavailable"; message: string };

/**
 * Unlock one permit's download. Contractor Pro uses one of the month's permits (the database counts
 * and serializes this); otherwise the contractor pays $39 through Stripe Checkout and comes back to
 * `returnPath`. Calling it again for a permit that's already paid is free.
 */
export async function unlockPermit(input: { companyId: string; subject: PermitSubject; returnPath: string; email?: string }): Promise<UnlockResult> {
  const admin = supabaseAdmin();
  const { data: outcome, error } = await admin.rpc("claim_permit", {
    p_company: input.companyId,
    p_subject_type: input.subject.type,
    p_subject_id: input.subject.id,
    p_monthly_limit: PRO_MONTHLY_PERMITS,
  });
  if (error) return { kind: "unavailable", message: "Couldn't unlock the permit. Try again." };
  if (outcome === "already" || outcome === "claimed") return { kind: "unlocked" };
  if (!stripeConfigured()) return { kind: "unavailable", message: `Payments aren't set up on this server yet, so the $${PERMIT_PRICE} permit can't be bought.` };
  const { data: company } = await admin.from("companies").select("stripe_customer_id").eq("id", input.companyId).single();
  try {
    const url = await createPermitCheckout({ companyId: input.companyId, subject: input.subject, customerId: company?.stripe_customer_id ?? null, email: input.email, returnPath: input.returnPath });
    return { kind: "checkout", url };
  } catch (e) {
    console.error("permit checkout failed", e instanceof Error ? e.message : e);
    return { kind: "unavailable", message: "Couldn't open checkout. Try again in a moment." };
  }
}
