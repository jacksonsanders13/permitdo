import { describe, expect, it } from "vitest";
import { entitlements, PERMIT_PRICE, permitPriceLabel, PLANS, PRO_MONTHLY_PERMITS } from "./plans";

describe("plans", () => {
  it("offers pay as you go and Contractor Pro, with Pro the highlighted pick", () => {
    expect(PLANS.map((p) => p.id)).toEqual(["payg", "contractor_pro"]);
    expect(PLANS[1].highlight).toBe(true);
    expect(PLANS[1].permitsIncluded).toBe(100);
  });

  it("makes Pro cheaper than pay as you go from the third permit of the month", () => {
    const pro = PLANS[1].priceMonthly!;
    expect(2 * PERMIT_PRICE).toBeLessThan(pro);
    expect(3 * PERMIT_PRICE).toBeGreaterThan(pro);
  });

  it("treats a live subscription as Pro, past due included", () => {
    expect(entitlements({ plan: "contractor_pro", plan_status: "active" }).pro).toBe(true);
    expect(entitlements({ plan: "contractor_pro", plan_status: "past_due" }).pro).toBe(true);
  });

  it("drops a canceled subscription back to pay as you go, and never locks anyone out", () => {
    const e = entitlements({ plan: "contractor_pro", plan_status: "canceled" });
    expect(e.pro).toBe(false);
    expect(e.plan.id).toBe("payg");
    expect(e.ai).toBe(true);
  });

  it("reads old plan ids as pay as you go", () => {
    expect(entitlements({ plan: "trial", plan_status: "trialing" }).plan.id).toBe("payg");
  });

  it("labels the download button with what it will cost", () => {
    const pro = entitlements({ plan: "contractor_pro", plan_status: "active" });
    expect(permitPriceLabel(pro, 0)).toBe("Uses 1 of your 100 permits left this month");
    expect(permitPriceLabel(pro, PRO_MONTHLY_PERMITS)).toBe("$39");
    expect(permitPriceLabel(entitlements({ plan: "payg", plan_status: "active" }), 0)).toBe("$39");
  });
});
