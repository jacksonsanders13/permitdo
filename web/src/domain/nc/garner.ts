/**
 * Town of Garner rules for sheds (accessory structures) and fences at detached houses, from the Garner
 * Unified Development Ordinance (adopted 2022-07-05; the copy read was archived 2026-11-12). Code decides
 * pass/fail; every finding cites its section.
 *
 * - Sheds, UDO 6.12.3.E: two accessory structures per lot at most, 20 ft tall at most, 10 ft from side lot
 *   lines and 5 ft from the rear line (or the easement line if wider), and all of them together no more
 *   than half the house's heated square footage (not in RA).
 * - Front and corner-side setbacks: 6.12.3 lists only side and rear setbacks for accessory structures, and
 *   accessory structures are not among the features 5.x lets into the required setbacks, so a shed has to
 *   meet the house's front and corner-side setbacks from the district table (Figure 5.6-C). That reading is
 *   ours; the finding says so.
 * - Fences, UDO 6.12.2.A.1: up to 4 ft in the front and corner side yards; solid fences up to 6 ft in side
 *   and rear yards (8 ft only by variance); open fences any structurally sound height in side and rear yards.
 *   Yards are defined in 13.2 (front yard: street to the front line of the house; side yard: only alongside
 *   the house).
 * - Permits, UDO 4.7.1: a Zoning Compliance Permit for every accessory structure; the NC Building Code
 *   needs a building permit too when a shed is over 12 ft in any dimension or over 144 sq ft.
 *
 * Not covered (said in the output instead of guessed): easements (need the survey), sight triangles,
 * conditional-district conditions, HOA rules.
 */
import { rectCorners, rectToSegment, type FrameRect, type Pt } from "./geometry";
import { fmtFt, type FenceSegment, type FenceSpec, type Finding, type Rules, type ShedSpec, type SiteContext } from "./jurisdiction";
import type { Lot } from "./lot";
import { clearOfBuildings } from "./fuquay";
import { insideLot } from "./raleigh";

export const GARNER_SOURCE = "Town of Garner UDO (2022), read 2026-12-10";

/** House setbacks by district, front-loaded single-family lots (UDO Figure 5.6-C). */
const DISTRICTS: Record<string, { front: number; corner: number }> = {
  RA: { front: 35, corner: 25 },
  R2: { front: 35, corner: 25 },
  R4: { front: 25, corner: 20 },
  R8: { front: 25, corner: 10 },
};

/** "R4-C" (a conditional district) -> "R4". */
export const garnerDistrict = (zoning: string | null) => (zoning ?? "").toUpperCase().replace(/\s+/g, "").replace(/-C$/, "");

const SIDE = 10;
const REAR = 5;
const MAX_HEIGHT = 20;
const MAX_COUNT = 2;

export function garnerShed(lot: Lot, rect: FrameRect, s: ShedSpec, ctx: SiteContext): Finding[] {
  const district = garnerDistrict(ctx.zoning);
  const d = DISTRICTS[district] ?? DISTRICTS.R4;
  const out: Finding[] = [];
  const inside = rectCorners(rect).every((c) => insideLot(lot, c));
  out.push({ ok: inside, level: inside ? "pass" : "fail", message: inside ? "Inside the lot lines" : "Part of the shed is outside the lot lines", cite: "Lot lines from Wake County GIS" });
  const overlap = clearOfBuildings(lot, rect);
  if (overlap) out.push(overlap);

  const minTo = (kind: "side" | "rear" | "front" | "street") => {
    const ds = lot.sides.filter((x) => x.kind === kind).map((x) => rectToSegment(rect, x.a, x.b));
    return ds.length ? Math.min(...ds) : null;
  };
  for (const [kind, need, label, cite] of [
    ["side", SIDE, "side lot line", "Garner UDO 6.12.3.E.3"],
    ["rear", REAR, "rear lot line", "Garner UDO 6.12.3.E.3"],
    ["front", d.front, "front lot line", "Garner UDO Figure 5.6-C (house front setback)"],
    ["street", d.corner, "side street", "Garner UDO Figure 5.6-C (house corner-side setback)"],
  ] as const) {
    const dist = minTo(kind);
    if (dist === null) continue;
    const ok = dist + 0.05 >= need;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(dist)} ft from the ${label}; needs at least ${need} ft`, cite });
  }

  const okH = s.height <= MAX_HEIGHT;
  out.push({ ok: okH, level: okH ? "pass" : "fail", message: `${fmtFt(s.height)} ft tall; the limit is ${MAX_HEIGHT} ft`, cite: "Garner UDO 6.12.3.E.2" });

  if (lot.house) {
    const count = lot.others.length + 1;
    const okN = count <= MAX_COUNT;
    out.push({
      ok: okN,
      level: okN ? "pass" : "fail",
      message: lot.others.length ? `${lot.others.length} other outbuilding${lot.others.length > 1 ? "s" : ""} already on the map, so this would be ${count}; the limit is ${MAX_COUNT} per lot` : `The only outbuilding on the lot; the limit is ${MAX_COUNT} per lot`,
      cite: "Garner UDO 6.12.3.E.1",
    });
  } else {
    out.push({ ok: true, level: "warn", message: `The building map doesn't show this house, so existing sheds aren't counted. Garner allows ${MAX_COUNT} accessory structures per lot (a pool counts as one); confirm on site`, cite: "Garner UDO 6.12.3.E.1" });
  }

  if (district === "RA") {
    out.push({ ok: true, level: "pass", message: "RA district: the half-of-the-house floor area limit doesn't apply", cite: "Garner UDO 6.12.3.E.4" });
  } else if (ctx.heatedArea) {
    const existing = lot.house ? lot.others.reduce((sum, b) => sum + b.area, 0) : 0;
    const total = s.width * s.depth + existing;
    const cap = ctx.heatedArea / 2;
    const okA = total <= cap;
    out.push({
      ok: okA,
      level: okA ? "pass" : "fail",
      message: `${existing ? `${fmtFt(s.width * s.depth)} sq ft plus about ${Math.round(existing)} sq ft of outbuildings already on the lot is ${Math.round(total)} sq ft` : `${fmtFt(s.width * s.depth)} sq ft`}; all accessory structures together can be at most half the house's ${Math.round(ctx.heatedArea).toLocaleString("en-US")} heated sq ft (${Math.round(cap).toLocaleString("en-US")})`,
      cite: "Garner UDO 6.12.3.E.4",
    });
  } else {
    out.push({ ok: true, level: "warn", message: "County records don't list the house's heated area. All accessory structures together can be at most half of it; confirm", cite: "Garner UDO 6.12.3.E.4" });
  }

  out.push({ ok: true, level: "warn", message: "If there's an easement along a lot line, the shed has to stay outside it, even past the setback. Check the survey", cite: "Garner UDO 6.12.3.E.3.c" });
  if (/-C$/i.test(ctx.zoning ?? "")) out.push({ ok: true, level: "warn", message: `This lot is in a conditional district (${ctx.zoning}); its approved conditions can add rules. Check with Garner Planning`, cite: "Garner UDO 5.x conditional districts" });
  return out;
}

export function garnerShedPermit(s: ShedSpec): { kind: "zoning" | "building"; message: string } {
  const big = Math.max(s.width, s.depth, s.height) > 12 || s.width * s.depth > 144;
  return big
    ? { kind: "building", message: "Over 12 ft in a dimension or over 144 sq ft, so it needs a building permit as well as Garner's Zoning Compliance Permit" }
    : { kind: "zoning", message: "Garner needs a Zoning Compliance Permit for every shed; at 12 ft or less in every direction and 144 sq ft or less, no building permit" };
}

/** Which yard a point is in, per the UDO's definitions (13.2): front, corner side (beside the house on a street side), or other. */
function streetYard(lot: Lot, p: Pt, frontDepth: number): "front" | "corner" | null {
  const h = lot.house;
  if (!h) return p.y < frontDepth ? "front" : null;
  if (p.y < h.v0 - 0.5) return "front";
  // Beside the house (the line along its back wall is the rear yard's edge).
  if (p.y < h.v1 - 0.5) {
    // Only a different street makes a corner side yard; a cul-de-sac's curved frontage is all the front street.
    const front = lot.sides.find((s) => s.kind === "front")?.street ?? null;
    const streetHands = lot.sides.filter((s) => s.kind === "street" && s.street !== front).map((s) => s.hand);
    if (streetHands.includes("left") && p.x < h.u0 - 0.5) return "corner";
    if (streetHands.includes("right") && p.x > h.u1 + 0.5) return "corner";
  }
  return null;
}

const OPEN: FenceSpec["style"][] = ["picket", "chain_link"];

export function garnerFence(lot: Lot, segs: FenceSegment[], f: FenceSpec, ctx: SiteContext): { findings: Finding[]; streetSegments: number[] } {
  const d = DISTRICTS[garnerDistrict(ctx.zoning)] ?? DISTRICTS.R4;
  const out: Finding[] = [];
  const streetSegments: number[] = [];
  segs.forEach((g, i) => {
    const pts = [0.1, 0.5, 0.9].map((t) => ({ x: g.a.x + (g.b.x - g.a.x) * t, y: g.a.y + (g.b.y - g.a.y) * t }));
    if (pts.some((p) => streetYard(lot, p, d.front))) streetSegments.push(i);
  });
  if (streetSegments.length) {
    const ok = f.height <= 4;
    out.push({ ok, level: ok ? "pass" : "fail", message: `Part of the fence is in the front or corner side yard, where fences can be at most 4 ft; this one is ${fmtFt(f.height)} ft`, cite: "Garner UDO 6.12.2.A.1" });
  }
  const behind = segs.length > streetSegments.length;
  if (behind) {
    if (OPEN.includes(f.style)) {
      out.push({ ok: true, level: "pass", message: `Open ${f.style === "chain_link" ? "chain-link" : "picket"} fence in the side and rear yards: any structurally sound height is allowed (${fmtFt(f.height)} ft)`, cite: "Garner UDO 6.12.2.A.1" });
    } else {
      const ok = f.height <= 6;
      out.push({ ok, level: ok ? "pass" : "fail", message: ok ? `${fmtFt(f.height)} ft solid fence in the side and rear yards; the limit is 6 ft` : `${fmtFt(f.height)} ft is over the 6 ft limit for solid fences in side and rear yards (8 ft only with a variance from the Board of Adjustment)`, cite: "Garner UDO 6.12.2.A.1" });
      if (f.style === "other") out.push({ ok: true, level: "warn", message: "Checked as a solid fence. If it's at least half open (like aluminum or split rail), the 6 ft limit doesn't apply in side and rear yards", cite: "Garner UDO 6.12.2.A.1" });
    }
  }
  if (!lot.house) out.push({ ok: true, level: "warn", message: `The building map doesn't show this house, so the front yard was taken as the first ${d.front} ft from the street. The 4 ft limit applies all the way back to the front of the house; check on site`, cite: "Garner UDO 13.2 (yard definitions)" });
  out.push({ ok: true, level: "warn", message: "Fences can't block the view at driveways and street corners, and need Garner's signed waiver to go in an easement. Check the survey for easements", cite: "Garner UDO 6.12.2.A; Garner Planning fence guidance" });
  return { findings: out, streetSegments };
}

export const GARNER: Rules = {
  code: "GA",
  name: "Garner",
  ordinance: "the Town of Garner UDO",
  source: GARNER_SOURCE,
  unsupportedZoning(z) {
    if (!z) return null;
    return DISTRICTS[garnerDistrict(z)] ? null : "PermitDo covers houses in Garner's residential districts (RA, R2, R4, R8) so far.";
  },
  checkShed: garnerShed,
  shedPermit: garnerShedPermit,
  checkFence: garnerFence,
  fencePermit: "Garner asks for a Zoning Compliance Permit before certain residential fences go up; check with Garner Planning",
  filing: {
    shed: [
      "Apply to the Town of Garner Planning Department for a Zoning Compliance Permit (garnernc.gov, Planning). Attach this site plan and the property survey with the shed drawn on it.",
      "If the shed needs a building permit (over 12 ft in a dimension or over 144 sq ft), apply for it at the same time; Garner takes the Zoning Compliance Permit with the building permit application.",
    ],
    fence: [
      "Ask Garner Planning whether this fence needs a Zoning Compliance Permit (garnernc.gov, Planning, Fences), and apply if it does.",
      "Attach this site plan and the property survey with the fence drawn on it.",
    ],
  },
  byHand: {
    shed: ["The property owner's email and phone, if you have them", "Your signature on Garner's application", "Any easements along the lot lines, from the survey"],
    fence: ["Garner's application, with the values from this package", "Any easements along the lot lines, from the survey"],
  },
  dataNote: "Lot lines are from Wake County GIS and buildings from FEMA's USA Structures map, not a survey. Check this plan against the property survey and attach both.",
  form: null,
  facts(type, _lot, s, ctx) {
    const d = DISTRICTS[garnerDistrict(ctx.zoning)];
    const out = [`Rules are from the ${GARNER_SOURCE}. PermitDo covers detached houses in Garner's residential districts (RA, R2, R4, R8 and their conditional versions).`];
    if (type !== "fence") {
      out.push(
        `Sheds in Garner (UDO 6.12.3.E): at most ${MAX_COUNT} accessory structures per lot (a pool counts as one), at most ${MAX_HEIGHT} ft tall, at least ${SIDE} ft from side lot lines and ${REAR} ft from the rear line, outside any easement, and all accessory structures together no more than half the house's heated square footage (not in the RA district).`,
        `PermitDo also keeps sheds out of the house's front and corner-side setbacks (Figure 5.6-C): RA and R2 35 ft front and 25 ft corner side, R4 25 and 20, R8 25 and 10.${d ? ` This lot is ${ctx.zoning}: ${d.front} ft front, ${d.corner} ft corner side.` : ""}`,
        "Permits: Garner needs a Zoning Compliance Permit for every shed (UDO 4.7.1). A building permit is needed as well when the shed is over 12 ft in any dimension or over 144 sq ft.",
      );
      if (s) out.push(`This shed (${s.width} by ${s.depth} ft, ${s.height} ft tall): ${garnerShedPermit(s).message}.`);
    }
    if (type !== "shed") {
      out.push(
        "Fences in Garner (UDO 6.12.2.A.1): up to 4 ft in the front yard (street to the front of the house) and the corner side yard (beside the house on a street side). In side and rear yards, solid fences up to 6 ft (8 ft only by variance) and open fences any structurally sound height.",
        "Fences can't block sight lines at driveways and street corners, and need a signed waiver to go in an easement. Garner asks for a Zoning Compliance Permit before certain residential fences.",
      );
    }
    return out;
  },
};
