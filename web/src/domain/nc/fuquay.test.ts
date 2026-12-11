import { describe, expect, it } from "vitest";
import { FUQUAY, fuquayDistrict, fuquayShed } from "./fuquay";
import { GARNER } from "./garner";
import { rulesFor } from "./jurisdictions";
import { analyzeLot, dropImplausibleBuildings, type LotInput } from "./lot";
import { placeShed, planFence, readPlacement } from "./placement";

/** 80 x 150 ft lot (12,000 sq ft, under 0.3 acres) facing Oak St (south), 40 x 50 ft house 25 ft back. */
const house = [{ x: 1020, y: 2025 }, { x: 1060, y: 2025 }, { x: 1060, y: 2075 }, { x: 1020, y: 2075 }];
const lotInput = (extra: Partial<LotInput> = {}): LotInput => ({
  ring: [{ x: 1000, y: 2000 }, { x: 1080, y: 2000 }, { x: 1080, y: 2150 }, { x: 1000, y: 2150 }, { x: 1000, y: 2000 }],
  streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }],
  buildings: [house],
  siteStreet: "OAK",
  ...extra,
});
const RLD = { zoning: "RLD-CZD", heatedArea: 2000, inTownLimits: true };
const ETJ = { zoning: "RLD", heatedArea: 2000, inTownLimits: false };
const shed = { width: 10, depth: 12, height: 10 };
const shack = (x: number, y: number) => [{ x, y }, { x: x + 8, y }, { x: x + 8, y: y + 8 }, { x, y: y + 8 }];
const fails = (fs: { level: string; message: string }[]) => fs.filter((f) => f.level === "fail");

describe("Fuquay-Varina is registered", () => {
  it("looks up by Wake jurisdiction code", () => {
    expect(rulesFor("FV")?.name).toBe("Fuquay-Varina");
  });
  it("covers the residential districts, conditional or not, and says why not for PUDs", () => {
    expect(fuquayDistrict("RLD-CZD")).toBe("RLD");
    for (const z of ["RC", "RA", "RLD", "RMD-CZD", "RHD"]) expect(FUQUAY.unsupportedZoning(z), z).toBeNull();
    expect(FUQUAY.unsupportedZoning("PUD")).toMatch(/PUD/);
    expect(FUQUAY.unsupportedZoning("RMU")).not.toBeNull();
  });
});

describe("Fuquay-Varina sheds (LDO 9-1255.p.1.G, 9-1302)", () => {
  const lot = analyzeLot(lotInput());
  it("places a shed 8 ft from the side and rear lines, passing every rule", () => {
    const p = placeShed(lot, shed, readPlacement("back left corner"), FUQUAY, RLD);
    expect(p.rect).not.toBeNull();
    expect(p.gaps!.left).toBeGreaterThanOrEqual(7.95);
    expect(p.gaps!.rear).toBeGreaterThanOrEqual(7.95);
    expect(p.gaps!.rear).toBeLessThan(9);
    expect(fails(p.findings)).toEqual([]);
    expect(p.findings.find((f) => f.message.includes("rear lot line"))?.cite).toBe("Fuquay-Varina LDO 9-1302.c");
  });
  it("within 10 ft of the house it counts as attached and needs the house's setbacks", () => {
    const h = lot.house!;
    const rect = { u0: h.u0 - 12, u1: h.u0 - 2, v0: h.v0 + 15, v1: h.v0 + 27 }; // 8 ft from the side line, 2 ft from the house
    const fs = fuquayShed(lot, rect, shed, RLD);
    expect(fs.find((f) => f.cite === "Fuquay-Varina LDO 9-1301.(8)")?.level).toBe("warn");
    expect(fails(fs)[0].message).toMatch(/side lot line; needs at least 10 ft/);
  });
  it("has to be at or behind the front of the house", () => {
    const h = lot.house!;
    const fs = fuquayShed(lot, { u0: h.u0 - 20, u1: h.u0 - 12, v0: h.v0 - 5, v1: h.v0 + 3 }, { width: 8, depth: 8, height: 8 }, RLD);
    expect(fails(fs).some((f) => /in front of the front wall/.test(f.message))).toBe(true);
  });
  it("can't sit on top of the house", () => {
    const h = lot.house!;
    const fs = fuquayShed(lot, { u0: h.u0 + 5, u1: h.u0 + 15, v0: h.v0 + 5, v1: h.v0 + 17 }, shed, RLD);
    expect(fails(fs).some((f) => /Overlaps a building/.test(f.message))).toBe(true);
  });
  it("allows 2 accessory structures on a lot under 0.3 acres inside town limits, any number in the ETJ", () => {
    const two = analyzeLot(lotInput({ buildings: [house, shack(1065, 2120), shack(1005, 2085)] }));
    const small = { width: 8, depth: 8, height: 8 };
    const p = placeShed(two, small, {}, FUQUAY, RLD);
    expect(p.rect).toBeNull();
    expect(p.findings.find((f) => f.cite === "Fuquay-Varina LDO 9-1255.p.1.G.ii")?.message).toMatch(/limit is 2 on lots under 0.3 acres/);
    expect(placeShed(two, small, {}, FUQUAY, ETJ).rect).not.toBeNull();
  });
  it("caps all accessory structures at 10% of a lot under an acre", () => {
    const p = placeShed(lot, { width: 36, depth: 36, height: 12 }, {}, FUQUAY, RLD); // 1,296 > 1,200
    expect(p.rect).toBeNull();
    expect(p.findings.find((f) => f.cite === "Fuquay-Varina LDO 9-1255.p.1.G.iii")?.level).toBe("fail");
  });
  it("on a corner lot, stays the district side setback plus 10 ft from the side street", () => {
    const corner = analyzeLot(lotInput({ streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }, { name: "ELM ST", path: [{ x: 1105, y: 1900 }, { x: 1105, y: 2300 }] }] }));
    const street = corner.sides.find((s) => s.kind === "street")!;
    const p = placeShed(corner, shed, readPlacement(`back ${street.hand} corner`), FUQUAY, RLD);
    expect(p.rect).not.toBeNull();
    expect(p.findings.find((f) => f.message.includes("side street"))?.message).toMatch(/needs at least 20 ft/);
  });
  it("a bend in the front street (like a cul-de-sac) isn't a corner lot", () => {
    const bent = analyzeLot(lotInput({
      ring: [{ x: 1000, y: 2000 }, { x: 1040, y: 1990 }, { x: 1080, y: 2000 }, { x: 1080, y: 2150 }, { x: 1000, y: 2150 }, { x: 1000, y: 2000 }],
      streets: [{ name: "OAK CT", path: [{ x: 900, y: 1965 }, { x: 1040, y: 1965 }, { x: 1180, y: 1975 }] }, { name: "OAK CT", path: [{ x: 1040, y: 1965 }, { x: 1180, y: 2000 }] }],
    }));
    expect(bent.sides.filter((s) => s.street).length).toBeGreaterThan(1);
    expect(bent.corner).toBe(false);
    expect(placeShed(bent, shed, readPlacement("back left corner"), FUQUAY, RLD).findings.some((f) => f.message.includes("side street"))).toBe(false);
  });
  it("always needs a building permit, and says the height has to be checked against the house", () => {
    expect(FUQUAY.shedPermit({ width: 6, depth: 8, height: 7 }).kind).toBe("building");
    const p = placeShed(lot, shed, {}, FUQUAY, RLD);
    expect(p.findings.find((f) => f.cite === "Fuquay-Varina LDO 9-1255.p.1.G.v.1")?.level).toBe("warn");
  });
});

describe("Fuquay-Varina fences (LDO 9-1303)", () => {
  const lot = analyzeLot(lotInput());
  const fence = (layout: Parameters<typeof planFence>[1], height: number, style: "privacy" | "picket" | "chain_link" | "other", ctx = RLD) => planFence(lot, layout, { height, style }, FUQUAY, ctx);
  it("a 6 ft privacy fence around the backyard is fine; 7 ft isn't inside town limits", () => {
    expect(fails(fence("backyard", 6, "privacy").findings)).toEqual([]);
    expect(fails(fence("backyard", 7, "privacy").findings)[0].message).toMatch(/6 ft limit/);
  });
  it("in the ETJ there's no height limit in side and rear yards", () => {
    expect(fails(fence("backyard", 8, "privacy", ETJ).findings)).toEqual([]);
  });
  it("front yard: 4 ft at most and not opaque", () => {
    const priv = fence("perimeter", 4, "privacy");
    expect(priv.streetSegments.length).toBeGreaterThan(0);
    expect(fails(priv.findings).some((f) => /opaque/.test(f.message))).toBe(true);
    expect(fails(fence("perimeter", 4, "picket").findings)).toEqual([]);
    expect(fails(fence("perimeter", 5, "picket").findings).length).toBe(1);
  });
  it("flags coated chain-link inside town limits only", () => {
    expect(fence("backyard", 6, "chain_link").findings.some((f) => /black or green/.test(f.message))).toBe(true);
    expect(fence("backyard", 6, "chain_link", ETJ).findings.some((f) => /black or green/.test(f.message))).toBe(false);
  });
});

describe("FEMA outlines that can't be this house", () => {
  it("drops an outline on the lot much bigger than the heated area, keeps real ones", () => {
    const huge = [{ x: 1005, y: 2010 }, { x: 1075, y: 2010 }, { x: 1075, y: 2090 }, { x: 1005, y: 2090 }]; // 5,600 sq ft
    const ring = lotInput().ring;
    expect(dropImplausibleBuildings([huge, shack(1065, 2120)], ring, 2100)).toHaveLength(1);
    expect(dropImplausibleBuildings([house], ring, 2100)).toHaveLength(1); // 2,000 sq ft footprint
    expect(dropImplausibleBuildings([huge], ring, null)).toHaveLength(1); // unknown heated area: keep
  });
});

describe("Garner now checks overlap too", () => {
  it("can't put a shed on top of the house", () => {
    const lot = analyzeLot(lotInput());
    const h = lot.house!;
    const fs = GARNER.checkShed(lot, { u0: h.u0 + 5, u1: h.u0 + 15, v0: h.v0 + 5, v1: h.v0 + 17 }, shed, { zoning: "R4", heatedArea: 2000 });
    expect(fails(fs).some((f) => /Overlaps a building/.test(f.message))).toBe(true);
  });
});

describe("Fuquay-Varina facts for side questions", () => {
  it("states the rules the code checks", () => {
    const facts = FUQUAY.facts("shed", null, shed, RLD).join("\n");
    expect(facts).toContain("at least 8 ft from side and rear lot lines");
    expect(facts).toContain("This lot is RLD-CZD: 30 ft front, 10 ft side, 30 ft rear, so 20 ft from a side street.");
    expect(facts).toContain("inside town limits");
  });
});
