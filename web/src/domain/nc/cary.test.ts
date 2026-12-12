import { describe, expect, it } from "vitest";
import { CARY, caryDistrict, caryFencePermitNeeded, caryShed, caryShedPermit } from "./cary";
import { nothingToFile } from "./jurisdiction";
import { rulesFor } from "./jurisdictions";
import { analyzeLot, type LotInput } from "./lot";
import { placeShed, planFence, readPlacement } from "./placement";
import { WAKE_COUNTY } from "./wakecounty";

/** 80 x 150 ft lot (12,000 sq ft) facing Oak St (south), 40 x 50 ft house 25 ft back. */
const house = [{ x: 1020, y: 2025 }, { x: 1060, y: 2025 }, { x: 1060, y: 2075 }, { x: 1020, y: 2075 }];
const lotInput = (extra: Partial<LotInput> = {}): LotInput => ({
  ring: [{ x: 1000, y: 2000 }, { x: 1080, y: 2000 }, { x: 1080, y: 2150 }, { x: 1000, y: 2150 }, { x: 1000, y: 2000 }],
  streets: [{ name: "Oak St", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }],
  buildings: [house],
  siteStreet: "OAK",
  ...extra,
});
const R12 = { zoning: "R12CU", heatedArea: 2400 };
const shed = { width: 10, depth: 12, height: 10 };
const fails = (fs: { level: string; message: string }[]) => fs.filter((f) => f.level === "fail");

describe("Cary is registered", () => {
  it("looks up by Wake jurisdiction code and covers the R districts, not PDDs", () => {
    expect(rulesFor("CA")?.name).toBe("Cary");
    expect(caryDistrict("R12CU")).toBe("R12");
    expect(caryDistrict("R40-C")).toBe("R40");
    for (const z of ["R8", "R12-C", "R20CU", "R40"]) expect(CARY.unsupportedZoning(z), z).toBeNull();
    expect(CARY.unsupportedZoning("TR")).not.toBeNull();
  });
  it("covers planned developments with the town-wide rules and says to check the master plan", () => {
    expect(CARY.unsupportedZoning("PDDMajor")).toBeNull();
    expect(CARY.unsupportedZoning("PDDMinor")).toBeNull();
    const lot = analyzeLot(lotInput());
    const pdd = { zoning: "PDDMajor", heatedArea: 2400 };
    const p = placeShed(lot, shed, readPlacement("back left corner"), CARY, pdd);
    expect(p.rect).not.toBeNull();
    expect(fails(p.findings)).toEqual([]);
    expect(p.findings.find((f) => f.cite === "Cary LDO 4.5.3(C)(3)")?.level).toBe("warn");
    expect(planFence(lot, "backyard", { height: 6, style: "privacy" }, CARY, pdd).findings.some((f) => /planned development/.test(f.message))).toBe(true);
    expect(CARY.facts("shed", null, shed, pdd).join("\n")).toContain("master plan");
  });
});

describe("Cary sheds", () => {
  const lot = analyzeLot(lotInput());
  it("places a shed 5 ft from the side and rear lines, passing every rule", () => {
    const p = placeShed(lot, shed, readPlacement("back left corner"), CARY, R12);
    expect(p.rect).not.toBeNull();
    expect(p.gaps!.left).toBeGreaterThanOrEqual(4.95);
    expect(p.gaps!.rear).toBeLessThan(6);
    expect(fails(p.findings)).toEqual([]);
  });
  it("stays out of the roadway setback: 20 ft from a local street, 50 from a thoroughfare", () => {
    const h = lot.house!;
    const rect = { u0: h.u0 - 15, u1: h.u0 - 5, v0: 22, v1: 34 };
    expect(fails(caryShed(lot, rect, shed, R12))).toEqual([]);
    const busy = fails(caryShed(lot, rect, shed, { ...R12, streetClasses: { "OAK ST": "thoroughfare" } }));
    expect(busy[0].message).toMatch(/needs at least 50 ft \(the roadway setback from a thoroughfare, Oak St\)/);
  });
  it("closer than 5 ft to the house counts as attached and needs the house's setbacks", () => {
    const h = lot.house!;
    const fs = caryShed(lot, { u0: h.u0 - 13, u1: h.u0 - 3, v0: h.v0 + 20, v1: h.v0 + 32 }, shed, R12); // 7 ft from the side line
    expect(fs.find((f) => f.cite === "Cary LDO 5.3.2(D)(1)")?.level).toBe("warn");
    expect(fails(fs)[0].message).toMatch(/side lot line; needs at least 10 ft/);
  });
  it("caps all accessory structures at 33% of the heated area", () => {
    expect(placeShed(lot, { width: 20, depth: 20, height: 12 }, {}, CARY, { zoning: "R12", heatedArea: 1000 }).rect).toBeNull();
    expect(placeShed(lot, { width: 10, depth: 12, height: 10 }, {}, CARY, { zoning: "R12", heatedArea: 1000 }).rect).not.toBeNull();
  });
  it("needs no permit at 12 ft or less in every direction (height too), a building permit over", () => {
    expect(caryShedPermit({ width: 10, depth: 12, height: 10 }).kind).toBe("none");
    expect(caryShedPermit({ width: 10, depth: 12, height: 13 }).kind).toBe("building");
    expect(nothingToFile(CARY, { type: "shed", spec: shed, ctx: R12 })).toBe(true);
    expect(nothingToFile(CARY, { type: "shed", spec: { width: 12, depth: 16, height: 10 }, ctx: R12 })).toBe(false);
  });
});

describe("Cary fences (LDO 7.2.7)", () => {
  const lot = analyzeLot(lotInput());
  it("up to 8 ft, front yard included, and no permit on a local street", () => {
    const f = planFence(lot, "perimeter", { height: 6, style: "privacy" }, CARY, R12);
    expect(fails(f.findings)).toEqual([]);
    expect(f.streetSegments).toEqual([]);
    expect(nothingToFile(CARY, { type: "fence", lot, segs: f.segments, height: 6, ctx: R12 })).toBe(true);
    expect(fails(planFence(lot, "backyard", { height: 9, style: "privacy" }, CARY, R12).findings)[0].message).toMatch(/8 ft limit/);
  });
  it("near a thoroughfare or collector, over 42 inches needs a fence permit", () => {
    const ctx = { ...R12, streetClasses: { "OAK ST": "collector_street" as const } };
    const front = planFence(lot, "perimeter", { height: 6, style: "privacy" }, CARY, ctx);
    expect(front.streetSegments.length).toBeGreaterThan(0);
    expect(front.findings.some((f) => /needs a Cary fence permit/.test(f.message))).toBe(true);
    expect(caryFencePermitNeeded(lot, front.segments, ctx, 6)).toBe(true);
    expect(caryFencePermitNeeded(lot, front.segments, ctx, 3)).toBe(false);
    // a backyard fence stays more than 30 ft from the street here
    const back = planFence(lot, "backyard", { height: 6, style: "privacy" }, CARY, ctx);
    expect(caryFencePermitNeeded(lot, back.segments, ctx, 6)).toBe(false);
    expect(nothingToFile(CARY, { type: "fence", lot, segs: null, ctx })).toBe(false);
  });
});

describe("the building permit trigger counts height everywhere", () => {
  it("a 12 x 12 shed 13 ft tall needs a building permit in Wake County", () => {
    expect(WAKE_COUNTY.shedPermit({ width: 12, depth: 12, height: 13 }).kind).toBe("building");
  });
});
