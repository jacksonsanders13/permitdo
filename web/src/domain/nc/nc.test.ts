import { describe, expect, it } from "vitest";
import { analyzeLot, type LotInput } from "./lot";
import { nudge, placeShed, planFence, readFenceLayout, readPlacement } from "./placement";
import { checkFence, shedPermit, shedTable, RALEIGH } from "./raleigh";

/**
 * A plain 80 x 150 ft lot (12,000 sq ft) facing Oak St along its south edge, with a 40 x 50 ft house
 * 25 ft back from the front line. World coordinates in feet; north is +y.
 */
const lotInput = (extra: Partial<LotInput> = {}): LotInput => ({
  ring: [
    { x: 1000, y: 2000 },
    { x: 1080, y: 2000 },
    { x: 1080, y: 2150 },
    { x: 1000, y: 2150 },
    { x: 1000, y: 2000 },
  ],
  streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }],
  buildings: [
    [
      { x: 1020, y: 2025 },
      { x: 1060, y: 2025 },
      { x: 1060, y: 2075 },
      { x: 1020, y: 2075 },
    ],
  ],
  siteStreet: "OAK",
  ...extra,
});

describe("reading a lot", () => {
  it("finds the front, sides, rear and house", () => {
    const lot = analyzeLot(lotInput());
    expect(Math.round(lot.areaSqft)).toBe(12000);
    expect(lot.sides.map((s) => s.kind).sort()).toEqual(["front", "rear", "side", "side"]);
    expect(lot.corner).toBe(false);
    expect(lot.house).not.toBeNull();
    expect(Math.round(lot.house!.v0)).toBe(25); // front wall 25 ft from the front line
    expect(Math.round(lot.maxV)).toBe(150);
  });
  it("spots a corner lot", () => {
    const lot = analyzeLot(lotInput({ streets: [{ name: "OAK ST", path: [{ x: 900, y: 1975 }, { x: 1200, y: 1975 }] }, { name: "ELM ST", path: [{ x: 1105, y: 1900 }, { x: 1105, y: 2300 }] }] }));
    expect(lot.corner).toBe(true);
    expect(lot.sides.find((s) => s.kind === "street")?.street).toBe("ELM ST");
  });
  it("can't guess a front with no street nearby", () => {
    expect(() => analyzeLot(lotInput({ streets: [] }))).toThrow("NO_FRONT");
  });
});

describe("Raleigh shed rules", () => {
  it("picks the Table F column by lot size", () => {
    expect(shedTable(12000)).toMatchObject({ side: 5, rear: 5, sideStreet: 15 });
    expect(shedTable(50000)).toMatchObject({ side: 10, rear: 10 });
    expect(shedTable(5000)).toMatchObject({ sideStreet: 10 });
  });
  it("knows zoning vs building permit at 12 ft", () => {
    expect(shedPermit({ width: 10, depth: 12, height: 10 }).kind).toBe("zoning");
    expect(shedPermit({ width: 12, depth: 16, height: 11 }).kind).toBe("building");
  });
});

describe("placing a shed", () => {
  const lot = analyzeLot(lotInput());
  const shed = { width: 10, depth: 12, height: 10 };

  it("puts 'back left' in the back left corner, at the legal setbacks", () => {
    const p = placeShed(lot, shed, readPlacement("back left corner of the yard"), RALEIGH, { zoning: null, heatedArea: 1800 });
    expect(p.rect).not.toBeNull();
    expect(p.findings.every((f) => f.level !== "fail")).toBe(true);
    expect(Math.round(p.gaps!.rear)).toBe(5);
    expect(Math.round(p.gaps!.left)).toBe(5);
  });

  it("never puts it in front of the house, even when asked for the front", () => {
    const p = placeShed(lot, shed, readPlacement("in the front yard"), RALEIGH, { zoning: null, heatedArea: 1800 });
    expect(p.rect!.v0).toBeGreaterThanOrEqual(25);
    expect(p.movedBy).toBeGreaterThan(0);
  });

  it("keeps 6 ft from the house", () => {
    const p = placeShed(lot, shed, { depth: "front", lateral: "center" }, RALEIGH, { zoning: null, heatedArea: 1800 });
    expect(p.findings.find((f) => f.message.includes("nearest building"))?.ok).toBe(true);
  });

  it("honors an exact distance from the back", () => {
    const p = placeShed(lot, shed, readPlacement("back right, 20 feet from the back line"), RALEIGH, { zoning: null, heatedArea: 1800 });
    expect(Math.round(p.gaps!.rear)).toBe(20);
  });

  it("says when nothing fits", () => {
    const p = placeShed(lot, { width: 70, depth: 70, height: 10 }, { depth: "back" }, RALEIGH, { zoning: null, heatedArea: 1800 });
    expect(p.rect).toBeNull();
  });

  it("moves it when asked", () => {
    expect(nudge({ u0: 0, u1: 10, v0: 50, v1: 62 }, "move it left 4 feet")).toEqual({ u0: -4, u1: 6, v0: 50, v1: 62 });
    expect(nudge({ u0: 0, u1: 10, v0: 50, v1: 62 }, "looks good")).toBeNull();
  });
});

describe("fences", () => {
  const lot = analyzeLot(lotInput());
  it("lays a backyard fence along the back and sides to the house, and measures it", () => {
    expect(readFenceLayout("a privacy fence around the backyard")).toBe("backyard");
    expect(readFenceLayout("around the lot")).toBe("perimeter");
    expect(readFenceLayout("all the way around the property")).toBe("perimeter");
    const f = planFence(lot, "backyard", { height: 6, style: "privacy" }, RALEIGH, { zoning: null, heatedArea: null });
    // rear 80 + two sides from the house's back wall (75 ft) to the rear (75 each) + returns 20 + 20
    expect(f.length).toBe(80 + 75 + 75 + 20 + 20);
    expect(f.findings.every((x) => x.level !== "fail")).toBe(true);
    expect(f.streetSegments).toEqual([]);
  });
  it("applies street setback limits to a fence along the front", () => {
    const front = planFence(lot, "perimeter", { height: 6, style: "privacy" }, RALEIGH, { zoning: null, heatedArea: null });
    expect(front.streetSegments.length).toBeGreaterThan(0);
    expect(front.findings.some((x) => x.level === "fail" && x.cite.includes("7.2.8.8"))).toBe(true);
    const picket = planFence(lot, "perimeter", { height: 4, style: "picket" }, RALEIGH, { zoning: null, heatedArea: null });
    expect(picket.findings.every((x) => x.level !== "fail")).toBe(true);
  });
  it("bans chain link in a street setback and caps everything at 8 ft", () => {
    const segs = [{ a: { x: -40, y: 1 }, b: { x: 40, y: 1 } }];
    expect(checkFence(lot, segs, { height: 4, style: "chain_link" }).findings.some((x) => x.cite.includes("7.2.8.6"))).toBe(true);
    const tall = planFence(lot, "rear", { height: 9, style: "privacy" }, RALEIGH, { zoning: null, heatedArea: null });
    expect(tall.findings.some((x) => x.level === "fail" && x.cite.includes("7.2.8.9"))).toBe(true);
  });
});
