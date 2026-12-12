/**
 * Town of Holly Springs rules for sheds (detached accessory buildings) and fences at detached houses, from the
 * Holly Springs Unified Development Ordinance (Supplement #7). Code decides pass/fail; every finding cites its
 * section.
 *
 * - Sheds:
 *   - side and rear setbacks by district and size (Table 2.2.1-A): under 144 sq ft 5 ft in RR and SR, 3 ft in
 *     NR, NCR and MXR; 144 sq ft or more 10 ft in RR, 6 ft in SR, 5 ft in the others;
 *   - in rear and side-interior yards only (3.4.2.B.3): not in front of the house, not beside it on a street
 *     side (yards as defined in Chapter 12);
 *   - at most 2 detached accessory buildings per lot, except RR (3.4.2.B.2);
 *   - all of them together at most 50% of the house's finished floor area (100% on RR lots over 2 acres)
 *     (3.4.2.B.1);
 *   - 25 ft tall at most (30 in MXR), and never taller than the house (Table 2.2.1-A, N14);
 *   - not in easements, over a septic field or repair area, in sight triangles or in perimeter buffers (3.4.1).
 * - Permits, 11.8.B.3: a UDO Permit for any new structure or added impervious surface, so for every shed; a
 *   building permit too over 12 ft in any dimension (which can serve as the UDO Permit). Fences at houses are
 *   exempt (11.8.B.3.g).
 * - Fences, 3.4.2.H: front yard 4 ft; side-corner yard 4 ft, or 6 ft behind half the house's depth; side-interior
 *   and rear yards 6 ft. Front and side-corner yards take picket, brick or ornamental fence only (no privacy, no
 *   chain-link).
 *
 * Not covered (said in the output instead of guessed): PUD and conditional-district conditions, thoroughfare
 * setbacks, easements and buffers (need the plat), the house's height, HOA rules.
 */
import { rectCorners, rectToSegment, type FrameRect, type Pt } from "./geometry";
import { clearOfBuildings } from "./fuquay";
import { fmtFt, type FenceSegment, type FenceSpec, type Finding, type Rules, type ShedSpec, type SiteContext } from "./jurisdiction";
import type { Lot } from "./lot";
import { insideLot } from "./raleigh";

export const HOLLY_SPRINGS_SOURCE = "Town of Holly Springs Unified Development Ordinance (Supplement #7), read 2026-12-11";

/** Table 2.2.1-A. */
const DISTRICTS: Record<string, { front: number; small: number; big: number; height: number }> = {
  RR: { front: 20, small: 5, big: 10, height: 25 },
  SR: { front: 20, small: 5, big: 6, height: 25 },
  NR: { front: 5, small: 3, big: 5, height: 25 },
  NCR: { front: 5, small: 3, big: 5, height: 25 },
  MXR: { front: 5, small: 3, big: 5, height: 30 },
};

/** "SR CD" -> "SR". A legacy PUD's accessory structures follow SR's standards unless its master plan says otherwise (1.6.H.2). */
export const hollyDistrict = (zoning: string | null) => {
  const z = (zoning ?? "").toUpperCase().replace(/[\s-]*CD$/, "").trim();
  return z === "PUD" ? "SR" : z;
};
export const isHollyPud = (zoning: string | null) => /^PUD/i.test((zoning ?? "").trim());
const PUD_NOTE: Finding = {
  ok: true,
  level: "warn",
  message: "This lot is in a planned unit development (PUD). Its master plan can set different standards; where it doesn't, sheds follow the SR district's standards, which PermitDo checked. Check the PUD master plan or ask Holly Springs Planning",
  cite: "Holly Springs UDO 1.6.H.2",
};

/** Which yard a point is in (Chapter 12): front, side-corner (beside the house on a different street), or other. */
function yardOf(lot: Lot, p: Pt, frontDepth: number): "front" | "corner" | null {
  const h = lot.house;
  if (!h) return p.y < frontDepth ? "front" : null;
  if (p.y < h.v0 - 0.5) return "front";
  if (p.y < h.v1 - 0.5) {
    const frontStreet = lot.sides.find((s) => s.kind === "front")?.street ?? null;
    const hands = lot.sides.filter((s) => s.kind === "street" && s.street !== frontStreet).map((s) => s.hand);
    if (hands.includes("left") && p.x < h.u0 - 0.5) return "corner";
    if (hands.includes("right") && p.x > h.u1 + 0.5) return "corner";
  }
  return null;
}

export function hollyShed(lot: Lot, rect: FrameRect, s: ShedSpec, ctx: SiteContext): Finding[] {
  const district = hollyDistrict(ctx.zoning);
  const d = DISTRICTS[district] ?? DISTRICTS.SR;
  const area = s.width * s.depth;
  const out: Finding[] = [];
  const inside = rectCorners(rect).every((c) => insideLot(lot, c));
  out.push({ ok: inside, level: inside ? "pass" : "fail", message: inside ? "Inside the lot lines" : "Part of the shed is outside the lot lines", cite: "Lot lines from Wake County GIS" });
  const overlap = clearOfBuildings(lot, rect);
  if (overlap) out.push(overlap);

  const need = area < 144 ? d.small : d.big;
  for (const kind of ["side", "rear"] as const) {
    const ds = lot.sides.filter((x) => x.kind === kind).map((x) => rectToSegment(rect, x.a, x.b));
    if (!ds.length) continue;
    const dist = Math.min(...ds);
    const ok = dist + 0.05 >= need;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(dist)} ft from the ${kind} lot line; needs at least ${need} ft for a shed ${area < 144 ? "under 144 sq ft" : "of 144 sq ft or more"}`, cite: "Holly Springs UDO Table 2.2.1-A" });
  }

  // Rear and side-interior yards only.
  const corners = rectCorners(rect);
  const yards = corners.map((c) => yardOf(lot, c, d.front));
  if (lot.house) {
    if (yards.includes("front")) out.push({ ok: false, level: "fail", message: `${fmtFt(lot.house.v0 - rect.v0)} ft in front of the front wall of the house; sheds go in the rear and side-interior yards only`, cite: "Holly Springs UDO 3.4.2.B.3" });
    else if (yards.includes("corner")) out.push({ ok: false, level: "fail", message: "Beside the house on the side street (0 ft from the side-corner yard line); sheds go in the rear and side-interior yards only", cite: "Holly Springs UDO 3.4.2.B.3" });
    else out.push({ ok: true, level: "pass", message: "In the rear or side-interior yard", cite: "Holly Springs UDO 3.4.2.B.3" });
  } else {
    out.push({ ok: true, level: "warn", message: "The building map doesn't show this house. The shed has to be behind the front of the house and not beside it on a side street; check on site", cite: "Holly Springs UDO 3.4.2.B.3" });
  }

  const okH = s.height <= d.height;
  out.push({ ok: okH, level: okH ? (s.height > 15 ? "warn" : "pass") : "fail", message: okH ? `${fmtFt(s.height)} ft tall; the limit is ${d.height} ft, and never taller than the house${s.height > 15 ? "; confirm the house is taller" : ""}` : `${fmtFt(s.height)} ft tall; the limit is ${d.height} ft`, cite: "Holly Springs UDO Table 2.2.1-A (N14)" });

  if (lot.house) {
    if (district !== "RR") {
      const count = lot.others.length + 1;
      const ok = count <= 2;
      out.push({ ok, level: ok ? "pass" : "fail", message: lot.others.length ? `${lot.others.length} other outbuilding${lot.others.length > 1 ? "s" : ""} already on the map, so this would be ${count}; the limit is 2 per lot` : "The only outbuilding on the lot; the limit is 2 per lot", cite: "Holly Springs UDO 3.4.2.B.2" });
    }
  } else if (district !== "RR") {
    out.push({ ok: true, level: "warn", message: "The building map doesn't show this house, so existing sheds aren't counted. Holly Springs allows 2 detached accessory buildings per lot; confirm on site", cite: "Holly Springs UDO 3.4.2.B.2" });
  }

  if (ctx.heatedArea) {
    const pct = district === "RR" && lot.areaSqft > 2 * 43560 ? 1 : 0.5;
    const existing = lot.house ? lot.others.reduce((sum, b) => sum + b.area, 0) : 0;
    const total = area + existing;
    const cap = ctx.heatedArea * pct;
    const ok = total <= cap;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${existing ? `${fmtFt(area)} sq ft plus about ${Math.round(existing)} sq ft of outbuildings already on the lot is ${Math.round(total)} sq ft` : `${fmtFt(area)} sq ft`}; all detached accessory buildings together can be at most ${pct * 100}% of the house's ${Math.round(ctx.heatedArea).toLocaleString("en-US")} finished sq ft (${Math.round(cap).toLocaleString("en-US")})`, cite: "Holly Springs UDO 3.4.2.B.1" });
  } else {
    out.push({ ok: true, level: "warn", message: "County records don't list the house's finished area. All detached accessory buildings together can be at most 50% of it; confirm", cite: "Holly Springs UDO 3.4.2.B.1" });
  }

  out.push({ ok: true, level: "warn", message: "Keep the shed out of easements, perimeter buffers and sight triangles, and off any septic field or repair area. Check the survey and plat", cite: "Holly Springs UDO 3.4.1" });
  if (isHollyPud(ctx.zoning)) out.push(PUD_NOTE);
  else if (/CD$/i.test(ctx.zoning ?? "")) out.push({ ok: true, level: "warn", message: `This lot is in a conditional district (${ctx.zoning}); its approved conditions can set different standards. Check with Holly Springs Planning`, cite: "Holly Springs UDO 2.2.1.A" });
  return out;
}

export function hollyShedPermit(s: ShedSpec): { kind: "zoning" | "building"; message: string } {
  return Math.max(s.width, s.depth, s.height) > 12
    ? { kind: "building", message: "Over 12 ft in a dimension, so it needs a building permit from Holly Springs, which also serves as the UDO Permit" }
    : { kind: "zoning", message: "Holly Springs needs a UDO Permit for every shed; at 12 ft or less in every direction, no building permit" };
}

export function hollyFence(lot: Lot, segs: FenceSegment[], f: FenceSpec, ctx: SiteContext): { findings: Finding[]; streetSegments: number[] } {
  const d = DISTRICTS[hollyDistrict(ctx.zoning)] ?? DISTRICTS.SR;
  const out: Finding[] = [];
  const streetSegments: number[] = [];
  let front = false;
  let cornerNear = false;
  let cornerBack = false;
  const h = lot.house;
  segs.forEach((g, i) => {
    const pts = [0.1, 0.5, 0.9].map((t) => ({ x: g.a.x + (g.b.x - g.a.x) * t, y: g.a.y + (g.b.y - g.a.y) * t }));
    const ys = pts.map((p) => ({ p, y: yardOf(lot, p, d.front) }));
    if (ys.some((x) => x.y)) streetSegments.push(i);
    if (ys.some((x) => x.y === "front")) front = true;
    for (const x of ys.filter((x) => x.y === "corner")) {
      if (h && x.p.y > (h.v0 + h.v1) / 2) cornerBack = true;
      else cornerNear = true;
    }
  });
  const decorative = f.style === "picket";
  if (front || cornerNear) {
    const ok = f.height <= 4;
    out.push({ ok, level: ok ? "pass" : "fail", message: `Part of the fence is in the ${front ? "front" : "side-corner"} yard, where fences can be at most 4 ft; this one is ${fmtFt(f.height)} ft`, cite: "Holly Springs UDO 3.4.2.H.2" });
  }
  if (cornerBack) {
    const ok = f.height <= 6;
    out.push({ ok, level: ok ? "pass" : "fail", message: `Part of the fence is in the side-corner yard behind the middle of the house, where fences can be up to 6 ft; this one is ${fmtFt(f.height)} ft`, cite: "Holly Springs UDO 3.4.2.H.2.b" });
  }
  if (front || cornerNear || cornerBack) {
    if (!decorative) out.push({ ok: f.style === "other", level: f.style === "other" ? "warn" : "fail", message: f.style === "other" ? "In the front and side-corner yards, only wood or vinyl picket, brick or ornamental fence is allowed; make sure this style is one of those" : `${f.style === "chain_link" ? "Chain-link" : "A privacy fence"} isn't allowed in the front or side-corner yard; only wood or vinyl picket, brick or ornamental fence there`, cite: "Holly Springs UDO 3.4.2.H.4.a" });
  }
  if (segs.length > streetSegments.length) {
    const ok = f.height <= 6;
    out.push({ ok, level: ok ? "pass" : "fail", message: ok ? `${fmtFt(f.height)} ft in the side-interior and rear yards; the limit is 6 ft` : `${fmtFt(f.height)} ft is over the 6 ft limit for side-interior and rear yards`, cite: "Holly Springs UDO 3.4.2.H.2.c" });
  }
  if (!h) out.push({ ok: true, level: "warn", message: `The building map doesn't show this house, so the front yard was taken as the first ${d.front} ft from the street. The 4 ft limit applies all the way back to the front of the house; check on site`, cite: "Holly Springs UDO 3.4.2.H.2" });
  out.push({ ok: true, level: "warn", message: "The finished side faces out. Keep the fence out of sight triangles, perimeter buffers and easements, and off any septic field", cite: "Holly Springs UDO 3.4.2.H.3, 3.4.1" });
  if (isHollyPud(ctx.zoning)) out.push(PUD_NOTE);
  return { findings: out, streetSegments };
}

export const HOLLY_SPRINGS: Rules = {
  code: "HS",
  name: "Holly Springs",
  ordinance: "the Town of Holly Springs Unified Development Ordinance",
  source: HOLLY_SPRINGS_SOURCE,
  unsupportedZoning(z) {
    if (!z) return null;
    return DISTRICTS[hollyDistrict(z)] ? null : "PermitDo covers houses in Holly Springs' residential districts (RR, SR, NR, NCR, MXR) and planned unit developments (PUD) so far.";
  },
  checkShed: hollyShed,
  shedPermit: hollyShedPermit,
  checkFence: hollyFence,
  fencePermit: "Holly Springs doesn't need a permit for a fence at a house",
  noFencePermit: true,
  filing: {
    shed: [
      "Apply to the Town of Holly Springs for a UDO Permit (or a building permit if the shed is over 12 ft in any dimension; it serves as the UDO Permit). Attach this site plan and the property survey.",
      "If the lot is on septic, show the septic field and repair area on the plan; the shed can't sit on them.",
    ],
    fence: ["Holly Springs doesn't need a permit for a fence at a house. Keep this plan with the job to show the fence meets the ordinance.", "If the subdivision has an HOA, get its approval before building."],
  },
  byHand: {
    shed: ["The property owner's email and phone, if you have them", "Your signature on Holly Springs' application", "Any easements, buffers or septic areas, from the survey or plat"],
    fence: ["Any easements, buffers or septic areas, from the survey or plat"],
  },
  dataNote: "Lot lines are from Wake County GIS and buildings from FEMA's USA Structures map, not a survey. Check this plan against the property survey and attach both.",
  form: null,
  facts(type, _lot, s, ctx) {
    const district = hollyDistrict(ctx.zoning);
    const d = DISTRICTS[district];
    const out = [`Rules are from the ${HOLLY_SPRINGS_SOURCE}. PermitDo covers detached houses in Holly Springs' RR, SR, NR, NCR and MXR districts (and their conditional versions) and in planned unit developments (PUD), which follow SR's accessory standards unless their master plan says otherwise.`];
    if (type !== "fence") {
      out.push(
        "Sheds in Holly Springs: side and rear setbacks by district and size (Table 2.2.1-A): under 144 sq ft 5 ft in RR and SR, 3 ft in NR, NCR and MXR; 144 sq ft or more 10 ft in RR, 6 ft in SR, 5 ft in the others. Rear and side-interior yards only (not in front of the house or beside it on a side street). At most 2 per lot except in RR; all together at most 50% of the house's finished floor area. 25 ft tall at most (30 in MXR) and never taller than the house.",
        "Permits: Holly Springs needs a UDO Permit for every shed; over 12 ft in any dimension, a building permit too (it serves as the UDO Permit).",
      );
      if (d) out.push(`This lot is ${ctx.zoning}: sheds need ${d.small} ft from side and rear lines under 144 sq ft and ${d.big} ft at 144 sq ft or more.`);
      if (s) out.push(`This shed (${s.width} by ${s.depth} ft, ${s.height} ft tall): ${hollyShedPermit(s).message}.`);
    }
    if (type !== "shed") out.push("Fences in Holly Springs (UDO 3.4.2.H): front yard 4 ft; side-corner yard 4 ft, or 6 ft behind half the house's depth; side-interior and rear yards 6 ft. Front and side-corner yards take wood or vinyl picket, brick or ornamental fence only. Finished side out. No permit for a fence at a house.");
    return out;
  },
};
