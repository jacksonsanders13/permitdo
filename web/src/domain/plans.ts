/**
 * Plans and what each one allows. One table, so prices and limits change in one place.
 * Pricing (owner, 2026-12-03): pay as you go at $39 a permit, or Contractor Pro at $99 a month for up
 * to 100 permits (extra ones are $39 each). From the third permit a month, Pro costs less.
 * A "permit" is one finished download: a Quick fill PDF or a job's approved package. Starting jobs,
 * running checks and previews are free on both plans. Stripe price ids live in env.
 */
export type PlanId = "payg" | "contractor_pro";
export type PlanStatus = "trialing" | "active" | "past_due" | "canceled";

export const PERMIT_PRICE = 39;
export const PRO_MONTHLY_PERMITS = 100;

export interface Plan {
  id: PlanId;
  name: string;
  /** Monthly price; null for pay as you go. */
  priceMonthly: number | null;
  blurb: string;
  permitsIncluded: number;
  seats: number;
  features: string[];
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: "payg",
    name: "Pay as you go",
    priceMonthly: null,
    blurb: "For the odd permit",
    permitsIncluded: 0,
    seats: 2,
    features: [
      `$${PERMIT_PRICE} for each permit you download`,
      "Fill any permit form by voice or by typing",
      "Every window and door checked against its NOA",
      "Free until you download the finished permit",
      "2 users",
    ],
  },
  {
    id: "contractor_pro",
    name: "Contractor Pro",
    priceMonthly: 99,
    blurb: "For shops filing every week",
    permitsIncluded: PRO_MONTHLY_PERMITS,
    seats: 5,
    highlight: true,
    features: [
      `Up to ${PRO_MONTHLY_PERMITS} permits a month`,
      `Costs less than pay as you go from the 3rd permit`,
      "AI reads NOAs and drafts replies to city comments",
      "Deadline reminders by email and text",
      "5 users: you and your office staff",
      `Extra permits past ${PRO_MONTHLY_PERMITS} are $${PERMIT_PRICE} each`,
    ],
  },
];

export const planFor = (id: PlanId | string): Plan => PLANS.find((p) => p.id === id) ?? PLANS[0];

export interface CompanyPlanState {
  plan: PlanId | string;
  plan_status: PlanStatus | string;
}

export interface Entitlements {
  plan: Plan;
  /** Contractor Pro with a live subscription (past due still counts while Stripe retries). */
  pro: boolean;
  seats: number;
  ai: boolean;
}

export function entitlements(c: CompanyPlanState): Entitlements {
  const pro = c.plan === "contractor_pro" && (c.plan_status === "active" || c.plan_status === "past_due" || c.plan_status === "trialing");
  const plan = pro ? planFor("contractor_pro") : planFor("payg");
  // AI reading is on for everyone: Quick fill needs it, and a daily cap per company keeps spend in check.
  return { plan, pro, seats: plan.seats, ai: true };
}

/** What a permit download costs this company right now, for the button label. */
export function permitPriceLabel(e: Entitlements, proUsedThisMonth: number): string {
  if (e.pro && proUsedThisMonth < PRO_MONTHLY_PERMITS) return `Uses 1 of your ${PRO_MONTHLY_PERMITS - proUsedThisMonth} permits left this month`;
  return `$${PERMIT_PRICE}`;
}
