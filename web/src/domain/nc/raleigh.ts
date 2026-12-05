/**
 * City of Raleigh rules for sheds (accessory structures) and fences at detached houses, from the
 * Unified Development Ordinance as read on 2026-12-05 (udo.raleighnc.gov). Code decides pass/fail;
 * every finding cites its section so the contractor can check it.
 *
 * Not covered yet (said so in the output instead of guessed): alleys, thoroughfare fence rules
 * (Sec. 7.2.8.3), sight triangles, historic overlay review, easements, septic areas.
 */
import { distToSegment, rectCorners, rectToSegment, type FrameRect, type Pt } from "./geometry";
import type { Lot } from "./lot";

export const RALEIGH_SOURCE = "City of Raleigh UDO, read 2026-12-05";

export interface Finding {
  ok: boolean;
  /** warn = allowed, but the contractor should know or confirm something */
  level: "pass" | "fail" | "warn";
  message: string;
  cite: string;
}

// ---------------------------------------------------------------- sheds (Sec. 6.7.2)

/** Table F setbacks by lot size, with Table E's combined floor-area cap. */
export function shedTable(lotSqft: number) {
  if (lotSqft > 40_000) return { column: "lots over 40,000 sq ft", sideStreet: 15, side: 10, rear: 10, floorCap: 1200 };
  if (lotSqft >= 10_000) return { column: "lots of 10,000 to 40,000 sq ft", sideStreet: 15, side: 5, rear: 5, floorCap: 1000 };
  if (lotSqft >= 4_000) return { column: "lots of 4,000 to 9,999 sq ft", sideStreet: 10, side: 5, rear: 5, floorCap: 800 };
  return { column: "lots under 4,000 sq ft", sideStreet: 10, side: 5, rear: 5, floorCap: 600 };
}

export interface ShedSpec {
  width: number; // ft, along the street
  depth: number; // ft
  height: number; // ft
}

export const shedArea = (s: ShedSpec) => s.width * s.depth;

/** Setbacks that apply to this shed on this lot. */
export function shedSetbacks(lot: Lot, s: ShedSpec) {
  const t = shedTable(lot.areaSqft);
  const small = shedArea(s) <= 150 && s.height <= 10;
  return { ...t, side: small ? 5 : t.side, rear: small ? 5 : t.rear, small };
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

/** Every rule this shed position has to meet, pass or fail. `heatedArea` is the house's heated sq ft. */
export function checkShed(lot: Lot, rect: FrameRect, s: ShedSpec, heatedArea: number | null): Finding[] {
  const sb = shedSetbacks(lot, s);
  const out: Finding[] = [];
  const corners = rectCorners(rect);
  const inside = corners.every((c) => insideLot(lot, c));
  out.push({ ok: inside, level: inside ? "pass" : "fail", message: inside ? "Inside the lot lines" : "Part of the shed is outside the lot lines", cite: "Lot lines from Wake County GIS" });

  const minTo = (kind: "side" | "rear" | "street") => {
    const ds = lot.sides.filter((x) => x.kind === kind).map((x) => rectToSegment(rect, x.a, x.b));
    return ds.length ? Math.min(...ds) : null;
  };
  for (const [kind, need, label] of [
    ["side", sb.side, "side lot line"],
    ["rear", sb.rear, "rear lot line"],
    ["street", sb.sideStreet, "side street"],
  ] as const) {
    const d = minTo(kind);
    if (d === null) continue;
    const ok = d + 0.05 >= need;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmt(d)} ft from the ${label}; needs at least ${need} ft${sb.small && kind !== "street" ? " (small shed)" : ""}`, cite: "Raleigh UDO Sec. 6.7.2, Table F" });
  }

  if (lot.house) {
    const ok = rect.v0 + 0.05 >= lot.house.v0;
    out.push({ ok, level: ok ? "pass" : "fail", message: ok ? "At or behind the front wall of the house" : `${fmt(lot.house.v0 - rect.v0)} ft in front of the front wall of the house; it has to be at or behind it`, cite: "Raleigh UDO Sec. 6.7.2, Table F (primary street)" });
  } else {
    out.push({ ok: true, level: "warn", message: "Couldn't find the house on the city's building map. The shed has to be at or behind the front wall of the house; confirm that", cite: "Raleigh UDO Sec. 6.7.2, Table F (primary street)" });
  }

  const nearest = [lot.house, ...lot.others].filter(Boolean).map((b) => Math.min(...b!.ring.map((p, i, r) => rectToSegment(rect, p, r[(i + 1) % r.length]))));
  if (nearest.length) {
    const d = Math.min(...nearest);
    const ok = d + 0.05 >= 6;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmt(d)} ft from the nearest building; needs at least 6 ft`, cite: "Raleigh UDO Sec. 6.7.2" });
  }

  const okH = s.height <= 26;
  out.push({ ok: okH, level: okH ? "pass" : "fail", message: `${fmt(s.height)} ft tall; the limit is 26 ft`, cite: "Raleigh UDO Sec. 6.7.2, Table G" });

  // Table E caps all accessory buildings together. Existing outbuildings come from the city's building
  // map (footprint area, a stand-in for floor area), so the total is a close estimate, not a survey.
  const cap = Math.max(sb.floorCap, heatedArea ? heatedArea * 0.5 : 0);
  const existing = lot.others.reduce((sum, b) => sum + b.area, 0);
  const total = shedArea(s) + existing;
  const okA = total <= cap;
  out.push({
    ok: okA,
    level: okA ? "pass" : "fail",
    message: existing
      ? `${fmt(shedArea(s))} sq ft plus about ${Math.round(existing)} sq ft of outbuildings already on the lot is ${Math.round(total)} sq ft; all accessory buildings together can total up to ${Math.round(cap)} sq ft`
      : `${fmt(shedArea(s))} sq ft; all accessory buildings together can total up to ${Math.round(cap)} sq ft`,
    cite: "Raleigh UDO Sec. 6.7.2, Table E",
  });
  return out;
}

/** Which permit Raleigh issues for this shed (city permit guidance). */
export function shedPermit(s: ShedSpec): { kind: "zoning" | "building"; message: string } {
  const big = Math.max(s.width, s.depth, s.height) > 12;
  return big
    ? { kind: "building", message: "Over 12 ft in at least one direction, so Raleigh needs a building permit (with construction drawings), not just a zoning permit" }
    : { kind: "zoning", message: "12 ft or less in every direction, so Raleigh needs a zoning permit" };
}

// ---------------------------------------------------------------- fences (Sec. 7.2.8)

export type FenceStyle = "privacy" | "picket" | "chain_link" | "other";
export interface FenceSpec {
  height: number;
  style: FenceStyle;
}
export interface FenceSegment {
  a: Pt;
  b: Pt;
}

/** Within this distance of a street lot line, a fence counts as in the front or side street setback (conservative). */
export const STREET_SETBACK_FT = 20;

export function checkFence(lot: Lot, segs: FenceSegment[], f: FenceSpec): { findings: Finding[]; streetSegments: number[] } {
  const out: Finding[] = [];
  const streetLines = lot.sides.filter((s) => s.kind === "front" || s.kind === "street");
  const streetSegments: number[] = [];
  segs.forEach((g, i) => {
    const d = Math.min(...streetLines.map((s) => Math.min(distToSegment(g.a, s.a, s.b), distToSegment(g.b, s.a, s.b))));
    if (d < STREET_SETBACK_FT) streetSegments.push(i);
  });
  const nearStreet = streetSegments.length > 0;
  if (nearStreet) {
    const okH = f.height <= 6.5;
    out.push({ ok: okH, level: okH ? "pass" : "fail", message: `Part of the fence is in a street setback, where the limit is 6.5 ft; this one is ${fmt(f.height)} ft`, cite: "Raleigh UDO Sec. 7.2.8.8" });
    if (f.height > 4) {
      const okO = f.style !== "privacy";
      out.push({ ok: okO, level: okO ? "warn" : "fail", message: okO ? "Above 4 ft it has to be at least 50% open in the street setback; confirm the style" : "A solid privacy fence over 4 ft isn't allowed in a street setback; above 4 ft it has to be at least 50% open", cite: "Raleigh UDO Sec. 7.2.8.8" });
    }
    const okC = f.style !== "chain_link";
    if (!okC) out.push({ ok: false, level: "fail", message: "Chain-link fences aren't allowed in a front or side street setback", cite: "Raleigh UDO Sec. 7.2.8.6" });
  }
  const okMax = f.height <= 8;
  out.push({ ok: okMax, level: okMax ? "pass" : "fail", message: `${fmt(f.height)} ft tall; the limit in side and rear setbacks is 8 ft`, cite: "Raleigh UDO Sec. 7.2.8.9" });
  out.push({ ok: true, level: "warn", message: "Keep the fence out of drainage and utility easements unless the city approves it in writing, and check the survey for the exact lot line", cite: "Raleigh UDO Sec. 7.2.8" });
  return { findings: out, streetSegments };
}

// ---------------------------------------------------------------- helpers

export function insideLot(lot: Lot, p: Pt): boolean {
  const r = lot.ring;
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i];
    const b = r[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
