/**
 * Turning "in the back of the lot, near the road" into a position, then making it legal. The AI (or the
 * keyword reader below) only turns words into a PlacementIntent; code finds the spot.
 */
import { distToSegment, rectCorners, rectToSegment, type FrameRect, type Pt } from "./geometry";
import { distToKind, type Lot } from "./lot";
import type { FenceSegment, FenceSpec, Finding, Rules, ShedSpec, SiteContext } from "./jurisdiction";
import { insideLot } from "./raleigh";

export interface PlacementIntent {
  depth?: "back" | "middle" | "front" | null;
  lateral?: "left" | "right" | "center" | null;
  /** Near a street other than the front (corner lot), or the street generally. */
  nearRoad?: boolean;
  fromRear?: number | null;
  fromLeft?: number | null;
  fromRight?: number | null;
}

/** Plain keyword reading of a location, used when AI isn't set up (and to check the AI's reading). */
export function readPlacement(text: string): PlacementIntent {
  const t = ` ${text.toLowerCase()} `;
  const num = (re: RegExp) => {
    const m = re.exec(t);
    return m ? Number(m[1]) : null;
  };
  return {
    depth: /\b(back|rear|behind)\b/.test(t) ? "back" : /\b(middle|center of the (yard|lot))\b/.test(t) ? "middle" : /\bfront\b/.test(t) ? "front" : null,
    lateral: /\bleft\b/.test(t) ? "left" : /\bright\b/.test(t) ? "right" : /\b(center|middle)\b/.test(t) ? "center" : null,
    nearRoad: /\b(road|street|side street)\b/.test(t),
    fromRear: num(/(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')?\s*(?:from|off) (?:the )?(?:back|rear)/),
    fromLeft: num(/(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')?\s*(?:from|off) (?:the )?left/),
    fromRight: num(/(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')?\s*(?:from|off) (?:the )?right/),
  };
}

/** How far a rectangle sits from the rear / left / right lot lines. */
function gaps(lot: Lot, r: FrameRect) {
  const minTo = (pred: (s: Lot["sides"][number]) => boolean) => {
    const ds = lot.sides.filter(pred).map((s) => rectToSegment(r, s.a, s.b));
    return ds.length ? Math.min(...ds) : Infinity;
  };
  return {
    rear: minTo((s) => s.kind === "rear"),
    left: minTo((s) => (s.kind === "side" || s.kind === "street") && s.hand === "left"),
    right: minTo((s) => (s.kind === "side" || s.kind === "street") && s.hand === "right"),
    road: (() => {
      const others = lot.sides.filter((s) => s.kind === "street");
      const pool = others.length ? others : lot.sides.filter((s) => s.kind === "front");
      return Math.min(...pool.map((s) => rectToSegment(r, s.a, s.b)));
    })(),
  };
}

function score(lot: Lot, r: FrameRect, intent: PlacementIntent) {
  const g = gaps(lot, r);
  const uc = (r.u0 + r.u1) / 2;
  const vc = (r.v0 + r.v1) / 2;
  let s = 0;
  if (intent.depth === "back") s += g.rear * 3;
  else if (intent.depth === "front") s += r.v0 * 3;
  else if (intent.depth === "middle") s += Math.abs(vc - lot.maxV / 2) * 2;
  if (intent.lateral === "left") s += g.left * 2;
  else if (intent.lateral === "right") s += g.right * 2;
  else if (intent.lateral === "center") s += Math.abs(uc - (lot.minU + lot.maxU) / 2);
  if (intent.nearRoad) s += g.road * 2;
  if (intent.fromRear != null) s += Math.abs(g.rear - intent.fromRear) * 10;
  if (intent.fromLeft != null) s += Math.abs(g.left - intent.fromLeft) * 10;
  if (intent.fromRight != null) s += Math.abs(g.right - intent.fromRight) * 10;
  // with nothing said, default to the back of the lot, which is where sheds usually go
  if (!intent.depth && intent.fromRear == null) s += g.rear;
  return s;
}

export interface ShedPlacement {
  rect: FrameRect | null;
  findings: Finding[];
  /** How far the legal spot is from the spot described, in feet (0 = exactly as described). */
  movedBy: number;
  rotated: boolean;
  gaps: { rear: number; left: number; right: number; road: number } | null;
}

/**
 * The best legal spot for a shed, closest to what was described. Searches positions 1 ft apart across
 * the lot (both orientations); a spot counts only if every one of the town's rules passes.
 */
export function placeShed(lot: Lot, s: ShedSpec, intent: PlacementIntent, rules: Rules, ctx: SiteContext): ShedPlacement {
  const checkShed = (_lot: Lot, r: FrameRect, spec: ShedSpec) => rules.checkShed(_lot, r, spec, ctx);
  type Cand = { r: FrameRect; sc: number; rotated: boolean };
  // Big lots are searched on a coarser grid first, then refined to the foot around the winner, so a
  // two-acre lot answers as fast as a small one.
  const span = Math.max(lot.maxU - lot.minU, lot.maxV);
  const coarse = span > 300 ? 4 : span > 150 ? 2 : 1;
  const grid = (step: number, only?: { rotated: boolean; u: [number, number]; v: [number, number] }) => {
    const out: Cand[] = [];
    for (const rotated of only ? [only.rotated] : s.width === s.depth ? [false] : [false, true]) {
      const w = rotated ? s.depth : s.width;
      const d = rotated ? s.width : s.depth;
      const [uLo, uHi] = only?.u ?? [lot.minU, lot.maxU];
      const [vLo, vHi] = only?.v ?? [0, lot.maxV];
      for (let u = Math.max(lot.minU, uLo); u + w <= Math.min(lot.maxU, uHi + w); u += step) {
        for (let v = Math.max(0, vLo); v + d <= Math.min(lot.maxV, vHi + d); v += step) {
          const r = { u0: u, u1: u + w, v0: v, v1: v + d };
          if (!rectCorners(r).every((c) => insideLot(lot, c))) continue;
          out.push({ r, sc: score(lot, r, intent) + (rotated ? 0.5 : 0), rotated });
        }
      }
    }
    // best match first
    return out.sort((a, b) => a.sc - b.sc);
  };
  const legal = (c: Cand) => checkShed(lot, c.r, s).every((f) => f.level !== "fail");
  const candidates = grid(coarse);
  const bestAny = candidates[0] ?? null;
  // the first one that passes every rule wins
  let bestLegal: Cand | null = candidates.find(legal) ?? null;
  if (bestLegal && coarse > 1) {
    const b: Cand = bestLegal;
    const near = grid(1, { rotated: b.rotated, u: [b.r.u0 - coarse, b.r.u0 + coarse], v: [b.r.v0 - coarse, b.r.v0 + coarse] });
    bestLegal = near.find((c) => c.sc <= b.sc && legal(c)) ?? b;
  }
  if (!bestLegal) {
    const fallback = bestAny?.r ?? null;
    return { rect: null, findings: fallback ? checkShed(lot, fallback, s) : [], movedBy: 0, rotated: false, gaps: null };
  }
  const movedBy = bestAny ? Math.hypot((bestAny.r.u0 + bestAny.r.u1 - bestLegal.r.u0 - bestLegal.r.u1) / 2, (bestAny.r.v0 + bestAny.r.v1 - bestLegal.r.v0 - bestLegal.r.v1) / 2) : 0;
  return { rect: bestLegal.r, findings: checkShed(lot, bestLegal.r, s), movedBy: Math.round(movedBy), rotated: bestLegal.rotated, gaps: gaps(lot, bestLegal.r) };
}

/** Moves a placed shed by a spoken adjustment ("move it left 5 feet"), then re-checks it. */
export function nudge(r: FrameRect, text: string): FrameRect | null {
  const t = text.toLowerCase();
  const n = Number(/(\d+(?:\.\d+)?)/.exec(t)?.[1] ?? 3);
  const du = /\bleft\b/.test(t) ? -n : /\bright\b/.test(t) ? n : 0;
  const dv = /\b(back|toward the back|further back|rear)\b/.test(t) ? n : /\b(forward|toward the (front|street|road)|up front)\b/.test(t) ? -n : 0;
  if (!du && !dv) return null;
  return { u0: r.u0 + du, u1: r.u1 + du, v0: r.v0 + dv, v1: r.v1 + dv };
}

// ---------------------------------------------------------------- fences

export type FenceLayout = "backyard" | "rear" | "left" | "right" | "perimeter";

export function readFenceLayout(text: string): FenceLayout {
  const t = text.toLowerCase();
  if (/\b(whole|entire|all the way around|perimeter|around the ((whole|entire) )?(lot|property)|around the (whole|entire) yard)\b/.test(t)) return "perimeter";
  if (/\bleft\b/.test(t) && !/\bright\b/.test(t) && !/\bback\b/.test(t)) return "left";
  if (/\bright\b/.test(t) && !/\bleft\b/.test(t) && !/\bback\b/.test(t)) return "right";
  if (/\b(back line|rear line|along the back|back property line|rear property line)\b/.test(t)) return "rear";
  return "backyard";
}

/** Clips a lot side to the part behind a given depth (v >= vMin), keeping a sensible straight piece. */
function clipBehind(a: Pt, b: Pt, vMin: number): FenceSegment | null {
  const inA = a.y >= vMin;
  const inB = b.y >= vMin;
  if (inA && inB) return { a, b };
  if (!inA && !inB) return null;
  const t = (vMin - a.y) / (b.y - a.y);
  const p = { x: a.x + (b.x - a.x) * t, y: vMin };
  return inA ? { a, b: p } : { a: p, b };
}

export interface FencePlan {
  segments: FenceSegment[];
  length: number;
  findings: Finding[];
  streetSegments: number[];
}

/**
 * Lays the fence on the lot lines. A backyard fence runs along the rear line and both sides up to the
 * back of the house, then returns to the house's back corners. Code measures the length.
 */
export function planFence(lot: Lot, layout: FenceLayout, f: FenceSpec, rules: Rules, ctx: SiteContext): FencePlan {
  const segs: FenceSegment[] = [];
  const houseBack = lot.house ? lot.house.v1 : lot.maxV / 2;
  const take = (pred: (s: Lot["sides"][number]) => boolean, vMin = -Infinity) => {
    for (const s of lot.sides.filter(pred)) {
      const g = vMin === -Infinity ? { a: s.a, b: s.b } : clipBehind(s.a, s.b, vMin);
      if (g && Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) > 0.5) segs.push(g);
    }
  };
  if (layout === "perimeter") take(() => true);
  else if (layout === "rear") take((s) => s.kind === "rear");
  else if (layout === "left") take((s) => s.kind !== "front" && s.kind !== "rear" && s.hand === "left");
  else if (layout === "right") take((s) => s.kind !== "front" && s.kind !== "rear" && s.hand === "right");
  else {
    take((s) => s.kind === "rear");
    take((s) => (s.kind === "side" || s.kind === "street"), houseBack);
    if (lot.house) {
      // returns from each side line to the house's back corners
      const leftX = Math.min(...segs.filter((g) => g.a.y === houseBack || g.b.y === houseBack).map((g) => (g.a.y === houseBack ? g.a.x : g.b.x)));
      const rightX = Math.max(...segs.filter((g) => g.a.y === houseBack || g.b.y === houseBack).map((g) => (g.a.y === houseBack ? g.a.x : g.b.x)));
      // The back corners are the house's own corners near its back wall, not its bounding box, so an
      // L-shaped house still gets a fence that closes against the wall.
      const back = lot.house.ring.filter((p) => p.y >= houseBack - 3);
      const leftCorner = back.reduce((m, p) => (p.x < m.x ? p : m), back[0]);
      const rightCorner = back.reduce((m, p) => (p.x > m.x ? p : m), back[0]);
      if (Number.isFinite(leftX) && leftCorner && leftX < leftCorner.x) segs.push({ a: { x: leftX, y: houseBack }, b: leftCorner });
      if (Number.isFinite(rightX) && rightCorner && rightX > rightCorner.x) segs.push({ a: rightCorner, b: { x: rightX, y: houseBack } });
    }
  }
  const length = Math.round(segs.reduce((s, g) => s + Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y), 0));
  const { findings, streetSegments } = rules.checkFence(lot, segs, f, ctx);
  return { segments: segs, length, findings, streetSegments };
}

export { distToKind, distToSegment };
