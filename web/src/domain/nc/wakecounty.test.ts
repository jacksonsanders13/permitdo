import { describe, expect, it } from "vitest";
import { rulesFor } from "./jurisdictions";
import { analyzeLot, type LotInput } from "./lot";
import { placeShed, planFence, readPlacement } from "./placement";
import { WAKE_COUNTY, wakeDistrict, wakeShed, wakeShedPermit } from "./wakecounty";

/** 100 x 200 ft lot facing Oak Rd (south), 50 x 40 ft house 40 ft back. */
const house = [{ x: 1025, y: 2040 }, { x: 1075, y: 2040 }, { x: 1075, y: 2080 }, { x: 1025, y: 2080 }];
const lotInput = (extra: Partial<LotInput> = {}): LotInput => ({
  ring: [{ x: 1000, y: 2000 }, { x: 1100, y: 2000 }, { x: 1100, y: 2200 }, { x: 1000, y: 2200 }, { x: 1000, y: 2000 }],
  streets: [{ name: "OAK RD", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }],
  buildings: [house],
  siteStreet: "OAK",
  ...extra,
});
const R30 = { zoning: "CU-R-30", heatedArea: 2000 };
const shed = { width: 10, depth: 12, height: 10 };
const shack = (x: number, y: number) => [{ x, y }, { x: x + 8, y }, { x: x + 8, y: y + 8 }, { x, y: y + 8 }];
const fails = (fs: { level: string; message: string }[]) => fs.filter((f) => f.level === "fail");

describe("unincorporated Wake County is registered", () => {
  it("looks up by Wake jurisdiction code and covers the residential districts", () => {
    expect(rulesFor("WC")?.name).toBe("Wake County");
    expect(wakeDistrict("CU-R-30")).toBe("R-30");
    for (const z of ["R-80W", "R-40", "CU-R-20", "CZ-R-5"]) expect(WAKE_COUNTY.unsupportedZoning(z), z).toBeNull();
    expect(WAKE_COUNTY.unsupportedZoning("GB")).not.toBeNull();
  });
});

describe("Wake County sheds (UDO 4-70-1)", () => {
  const lot = analyzeLot(lotInput());
  it("places a shed 5 ft from the side and rear lines, passing every rule", () => {
    const p = placeShed(lot, shed, readPlacement("back left corner"), WAKE_COUNTY, R30);
    expect(p.rect).not.toBeNull();
    expect(p.gaps!.left).toBeGreaterThanOrEqual(4.95);
    expect(p.gaps!.rear).toBeGreaterThanOrEqual(4.95);
    expect(p.gaps!.rear).toBeLessThan(6);
    expect(fails(p.findings)).toEqual([]);
  });
  it("can't be nearer the street than the house", () => {
    const h = lot.house!;
    const fs = wakeShed(lot, { u0: h.u0 - 20, u1: h.u0 - 10, v0: h.v0 - 10, v1: h.v0 + 2 }, shed, R30);
    expect(fails(fs).some((f) => /nearer the street than the house/.test(f.message))).toBe(true);
  });
  it("only needs 50 ft from the street when the house sits farther back", () => {
    const deep = analyzeLot(lotInput({ buildings: [[{ x: 1025, y: 2090 }, { x: 1075, y: 2090 }, { x: 1075, y: 2130 }, { x: 1025, y: 2130 }]] }));
    const h = deep.house!;
    const fs = wakeShed(deep, { u0: h.u0 - 20, u1: h.u0 - 10, v0: 55, v1: 67 }, shed, R30);
    expect(fails(fs)).toEqual([]);
    expect(fs.find((f) => f.message.includes("front lot line"))?.message).toMatch(/needs at least 50 ft/);
  });
  it("is 15 ft and one story at most within 10 ft of a neighbor's line", () => {
    const tall = { width: 10, depth: 12, height: 18 };
    const p = placeShed(lot, tall, readPlacement("back left corner"), WAKE_COUNTY, R30);
    expect(p.rect).not.toBeNull();
    expect(p.gaps!.left).toBeGreaterThanOrEqual(9.95);
    expect(p.gaps!.rear).toBeGreaterThanOrEqual(9.95);
  });
  it("allows 3 accessory buildings per lot", () => {
    const three = analyzeLot(lotInput({ buildings: [house, shack(1085, 2180), shack(1005, 2100), shack(1085, 2100)] }));
    const p = placeShed(three, { width: 8, depth: 8, height: 8 }, {}, WAKE_COUNTY, R30);
    expect(p.rect).toBeNull();
    expect(p.findings.find((f) => f.cite === "Wake County UDO 4-70-1(B)")?.level).toBe("fail");
  });
  it("caps all accessory buildings at the house's floor area", () => {
    expect(placeShed(lot, { width: 30, depth: 40, height: 12 }, {}, WAKE_COUNTY, { zoning: "R-30", heatedArea: 1000 }).rect).toBeNull();
  });
  it("needs a Land Use Permit always, and a building permit over 12 ft in a dimension", () => {
    expect(wakeShedPermit({ width: 12, depth: 12, height: 10 }).kind).toBe("zoning");
    expect(wakeShedPermit({ width: 10, depth: 16, height: 10 }).kind).toBe("building");
  });
});

describe("Wake County fences", () => {
  it("has no height limit and no permit", () => {
    const lot = analyzeLot(lotInput());
    const f = planFence(lot, "perimeter", { height: 8, style: "privacy" }, WAKE_COUNTY, R30);
    expect(fails(f.findings)).toEqual([]);
    expect(f.findings.some((x) => /sight triangles/.test(x.message))).toBe(true);
    expect(WAKE_COUNTY.noFencePermit).toBe(true);
  });
});

describe("Wake County facts for side questions", () => {
  it("states the rules the code checks", () => {
    const facts = WAKE_COUNTY.facts("shed", null, shed, R30).join("\n");
    expect(facts).toContain("at least 5 ft from side and rear lot lines");
    expect(facts).toContain("Land Use Permit");
    expect(facts).toContain("This lot is CU-R-30");
  });
});
