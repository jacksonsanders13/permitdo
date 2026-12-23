import { NextResponse, type NextRequest } from "next/server";
import { getSubscription, planForPrice, refundPayment, statusFromStripe, verifyStripeSignature, type StripeSubscription } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Stripe → PermitDo: keeps each company's plan in step with its subscription. Only signed requests
 * are accepted. Handling is idempotent (it sets state, never increments), so Stripe's retries are safe.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const payload = await req.text();
  if (!secret || !verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, unknown> } };
  const admin = supabaseAdmin();

  async function apply(sub: StripeSubscription, companyIdHint?: string | null) {
    const plan = planForPrice(sub.items.data[0]?.price.id);
    const status = statusFromStripe(sub.status);
    const companyId = sub.metadata?.company_id ?? companyIdHint ?? null;
    // An old subscription ending doesn't cancel the company's current one.
    if (status === "canceled") {
      const q = admin.from("companies").select("stripe_subscription_id");
      const { data: co } = companyId ? await q.eq("id", companyId).maybeSingle() : await q.eq("stripe_customer_id", sub.customer).maybeSingle();
      if (co?.stripe_subscription_id && co.stripe_subscription_id !== sub.id) return;
    }
    const patch: Record<string, unknown> = { stripe_customer_id: sub.customer, stripe_subscription_id: sub.id, plan_updated_at: new Date().toISOString() };
    if (plan) patch.plan = plan;
    if (status) patch.plan_status = status;
    const q = admin.from("companies").update(patch);
    const { error } = companyId ? await q.eq("id", companyId) : await q.eq("stripe_customer_id", sub.customer);
    if (error) throw new Error(error.message);
  }

  /**
   * Records a paid permit. If it was already paid (a second tab, or a Pro permit claimed meanwhile)
   * or the permit or company was deleted mid-checkout, the money goes back automatically.
   */
  async function recordPermit(sessionId: string, md: Record<string, string> | undefined, paymentIntent: string | undefined) {
    const type = md?.permit_subject_type;
    if (!md?.company_id || !md.permit_subject_id || (type !== "fill" && type !== "job" && type !== "request" && type !== "service")) return;
    const { data: outcome, error } = await admin.rpc("record_permit_payment", { p_company: md.company_id, p_subject_type: type, p_subject_id: md.permit_subject_id, p_session: sessionId });
    if (error) throw new Error(error.message);
    if ((outcome === "duplicate" || outcome === "missing") && paymentIntent) {
      await refundPayment(paymentIntent, outcome);
      console.warn("permit payment refunded", { sessionId, outcome });
    }
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as { id: string; mode?: string; payment_status?: string; subscription?: string; client_reference_id?: string; metadata?: Record<string, string>; payment_intent?: string };
        if (s.subscription) await apply(await getSubscription(s.subscription), s.client_reference_id);
        // A single permit: record it once the money is in (cards are "paid" at completion). A 100% off
        // promo code completes as "no_payment_required", with no payment to refund.
        if (s.mode === "payment" && (s.payment_status === "paid" || s.payment_status === "no_payment_required")) await recordPermit(s.id, s.metadata, s.payment_intent);
        break;
      }
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object as { id: string; mode?: string; metadata?: Record<string, string>; payment_intent?: string };
        if (s.mode === "payment") await recordPermit(s.id, s.metadata, s.payment_intent);
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        // Re-read from Stripe rather than trusting event order (events can arrive out of order).
        await apply(await getSubscription((event.data.object as { id: string }).id));
        break;
      default:
        break; // not used
    }
  } catch (e) {
    console.error("stripe webhook failed", event.type, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "handler failed" }, { status: 500 }); // Stripe retries
  }
  return NextResponse.json({ received: true });
}
