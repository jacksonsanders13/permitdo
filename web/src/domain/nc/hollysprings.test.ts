import { describe, expect, it } from "vitest";
import { HOLLY_SPRINGS, hollyDistrict, hollyShed, hollyShedPermit } from "./hollysprings";
import { nothingToFile } from "./jurisdiction";
import { rulesFor } from "./jurisdictions";
import { analyzeLot, type LotInput } from "./lot";
import { placeShed, planFence, readPlacement } from "./placement";

/** 80 x 150 ft lot facing Oak St (south), 40 x 50 ft house 25 ft back. */
const house = [{ x: 1020, y: 2025 }, { x: 1060, y: 2025 }, { x: 1060, y: 2075 }, { x: 1020, y: 2075 }];
const lotInput = (extra: Partial<LotInput> = {}): LotInput => ({
  ring: [{ x: 1000, y: 2000 }, { x: 1080, y: 2000 }, { x: 1080, y: 2150 }, { x: 1000, y: 2150 }, { x: 1000, y: 2000 }],
  streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }],
  buildings: [house],
  siteStreet: "OAK",
  ...extra,
});
const cornerStreets = [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }, { name: "ELM ST", path: [{ x: 1105, y: 1900 }, { x: 1105, y: 2300 }] }];
const SR = { zoning: "SR CD", heatedArea: 2200 };
const shed = { width: 10, depth: 12, height: 10 };
const shack = (x: number, y: number) => [{ x, y }, { x: x + 8, y }, { x: x + 8, y: y + 8 }, { x, y: y + 8 }];
const fails = (fs: { level: string; message: string }[]) => fs.filter((f) => f.level === "fail");

describe("Holly Springs is registered", () => {
  it("looks up by Wake jurisdiction code and covers the residential districts, not PUDs", () => {
    expect(rulesFor("HS")?.name).toBe("Holly Springs");
    expect(hollyDistrict("SR CD")).toBe("SR");
    for (const z of ["RR", "SR", "NR CD", "NCR", "MXR CD"]) expect(HOLLY_SPRINGS.unsupportedZoning(z), z).toBeNull();
    expect(HOLLY_SPRINGS.unsupportedZoning("PUD")).toBeNull();
    expect(HOLLY_SPRINGS.unsupportedZoning("DMX")).not.toBeNull();
  });
  it("a PUD lot follows SR's accessory standards and says to check the master plan", () => {
    const lot = analyzeLot(lotInput());
    const pud = { zoning: "PUD", heatedArea: 2200 };
    const big = placeShed(lot, { width: 12, depth: 12, height: 10 }, readPlacement("back left corner"), HOLLY_SPRINGS, pud);
    expect(big.gaps!.left).toBeGreaterThanOrEqual(5.95); // SR: 6 ft at 144 sq ft or more
    expect(big.findings.find((f) => f.cite === "Holly Springs UDO 1.6.H.2")?.level).toBe("warn");
  });
});

describe("Holly Springs sheds", () => {
  const lot = analyzeLot(lotInput());
  it("places a small shed 5 ft from the side and rear in SR, passing every rule", () => {
    const p = placeShed(lot, shed, readPlacement("back left corner"), HOLLY_SPRINGS, SR);
    expect(p.rect).not.toBeNull();
    expect(p.gaps!.left).toBeGreaterThanOrEqual(4.95);
    expect(p.gaps!.rear).toBeLessThan(6);
    expect(fails(p.findings)).toEqual([]);
  });
  it("a shed of 144 sq ft or more needs 6 ft in SR, 3 ft for a small one in NR", () => {
    const big = placeShed(lot, { width: 12, depth: 12, height: 10 }, readPlacement("back left corner"), HOLLY_SPRINGS, SR);
    expect(big.gaps!.left).toBeGreaterThanOrEqual(5.95);
    const nr = placeShed(lot, shed, readPlacement("back left corner"), HOLLY_SPRINGS, { zoning: "NR", heatedArea: 2200 });
    expect(nr.gaps!.left).toBeLessThan(4);
  });
  it("only in rear and side-interior yards: not in front, not beside the house on a side street", () => {
    const h = lot.house!;
    expect(fails(hollyShed(lot, { u0: h.u0 - 18, u1: h.u0 - 10, v0: 5, v1: 13 }, { width: 8, depth: 8, height: 8 }, SR)).some((f) => /in front of the front wall/.test(f.message))).toBe(true);
    const corner = analyzeLot(lotInput({ streets: cornerStreets }));
    const ch = corner.house!;
    const street = corner.sides.find((s) => s.kind === "street")!;
    const beside = street.hand === "right" ? { u0: ch.u1 + 5, u1: ch.u1 + 13, v0: ch.v0 + 10, v1: ch.v0 + 18 } : { u0: ch.u0 - 13, u1: ch.u0 - 5, v0: ch.v0 + 10, v1: ch.v0 + 18 };
    expect(fails(hollyShed(corner, beside, { width: 8, depth: 8, height: 8 }, SR)).some((f) => /Beside the house on the side street/.test(f.message))).toBe(true);
  });
  it("allows 2 detached accessory buildings per lot (any number in RR)", () => {
    const two = analyzeLot(lotInput({ buildings: [house, shack(1065, 2120), shack(1005, 2085)] }));
    expect(placeShed(two, { width: 8, depth: 8, height: 8 }, {}, HOLLY_SPRINGS, SR).rect).toBeNull();
    expect(placeShed(two, { width: 8, depth: 8, height: 8 }, {}, HOLLY_SPRINGS, { zoning: "RR", heatedArea: 2200 }).rect).not.toBeNull();
  });
  it("caps all of them at 50% of the house's finished area", () => {
    expect(placeShed(lot, { width: 20, depth: 30, height: 12 }, {}, HOLLY_SPRINGS, { zoning: "SR", heatedArea: 1000 }).rect).toBeNull();
  });
  it("needs a UDO Permit always, and a building permit over 12 ft", () => {
    expect(hollyShedPermit(shed).kind).toBe("zoning");
    expect(hollyShedPermit({ width: 12, depth: 16, height: 10 }).kind).toBe("building");
    expect(nothingToFile(HOLLY_SPRINGS, { type: "shed", spec: shed, ctx: SR })).toBe(false);
  });
});

describe("Holly Springs fences (UDO 3.4.2.H)", () => {
  const lot = analyzeLot(lotInput());
  const fence = (l: typeof lot, layout: Parameters<typeof planFence>[1], height: number, style: "privacy" | "picket" | "chain_link" | "other") => planFence(l, layout, { height, style }, HOLLY_SPRINGS, SR);
  it("6 ft in side-interior and rear yards", () => {
    expect(fails(fence(lot, "backyard", 6, "privacy").findings)).toEqual([]);
    expect(fails(fence(lot, "backyard", 7, "privacy").findings)[0].message).toMatch(/6 ft limit/);
    expect(fails(fence(lot, "backyard", 6, "chain_link").findings)).toEqual([]);
  });
  it("front yard: 4 ft, picket, brick or ornamental only", () => {
    expect(fails(fence(lot, "perimeter", 4, "picket").findings)).toEqual([]);
    expect(fails(fence(lot, "perimeter", 4, "privacy").findings).some((f) => /privacy fence isn't allowed/.test(f.message))).toBe(true);
    expect(fails(fence(lot, "perimeter", 6, "picket").findings).some((f) => /at most 4 ft/.test(f.message))).toBe(true);
  });
  it("needs no permit", () => {
    expect(nothingToFile(HOLLY_SPRINGS, { type: "fence", lot, segs: null, ctx: SR })).toBe(true);
  });
});
