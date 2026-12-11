import { describe, expect, it } from "vitest";
import { GARNER, garnerDistrict, garnerShedPermit } from "./garner";
import { rulesFor } from "./jurisdictions";
import { analyzeLot, type LotInput } from "./lot";
import { placeShed, planFence, readPlacement } from "./placement";

/** 80 x 150 ft lot facing Oak St (south), 40 x 50 ft house 25 ft back. North is +y. */
const house = [{ x: 1020, y: 2025 }, { x: 1060, y: 2025 }, { x: 1060, y: 2075 }, { x: 1020, y: 2075 }];
const lotInput = (extra: Partial<LotInput> = {}): LotInput => ({
  ring: [{ x: 1000, y: 2000 }, { x: 1080, y: 2000 }, { x: 1080, y: 2150 }, { x: 1000, y: 2150 }, { x: 1000, y: 2000 }],
  streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }],
  buildings: [house],
  siteStreet: "OAK",
  ...extra,
});
const R4 = { zoning: "R4-C", heatedArea: 2000 };
const shed = { width: 10, depth: 12, height: 10 };
const shack = (x: number, y: number) => [{ x, y }, { x: x + 8, y }, { x: x + 8, y: y + 8 }, { x, y: y + 8 }];

describe("Garner is registered", () => {
  it("looks up by Wake jurisdiction code", () => {
    expect(rulesFor("GA")?.name).toBe("Garner");
    expect(rulesFor("CA")).toBeNull();
  });
  it("covers the single-family districts, conditional or not", () => {
    expect(garnerDistrict("R4-C")).toBe("R4");
    expect(GARNER.unsupportedZoning("R4-C")).toBeNull();
    expect(GARNER.unsupportedZoning("RA")).toBeNull();
    expect(GARNER.unsupportedZoning("MF-A")).toMatch(/RA, R2, R4, R8/);
    expect(GARNER.unsupportedZoning("CMX")).not.toBeNull();
  });
});

describe("Garner sheds (UDO 6.12.3.E)", () => {
  const lot = analyzeLot(lotInput());
  it("places a shed 10 ft from the side and 5 ft from the rear, passing every rule", () => {
    const p = placeShed(lot, shed, readPlacement("back left corner"), GARNER, R4);
    expect(p.rect).not.toBeNull();
    expect(p.gaps!.left).toBeGreaterThanOrEqual(9.95);
    expect(p.gaps!.rear).toBeGreaterThanOrEqual(4.95);
    expect(p.gaps!.rear).toBeLessThan(6);
    expect(p.findings.some((f) => f.level === "fail")).toBe(false);
    expect(p.findings.find((f) => f.message.includes("side lot line"))?.cite).toBe("Garner UDO 6.12.3.E.3");
  });
  it("keeps a shed out of the front setback when asked for the front yard", () => {
    const p = placeShed(lot, shed, readPlacement("in the front yard"), GARNER, R4);
    expect(p.rect!.v0).toBeGreaterThanOrEqual(24.95); // R4 front setback 25 ft
  });
  it("caps all accessory structures at half the heated area (not in RA)", () => {
    const big = { width: 24, depth: 24, height: 12 };
    expect(placeShed(lot, big, {}, GARNER, { zoning: "R4", heatedArea: 1000 }).rect).toBeNull();
    const ra = placeShed(lot, big, {}, GARNER, { zoning: "RA", heatedArea: 1000 });
    expect(ra.findings.find((f) => f.cite === "Garner UDO 6.12.3.E.4")?.message).toMatch(/doesn't apply/);
  });
  it("allows two accessory structures per lot", () => {
    const one = analyzeLot(lotInput({ buildings: [house, shack(1065, 2120)] }));
    expect(placeShed(one, { width: 8, depth: 8, height: 8 }, {}, GARNER, R4).rect).not.toBeNull();
    const two = analyzeLot(lotInput({ buildings: [house, shack(1065, 2120), shack(1005, 2085)] }));
    const p = placeShed(two, { width: 8, depth: 8, height: 8 }, {}, GARNER, R4);
    expect(p.rect).toBeNull();
    expect(p.findings.find((f) => f.cite === "Garner UDO 6.12.3.E.1")?.level).toBe("fail");
  });
  it("says when the house isn't on the map instead of counting outbuildings", () => {
    const bare = analyzeLot(lotInput({ buildings: [] }));
    const p = placeShed(bare, shed, {}, GARNER, R4);
    expect(p.findings.find((f) => f.cite === "Garner UDO 6.12.3.E.1")?.level).toBe("warn");
  });
  // No spot passes, so the search tries every one: slow on a busy machine.
  it("is 20 ft tall at most", { timeout: 30_000 }, () => {
    expect(placeShed(lot, { width: 10, depth: 12, height: 22 }, {}, GARNER, R4).rect).toBeNull();
  });
  it("needs a Zoning Compliance Permit always, and a building permit over 12 ft or 144 sq ft", () => {
    expect(garnerShedPermit({ width: 10, depth: 12, height: 10 }).kind).toBe("zoning");
    expect(garnerShedPermit({ width: 12, depth: 12, height: 10 }).kind).toBe("zoning");
    expect(garnerShedPermit({ width: 10, depth: 16, height: 10 }).kind).toBe("building");
    expect(garnerShedPermit({ width: 12, depth: 13, height: 10 }).kind).toBe("building");
  });
});

describe("Garner fences (UDO 6.12.2.A.1)", () => {
  const lot = analyzeLot(lotInput());
  const fence = (layout: Parameters<typeof planFence>[1], height: number, style: "privacy" | "picket" | "chain_link" | "other", l = lot) => planFence(l, layout, { height, style }, GARNER, R4);
  const fails = (f: ReturnType<typeof fence>) => f.findings.filter((x) => x.level === "fail");
  it("a 6 ft privacy fence around the backyard is fine", () => {
    const f = fence("backyard", 6, "privacy");
    expect(f.streetSegments).toEqual([]);
    expect(fails(f)).toEqual([]);
  });
  it("solid fences in side and rear yards stop at 6 ft", () => {
    expect(fails(fence("backyard", 7, "privacy"))[0].message).toMatch(/6 ft limit/);
  });
  it("open fences in side and rear yards can be any height", () => {
    expect(fails(fence("backyard", 7, "picket"))).toEqual([]);
    expect(fails(fence("backyard", 8, "chain_link"))).toEqual([]);
  });
  it("the front yard (street to the front of the house) is 4 ft at most", () => {
    const f = fence("perimeter", 6, "privacy");
    expect(f.streetSegments.length).toBeGreaterThan(0);
    expect(fails(f).some((x) => /front or corner side yard/.test(x.message))).toBe(true);
    expect(fails(fence("perimeter", 4, "picket"))).toEqual([]);
  });
  it("on a corner lot, beside the house on the street side is the corner side yard", () => {
    const corner = analyzeLot(lotInput({ streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }, { name: "ELM ST", path: [{ x: 1105, y: 1900 }, { x: 1105, y: 2300 }] }] }));
    const street = corner.sides.find((s) => s.kind === "street")!;
    const side = planFence(corner, street.hand === "left" ? "left" : "right", { height: 6, style: "privacy" }, GARNER, R4);
    expect(side.streetSegments.length).toBeGreaterThan(0);
    expect(fails(side).length).toBeGreaterThan(0);
  });
});

describe("Garner facts for side questions", () => {
  it("states the rules the code checks", () => {
    const facts = GARNER.facts("shed", null, shed, R4).join("\n");
    expect(facts).toContain("10 ft from side lot lines and 5 ft from the rear line");
    expect(facts).toContain("half the house's heated square footage");
    expect(facts).toContain("This lot is R4-C: 25 ft front, 20 ft corner side.");
  });
});
