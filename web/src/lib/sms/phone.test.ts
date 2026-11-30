import { describe, expect, it } from "vitest";
import { deadlineReminderSms, formatPhone, toE164 } from "./phone";

describe("phone numbers", () => {
  it.each([
    ["(305) 555-0123", "+13055550123"],
    ["305.555.0123", "+13055550123"],
    ["+1 305 555 0123", "+13055550123"],
    ["13055550123", "+13055550123"],
    ["555-0123", null],
    ["(105) 555-0123", null],
    ["+44 20 7946 0958", null],
  ])("%s → %s", (raw, want) => expect(toE164(raw)).toBe(want));
  it("formats for display", () => expect(formatPhone("+13055550123")).toBe("(305) 555-0123"));
});

describe("reminder text", () => {
  it("stays short, plain ASCII, and says how to stop", () => {
    const body = deadlineReminderSms({ address: "1420 SW 12th Ave", daysLeft: 2, dueOn: "2026-12-04", url: "https://permitdo.com/jobs/0f8c3a2e-1b4d-4c55-9a7e-3d2f1e0c9b8a" });
    expect(body).toContain("Reply STOP to opt out");
    expect(body).toContain("due in 2 days");
    expect(body.length).toBeLessThanOrEqual(200);
    expect(/^[\x20-\x7e]*$/.test(body)).toBe(true);
  });
});
