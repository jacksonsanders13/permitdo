import { describe, expect, it } from "vitest";
import { daysBetween, isMissed, reminderStep } from "./reminders";

describe("reminderStep", () => {
  const due = "2026-12-15";
  it("stays quiet more than a week out", () => {
    expect(reminderStep("2026-12-07", due)).toBeNull();
  });
  it("sends the week-out reminder from 7 to 3 days before", () => {
    expect(reminderStep("2026-12-08", due)).toBe(7);
    expect(reminderStep("2026-12-12", due)).toBe(7);
  });
  it("sends the 2-day reminder on days 2 and 1", () => {
    expect(reminderStep("2026-12-13", due)).toBe(2);
    expect(reminderStep("2026-12-14", due)).toBe(2);
  });
  it("sends on the due date", () => {
    expect(reminderStep(due, due)).toBe(0);
  });
  it("sends one overdue note for up to 3 days, then stops", () => {
    expect(reminderStep("2026-12-16", due)).toBe(-1);
    expect(reminderStep("2026-12-18", due)).toBe(-1);
    expect(reminderStep("2026-12-19", due)).toBeNull();
  });
  it("counts days across a month boundary and DST", () => {
    expect(daysBetween("2026-10-30", "2026-11-02")).toBe(3);
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(2);
  });
  it("is missed only after the due date", () => {
    expect(isMissed(due, due)).toBe(false);
    expect(isMissed("2026-12-16", due)).toBe(true);
  });
});
