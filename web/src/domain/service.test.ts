import { describe, expect, it } from "vitest";
import { authorizationText, canCancel, canPrep, isBillable, isJobKind, money, QUEUES, readFee, STATUSES } from "./service";

describe("the filing service", () => {
  it("puts every status in exactly one admin queue", () => {
    const all = QUEUES.flatMap(([, , s]) => [...s]) as string[];
    expect([...all].sort()).toEqual([...STATUSES].sort());
  });
  it("never lets a filed job be cancelled or an unfiled one be charged", () => {
    for (const s of STATUSES) expect(canCancel(s) && isBillable(s)).toBe(false);
    expect(isBillable("cancelled")).toBe(false);
  });
  it("only prepares what it has rules for", () => {
    expect(canPrep("fence")).toBe(true);
    expect(canPrep("plumbing")).toBe(false);
    expect(isJobKind("roof")).toBe(false);
  });
  it("reads and writes fees", () => {
    expect(readFee("$1,240.50")).toBe(124050);
    expect(readFee("75")).toBe(7500);
    expect(readFee("  ")).toBe(null);
    expect(readFee("about 75")).toBe(undefined);
    expect(readFee("-5")).toBe(undefined);
    expect(money(124050)).toBe("$1,240.50");
    expect(money(7500)).toBe("$75");
  });
  it("names the company in what it signs", () => {
    expect(authorizationText("Oak City Fence")[0]).toContain("Oak City Fence gives PermitDo permission");
  });
});
