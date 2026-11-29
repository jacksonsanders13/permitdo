import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { statusFromStripe, verifyStripeSignature } = await import("./stripe");

const secret = "whsec_test";
const sign = (payload: string, t: number) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;

describe("verifyStripeSignature", () => {
  const payload = '{"id":"evt_1"}';
  const now = 1_800_000_000_000;
  const t = now / 1000;
  it("accepts a fresh, correctly signed payload", () => {
    expect(verifyStripeSignature(payload, sign(payload, t), secret, now)).toBe(true);
  });
  it("rejects a changed payload", () => {
    expect(verifyStripeSignature('{"id":"evt_2"}', sign(payload, t), secret, now)).toBe(false);
  });
  it("rejects a replay older than 5 minutes", () => {
    expect(verifyStripeSignature(payload, sign(payload, t - 301), secret, now)).toBe(false);
  });
  it("rejects a missing or malformed header", () => {
    expect(verifyStripeSignature(payload, null, secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, "garbage", secret, now)).toBe(false);
  });
});

describe("statusFromStripe", () => {
  it("maps Stripe subscription states to plan states", () => {
    expect(statusFromStripe("active")).toBe("active");
    expect(statusFromStripe("past_due")).toBe("past_due");
    expect(statusFromStripe("canceled")).toBe("canceled");
    expect(statusFromStripe("incomplete")).toBeNull();
  });
});
