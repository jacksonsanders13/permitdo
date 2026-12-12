import { describe, expect, it } from "vitest";
import { APEX, apexDistrict, apexShed, apexShedPermit } from "./apex";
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
const MD = { zoning: "MD-CZ", heatedArea: 2200 };
const shed = { width: 10, depth: 12, height: 10 };
const fails = (fs: { level: string; message: string }[]) => fs.filter((f) => f.level === "fail");

describe("Apex is registered", () => {
  it("looks up by Wake jurisdiction code and covers the single-family districts, not PUDs", () => {
    expect(rulesFor("AP")?.name).toBe("Apex");
    expect(apexDistrict("HD SF-CZ")).toBe("HDSF");
    for (const z of ["RA", "RR-CZ", "LD-CU", "MD", "HD SF"]) expect(APEX.unsupportedZoning(z), z).toBeNull();
    expect(APEX.unsupportedZoning("PUD-CZ")).toBeNull();
    expect(APEX.unsupportedZoning("TND-CU")).not.toBeNull();
  });
  it("covers PUD lots with the accessory and fence rules, and says to check the PD Plan", () => {
    const lot = analyzeLot(lotInput());
    const pud = { zoning: "PUD-CZ", heatedArea: 2200 };
    const p = placeShed(lot, shed, readPlacement("back left corner"), APEX, pud);
    expect(fails(p.findings)).toEqual([]);
    expect(p.findings.find((f) => f.cite === "Apex UDO 2.3.4.A.3")?.level).toBe("warn");
    expect(planFence(lot, "backyard", { height: 6, style: "privacy" }, APEX, pud).findings.some((f) => /planned unit development/.test(f.message))).toBe(true);
  });
});

describe("Apex sheds (UDO 5.2.7)", () => {
  const lot = analyzeLot(lotInput());
  it("places a shed 5 ft from the side and rear lines, passing every rule", () => {
    const p = placeShed(lot, shed, readPlacement("back left corner"), APEX, MD);
    expect(p.rect).not.toBeNull();
    expect(p.gaps!.left).toBeGreaterThanOrEqual(4.95);
    expect(p.gaps!.rear).toBeLessThan(6);
    expect(fails(p.findings)).toEqual([]);
  });
  it("stays 10 ft from the house", () => {
    const h = lot.house!;
    const fs = apexShed(lot, { u0: h.u0 - 15, u1: h.u0 - 5, v0: h.v0 + 10, v1: h.v0 + 22 }, shed, MD);
    expect(fails(fs).some((f) => /from the house; needs at least 10 ft/.test(f.message))).toBe(true);
  });
  it("in front of the house only 60 ft or more from the front line", () => {
    const h = lot.house!;
    const fs = apexShed(lot, { u0: h.u0 - 18, u1: h.u0 - 10, v0: 5, v1: 13 }, { width: 8, depth: 8, height: 8 }, MD);
    expect(fails(fs).some((f) => /front yard needs at least 60 ft/.test(f.message))).toBe(true);
  });
  it("on a corner lot, 10 ft from the side street", () => {
    const corner = analyzeLot(lotInput({ streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }, { name: "ELM ST", path: [{ x: 1105, y: 1900 }, { x: 1105, y: 2300 }] }] }));
    const street = corner.sides.find((s) => s.kind === "street")!;
    const p = placeShed(corner, shed, readPlacement(`back ${street.hand} corner`), APEX, MD);
    expect(p.findings.find((f) => f.message.includes("side street"))?.message).toMatch(/needs at least 10 ft/);
    expect(fails(p.findings)).toEqual([]);
  });
  it("caps one accessory use at 25% of the house", () => {
    expect(placeShed(lot, { width: 20, depth: 20, height: 12 }, {}, APEX, { zoning: "MD", heatedArea: 1200 }).rect).toBeNull();
  });
  it("needs a building permit only over 12 ft in any dimension", () => {
    expect(apexShedPermit({ width: 12, depth: 12, height: 11 }).kind).toBe("none");
    expect(apexShedPermit({ width: 12, depth: 16, height: 11 }).kind).toBe("building");
    expect(nothingToFile(APEX, { type: "shed", spec: shed, ctx: MD })).toBe(true);
  });
});

describe("Apex fences (UDO 8.2.7)", () => {
  const lot = analyzeLot(lotInput());
  const fence = (layout: Parameters<typeof planFence>[1], height: number, style: "privacy" | "picket" | "chain_link" | "other") => planFence(lot, layout, { height, style }, APEX, MD);
  it("7 ft at most; a 6 ft backyard privacy fence is fine", () => {
    expect(fails(fence("backyard", 6, "privacy").findings)).toEqual([]);
    expect(fails(fence("backyard", 8, "privacy").findings)[0].message).toMatch(/7 ft limit/);
  });
  it("48 inches in the front yard, and no chain-link there", () => {
    expect(fails(fence("perimeter", 6, "privacy").findings).some((f) => /48 inches/.test(f.message))).toBe(true);
    expect(fails(fence("perimeter", 4, "picket").findings)).toEqual([]);
    expect(fails(fence("perimeter", 4, "chain_link").findings).some((f) => /Chain-link/.test(f.message))).toBe(true);
    expect(fails(fence("backyard", 6, "chain_link").findings)).toEqual([]);
  });
  it("needs no permit", () => {
    expect(nothingToFile(APEX, { type: "fence", lot, segs: null, ctx: MD })).toBe(true);
  });
});
