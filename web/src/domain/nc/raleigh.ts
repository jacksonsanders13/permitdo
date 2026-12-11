/**
 * City of Raleigh rules for sheds (accessory structures) and fences at detached houses, from the
 * Unified Development Ordinance as read on 2026-12-05 (udo.raleighnc.gov). Code decides pass/fail;
 * every finding cites its section so the contractor can check it.
 *
 * Not covered yet (said so in the output instead of guessed): alleys, thoroughfare fence rules
 * (Sec. 7.2.8.3), sight triangles, historic overlay review, easements, septic areas.
 */
import { distToSegment, rectCorners, rectToSegment, type FrameRect, type Pt } from "./geometry";
import type { FenceSegment, FenceSpec, Finding, Rules, ShedSpec } from "./jurisdiction";
import type { Lot } from "./lot";

export type { FenceSegment, FenceSpec, FenceStyle, Finding, ShedSpec } from "./jurisdiction";

export const RALEIGH_SOURCE = "City of Raleigh UDO, read 2026-12-05";

// ---------------------------------------------------------------- sheds (Sec. 6.7.2)

/** Table F setbacks by lot size, with Table E's combined floor-area cap. */
export function shedTable(lotSqft: number) {
  if (lotSqft > 40_000) return { column: "lots over 40,000 sq ft", sideStreet: 15, side: 10, rear: 10, floorCap: 1200 };
  if (lotSqft >= 10_000) return { column: "lots of 10,000 to 40,000 sq ft", sideStreet: 15, side: 5, rear: 5, floorCap: 1000 };
  if (lotSqft >= 4_000) return { column: "lots of 4,000 to 9,999 sq ft", sideStreet: 10, side: 5, rear: 5, floorCap: 800 };
  return { column: "lots under 4,000 sq ft", sideStreet: 10, side: 5, rear: 5, floorCap: 600 };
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

// ---------------------------------------------------------------- the town, as PermitDo sees it

const RESIDENTIAL = /^R-(1|2|4|6|10)\b/;

export const RALEIGH: Rules = {
  code: "RA",
  name: "Raleigh",
  ordinance: "the City of Raleigh UDO",
  source: RALEIGH_SOURCE,
  unsupportedZoning: (z) => (z && !RESIDENTIAL.test(z) ? `PermitDo covers houses in Raleigh's residential districts (R-1 to R-10) so far.` : null),
  checkShed: (lot, rect, s, ctx) => checkShed(lot, rect, s, ctx.heatedArea),
  shedPermit,
  checkFence: (lot, segs, f) => checkFence(lot, segs, f),
  fencePermit: "Raleigh needs a zoning permit for a new fence",
  filing: {
    fence: [
      "Apply in Raleigh's Permit and Development Portal (raleighnc.gov, Permits). Fences are portal-only.",
      "Attach: this site plan, the property survey with the fence drawn on it, and a picture of the fence style.",
      "Contractors must be registered in the portal before managing a project.",
    ],
    shed: [
      "Email or upload the filled Residential Permit Application (attached) with this site plan and the property survey with the shed drawn on it.",
      "Sheds over 12 ft in any direction need a building permit, with construction drawings.",
      "Contractors must be registered in the Permit and Development Portal before managing a project.",
    ],
  },
  byHand: {
    shed: [
      "Existing and proposed total impervious surface (sq ft), from the survey or a site visit",
      "The property owner's email and phone, if you have them",
      "Your signature and the date on page 2 of the application",
    ],
    fence: [
      "Type the values from the package into Raleigh's Permit and Development Portal (fences are applied for online)",
      "Attach the property survey with the fence drawn on it, and a picture of the fence style",
    ],
  },
  dataNote: "Lot lines and buildings are from Wake County and City of Raleigh GIS, not a survey. Raleigh asks for the property survey with the work drawn on it: check this plan against the survey and attach both.",
  form: "raleigh-residential",
  facts(type, lot, s, ctx) {
    const out: string[] = [`Rules are from the ${RALEIGH_SOURCE}. PermitDo covers detached houses in Raleigh's residential districts (R-1 to R-10).`];
    if (type !== "fence") {
      const t = shedTable(lot?.areaSqft ?? 10_000);
      out.push(
        "Sheds (Raleigh UDO Sec. 6.7.2): no closer than 6 ft to the house or any other building; at or behind the front wall of the house; at most 26 ft tall (Table G).",
        "Shed setbacks by lot size (Table F): lots under 4,000 sq ft and 4,000 to 9,999 sq ft: 5 ft from side and rear lot lines, 10 ft from a side street. 10,000 to 40,000 sq ft: 5 ft side and rear, 15 ft side street. Over 40,000 sq ft: 10 ft side and rear, 15 ft side street. A shed of 150 sq ft or less and 10 ft or less tall only needs 5 ft from side and rear lines on any lot.",
        `All accessory buildings on a lot together can total up to ${lot ? `${Math.round(t.floorCap).toLocaleString("en-US")} sq ft on this lot (${t.column})` : "600 to 1,200 sq ft depending on lot size"}, or half the house's heated area if that's more (Table E)${ctx.heatedArea ? `; this house has ${Math.round(ctx.heatedArea).toLocaleString("en-US")} sq ft heated, so the cap here is ${Math.round(Math.max(t.floorCap, ctx.heatedArea * 0.5)).toLocaleString("en-US")} sq ft` : ""}.`,
        "Permit kind: a shed 12 ft or less in every direction needs a zoning permit; over 12 ft in any direction needs a building permit with construction drawings.",
      );
      if (lot && s) {
        const sb = shedSetbacks(lot, s);
        out.push(`This shed (${s.width} by ${s.depth} ft, ${s.height} ft tall) on this lot needs ${sb.side} ft from side lot lines, ${sb.rear} ft from the rear line${lot.corner ? `, ${sb.sideStreet} ft from the side street` : ""}. ${shedPermit(s).message}.`);
      }
    }
    if (type !== "shed") {
      out.push(
        `Fences (Raleigh UDO Sec. 7.2.8): up to 8 ft tall in side and rear setbacks (7.2.8.9). In a front or side street setback (PermitDo treats within ${STREET_SETBACK_FT} ft of a street line as in it): up to 6.5 ft, and above 4 ft it has to be at least 50% open, so no solid privacy fence over 4 ft there (7.2.8.8). No chain link in a front or side street setback (7.2.8.6).`,
        "Fences stay out of drainage and utility easements unless the city approves in writing; the survey shows the exact lot line. Raleigh needs a zoning permit for a new fence.",
      );
    }
    return out;
  },
};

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
