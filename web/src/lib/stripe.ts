import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlanId, PlanStatus } from "@/domain/plans";

/**
 * Stripe over its REST API (hosted Checkout for the subscription and for single permits, the hosted
 * billing portal, and signed webhooks). PermitDo never sees card details. Configured by env:
 * STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_CONTRACTOR_PRO (monthly) and
 * STRIPE_PRICE_PERMIT (one-time, $39).
 */
const API = "https://api.stripe.com/v1";
const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_PRICE_CONTRACTOR_PRO && !!process.env.STRIPE_PRICE_PERMIT;

/** The plan a subscription's price stands for. Only Contractor Pro is a subscription. */
export function planForPrice(priceId: string | null | undefined): PlanId | null {
  return priceId && priceId === process.env.STRIPE_PRICE_CONTRACTOR_PRO ? "contractor_pro" : null;
}

export type PermitSubject = { type: "fill" | "job" | "request"; id: string };

/**
 * One-time checkout for a single permit. The webhook records the payment; the return URL only shows it.
 * Clicking Download again within the hour returns the same checkout (Stripe idempotency), so two tabs
 * can't become two charges. A payment that still lands twice is refunded by the webhook.
 */
export async function createPermitCheckout(input: { companyId: string; subject: PermitSubject; customerId: string | null; email: string | undefined; returnPath: string }) {
  const back = `${site()}${input.returnPath}`;
  const sep = back.includes("?") ? "&" : "?";
  const hour = Math.floor(Date.now() / 3_600_000);
  const body = {
    mode: "payment",
    line_items: { 0: { price: process.env.STRIPE_PRICE_PERMIT, quantity: 1 } },
    success_url: `${back}${sep}paid=1`,
    cancel_url: back,
    client_reference_id: input.companyId,
    customer: input.customerId ?? undefined,
    customer_email: input.customerId ? undefined : input.email,
    // Promo codes (e.g. one free permit per invited company). A 100% off code completes with no payment.
    allow_promotion_codes: "true",
    metadata: { company_id: input.companyId, permit_subject_type: input.subject.type, permit_subject_id: input.subject.id },
    payment_intent_data: { metadata: { company_id: input.companyId, permit_subject_type: input.subject.type, permit_subject_id: input.subject.id } },
  };
  try {
    return (await stripe<{ url: string }>("/checkout/sessions", body, "POST", `permit:${input.subject.type}:${input.subject.id}:${hour}`)).url;
  } catch (e) {
    // Same key, different details (say, a new email): make a fresh session instead.
    if (!/idempoten/i.test(e instanceof Error ? e.message : "")) throw e;
    return (await stripe<{ url: string }>("/checkout/sessions", body)).url;
  }
}

/** Refunds a checkout's payment in full (a permit paid twice, or one deleted mid-checkout). Safe to repeat. */
export async function refundPayment(paymentIntentId: string, why: "duplicate" | "missing") {
  await stripe("/refunds", { payment_intent: paymentIntentId, reason: why === "duplicate" ? "duplicate" : "requested_by_customer", metadata: { why } }, "POST", `refund:${paymentIntentId}`);
}

/** Every subscription this customer still has (for account deletion: cancel them all). */
export async function openSubscriptions(customerId: string): Promise<string[]> {
  const list = await stripe<{ data: { id: string; status: string }[] }>(`/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=100`);
  return list.data.filter((s) => !["canceled", "incomplete_expired"].includes(s.status)).map((s) => s.id);
}

export function statusFromStripe(s: string): PlanStatus | null {
  if (s === "active" || s === "trialing") return "active";
  if (s === "past_due" || s === "unpaid") return "past_due";
  if (s === "canceled" || s === "incomplete_expired") return "canceled";
  return null; // "incomplete", "paused": leave as is until Stripe settles it
}

/** Flattens {a: {b: 1}} into Stripe's form encoding: a[b]=1. */
function form(obj: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") form(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

async function stripe<T>(path: string, body?: Record<string, unknown>, method = body ? "POST" : "GET", idempotencyKey?: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: body ? form(body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe ${path}: ${json.error?.message ?? res.status}`);
  return json;
}

export async function createCheckout(input: { companyId: string; customerId: string | null; email: string | undefined }) {
  const session = await stripe<{ url: string }>("/checkout/sessions", {
    mode: "subscription",
    line_items: { 0: { price: process.env.STRIPE_PRICE_CONTRACTOR_PRO, quantity: 1 } },
    success_url: `${site()}/billing?checkout=success`,
    cancel_url: `${site()}/billing?checkout=canceled`,
    client_reference_id: input.companyId,
    customer: input.customerId ?? undefined,
    customer_email: input.customerId ? undefined : input.email,
    allow_promotion_codes: "true",
    metadata: { company_id: input.companyId },
    subscription_data: { metadata: { company_id: input.companyId } },
  });
  return session.url;
}

export async function createPortal(customerId: string) {
  const s = await stripe<{ url: string }>("/billing_portal/sessions", { customer: customerId, return_url: `${site()}/billing` });
  return s.url;
}

export interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  metadata?: Record<string, string>;
  items: { data: { price: { id: string } }[] };
}
export const getSubscription = (id: string) => stripe<StripeSubscription>(`/subscriptions/${id}`);

/** Ends a subscription now (account deletion). Already-canceled ones are fine. */
export async function cancelSubscriptionNow(id: string) {
  try {
    await stripe(`/subscriptions/${id}`, undefined, "DELETE");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/No such subscription|canceled/i.test(msg)) return;
    throw e;
  }
}

/**
 * Verifies a webhook's Stripe-Signature (t=…, v1=…): HMAC-SHA256 of "t.payload" with the endpoint
 * secret, compared in constant time, and no more than 5 minutes old (replay protection).
 */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, now = Date.now()): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest();
  return sigs.some((s) => {
    const got = Buffer.from(s, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}
