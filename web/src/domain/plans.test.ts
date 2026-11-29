import { describe, expect, it } from "vitest";
import { entitlements, newJobBlocker, PLANS } from "./plans";

const now = Date.parse("2026-12-01T12:00:00Z");

describe("plans", () => {
  it("makes Pro the highlighted middle plan, priced between the other two", () => {
    expect(PLANS.map((p) => p.id)).toEqual(["starter", "pro", "business"]);
    expect(PLANS[1].highlight).toBe(true);
    expect(PLANS[0].priceMonthly).toBeLessThan(PLANS[1].priceMonthly);
    expect(PLANS[1].priceMonthly).toBeLessThan(PLANS[2].priceMonthly);
  });

  it("gives a live trial Pro's features", () => {
    const e = entitlements({ plan: "trial", plan_status: "trialing", trial_ends_at: "2026-12-10T00:00:00Z" }, now);
    expect(e.active).toBe(true);
    expect(e.ai).toBe(true);
    expect(e.trialDaysLeft).toBe(9);
    expect(newJobBlocker(e, 50)).toBeNull();
  });

  it("stops new jobs when the trial ends, without touching anything else", () => {
    const e = entitlements({ plan: "trial", plan_status: "trialing", trial_ends_at: "2026-11-30T00:00:00Z" }, now);
    expect(e.active).toBe(false);
    expect(e.ai).toBe(false);
    expect(newJobBlocker(e, 0)).toBe("PLAN_INACTIVE");
  });

  it("caps Starter at 3 new jobs a month and gives it no AI", () => {
    const e = entitlements({ plan: "starter", plan_status: "active", trial_ends_at: "2026-11-01T00:00:00Z" }, now);
    expect(e.ai).toBe(false);
    expect(newJobBlocker(e, 2)).toBeNull();
    expect(newJobBlocker(e, 3)).toBe("PLAN_LIMIT");
  });

  it("keeps a past-due plan working (grace while Stripe retries the card)", () => {
    const e = entitlements({ plan: "pro", plan_status: "past_due", trial_ends_at: "2026-11-01T00:00:00Z" }, now);
    expect(e.active).toBe(true);
  });

  it("stops new jobs on a canceled plan", () => {
    const e = entitlements({ plan: "pro", plan_status: "canceled", trial_ends_at: "2026-11-01T00:00:00Z" }, now);
    expect(newJobBlocker(e, 0)).toBe("PLAN_INACTIVE");
  });
});
