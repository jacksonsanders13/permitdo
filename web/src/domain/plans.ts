/**
 * Plans and what each one allows. One table, so prices and limits change in one place.
 * Pricing (owner, 2026-11-29): three plans, the middle one the intended pick. Starter's limits and
 * Business's price make Pro the clear deal. Stripe price ids live in env (STRIPE_PRICE_*).
 * Never lock a company out of its existing jobs: limits only stop starting new ones.
 */
export type PlanId = "trial" | "starter" | "pro" | "business";
export type PlanStatus = "trialing" | "active" | "past_due" | "canceled";

export interface Plan {
  id: Exclude<PlanId, "trial">;
  name: string;
  priceMonthly: number;
  blurb: string;
  jobsPerMonth: number | null; // null = unlimited
  seats: number;
  ai: boolean;
  features: string[];
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    priceMonthly: 79,
    blurb: "For an occasional replacement job",
    jobsPerMonth: 3,
    seats: 1,
    ai: false,
    features: ["3 new jobs a month", "1 user", "Every window and door checked against its NOA", "Permit package PDF and checklist", "Enter NOAs and openings by hand"],
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 149,
    blurb: "For shops filing permits every week",
    jobsPerMonth: null,
    seats: 3,
    ai: true,
    highlight: true,
    features: ["Unlimited jobs", "3 users: you and your office staff", "AI reads NOA PDFs and wind calcs for you to confirm", "AI drafts replies to city comments", "Deadline reminders by email", "Everything in Starter"],
  },
  {
    id: "business",
    name: "Business",
    priceMonthly: 349,
    blurb: "For larger teams",
    jobsPerMonth: null,
    seats: 10,
    ai: true,
    features: ["Unlimited jobs", "10 users", "Everything in Pro", "A setup call to load your first jobs with you"],
  },
];

export const TRIAL_DAYS = 14;
/** The trial gives Pro's features. */
export const planFor = (id: PlanId): Plan => PLANS.find((p) => p.id === (id === "trial" ? "pro" : id))!;

export interface CompanyPlanState {
  plan: PlanId;
  plan_status: PlanStatus;
  trial_ends_at: string;
}

export interface Entitlements {
  active: boolean;
  plan: Plan;
  isTrial: boolean;
  trialDaysLeft: number | null;
  jobsPerMonth: number | null;
  seats: number;
  ai: boolean;
}

export function entitlements(c: CompanyPlanState, now = Date.now()): Entitlements {
  const isTrial = c.plan === "trial";
  const trialLeftMs = Date.parse(c.trial_ends_at) - now;
  const active = isTrial ? trialLeftMs > 0 : c.plan_status === "active" || c.plan_status === "past_due" || c.plan_status === "trialing";
  const plan = planFor(c.plan);
  return {
    active,
    plan,
    isTrial,
    trialDaysLeft: isTrial ? Math.max(0, Math.ceil(trialLeftMs / 86_400_000)) : null,
    jobsPerMonth: plan.jobsPerMonth,
    seats: plan.seats,
    ai: active && plan.ai,
  };
}

/** Why a new job can't be started, or null if it can. */
export function newJobBlocker(e: Entitlements, jobsThisMonth: number): "PLAN_INACTIVE" | "PLAN_LIMIT" | null {
  if (!e.active) return "PLAN_INACTIVE";
  if (e.jobsPerMonth !== null && jobsThisMonth >= e.jobsPerMonth) return "PLAN_LIMIT";
  return null;
}
