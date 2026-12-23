/**
 * The site plan as data: what to draw and where, in lot-frame feet (street at the bottom). The chat
 * preview (SVG) and the PDF both draw from this, so they always match.
 */
import { distToSegment, rectCorners, type FrameRect, type Pt } from "./geometry";
import type { Lot } from "./lot";
import type { FenceSegment } from "./raleigh";

export interface PlanModel {
  lot: Pt[];
  sides: { a: Pt; b: Pt; label: string; street: string | null; kind: string }[];
  house: Pt[] | null;
  others: Pt[][];
  shed: { corners: Pt[]; label: string } | null;
  fence: { segments: FenceSegment[]; label: string; streetSegments: number[] } | null;
  /** Dimension lines from the new structure to lot lines. */
  dims: { a: Pt; b: Pt; label: string }[];
  /** Dimension lines from the existing buildings to lot lines. Missing on plans saved before Dec 2026. */
  existingDims?: { a: Pt; b: Pt; label: string }[];
  /** Centerlines of the streets the lot faces. Missing on plans saved before Dec 2026. */
  streets?: { name: string; path: Pt[] }[];
  /** Direction of true north in drawing coordinates (x right, y up), as a unit vector. */
  north: Pt;
  extent: { minX: number; maxX: number; minY: number; maxY: number };
}

const ft = (n: number) => `${Math.round(n)}'`;
/** Distances for the new work keep a tenth when there is one: 4.6 ft must not read as a passing 5'. */
const ftExact = (n: number) => `${Math.round(n * 10) / 10}'`;

function closestOn(p: Pt, a: Pt, b: Pt): Pt {
  const ab = { x: b.x - a.x, y: b.y - a.y };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / (ab.x * ab.x + ab.y * ab.y || 1)));
  return { x: a.x + ab.x * t, y: a.y + ab.y * t };
}

/** Shortest line from a rectangle to a lot side, for a dimension label. */
function dimTo(r: FrameRect, a: Pt, b: Pt): { a: Pt; b: Pt; d: number } {
  let best = { a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, d: Infinity };
  const cs = rectCorners(r);
  const edgeMids = cs.map((c, i) => ({ x: (c.x + cs[(i + 1) % 4].x) / 2, y: (c.y + cs[(i + 1) % 4].y) / 2 }));
  for (const p of [...cs, ...edgeMids]) {
    const q = closestOn(p, a, b);
    const d = distToSegment(p, a, b);
    if (d < best.d) best = { a: p, b: q, d };
  }
  return best;
}

/** Whether two segments cross. */
function segmentsCross(p1: Pt, p2: Pt, p3: Pt, p4: Pt): boolean {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (!d) return false;
  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
  const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/**
 * How far the existing buildings sit from the lot lines: the house to the front, rear and each side, any
 * other building to its nearest line. Where two corners of the house are equally close, the line is drawn
 * from the one that doesn't run through the new work.
 */
function existingDims(lot: Lot, avoid: Pt[] | null): NonNullable<PlanModel["existingDims"]> {
  const out: NonNullable<PlanModel["existingDims"]> = [];
  const add = (ring: Pt[], group: Lot["sides"]) => {
    const all = ring.flatMap((p) => group.map((s) => ({ a: p, b: closestOn(p, s.a, s.b), d: distToSegment(p, s.a, s.b) }))).sort((x, y) => x.d - y.d);
    if (!all.length || all[0].d < 1) return;
    const clear = (c: { a: Pt; b: Pt }) => !avoid || !avoid.some((q, i) => segmentsCross(c.a, c.b, q, avoid[(i + 1) % avoid.length]));
    const best = all.filter((c) => c.d < all[0].d + 0.5).find(clear) ?? all[0];
    out.push({ a: best.a, b: best.b, label: ft(all[0].d) });
  };
  if (lot.house) {
    add(lot.house.ring, lot.sides.filter((s) => s.kind === "front"));
    add(lot.house.ring, lot.sides.filter((s) => s.kind === "rear"));
    for (const hand of ["left", "right"] as const) add(lot.house.ring, lot.sides.filter((s) => s.hand === hand));
  }
  for (const b of lot.others) add(b.ring, lot.sides);
  return out;
}

/**
 * Diagonal hatching inside a shape, the drafting mark for an existing building. `gap` is the space between
 * lines, in the same units as the points. Works for L- and U-shaped outlines.
 */
export function hatchLines(ring: Pt[], gap: number): { a: Pt; b: Pt }[] {
  const c = Math.SQRT1_2;
  const turn = (p: Pt) => ({ x: (p.x + p.y) * c, y: (p.y - p.x) * c });
  const back = (p: Pt) => ({ x: (p.x - p.y) * c, y: (p.x + p.y) * c });
  const r = ring.map(turn);
  const lo = Math.min(...r.map((p) => p.y));
  const hi = Math.max(...r.map((p) => p.y));
  const out: { a: Pt; b: Pt }[] = [];
  for (let y = lo + gap / 2; y < hi; y += gap) {
    const xs: number[] = [];
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      if (p.y > y !== q.y > y) xs.push(p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x));
    });
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) out.push({ a: back({ x: xs[i], y }), b: back({ x: xs[i + 1], y }) });
  }
  return out;
}

/** The part of a segment inside a rectangle, or null. Streets run on past the sheet. */
export function clipSegment(a: Pt, b: Pt, r: { x0: number; y0: number; x1: number; y1: number }): { a: Pt; b: Pt } | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]]) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return { a: { x: a.x + dx * t0, y: a.y + dy * t0 }, b: { x: a.x + dx * t1, y: a.y + dy * t1 } };
}

export function planModel(lot: Lot, opts: { shed?: { rect: FrameRect; width: number; depth: number; height: number }; fence?: { segments: FenceSegment[]; height: number; styleLabel: string; length: number; streetSegments: number[] } }): PlanModel {
  const sides = lot.sides.map((s) => ({ a: s.a, b: s.b, label: ft(s.length), street: s.street, kind: s.kind }));
  const dims: PlanModel["dims"] = [];
  let shed: PlanModel["shed"] = null;
  if (opts.shed) {
    const r = opts.shed.rect;
    shed = { corners: rectCorners(r), label: `New shed ${opts.shed.width}' x ${opts.shed.depth}', ${opts.shed.height}' tall` };
    // distance to the rear line and to the nearest side or street line
    const rear = lot.sides.filter((s) => s.kind === "rear").map((s) => dimTo(r, s.a, s.b)).sort((x, y) => x.d - y.d)[0];
    const side = lot.sides.filter((s) => s.kind === "side" || s.kind === "street").map((s) => dimTo(r, s.a, s.b)).sort((x, y) => x.d - y.d)[0];
    for (const d of [rear, side]) if (d && Number.isFinite(d.d)) dims.push({ a: d.a, b: d.b, label: ftExact(d.d) });
    if (lot.house) {
      const h = lot.house.ring;
      const toHouse = h.map((p, i) => dimTo(r, p, h[(i + 1) % h.length])).sort((x, y) => x.d - y.d)[0];
      if (toHouse && toHouse.d < 60) dims.push({ a: toHouse.a, b: toHouse.b, label: ftExact(toHouse.d) });
    }
  }
  const fence = opts.fence ? { segments: opts.fence.segments, label: `New ${opts.fence.height}' ${opts.fence.styleLabel} fence, about ${opts.fence.length}' long`, streetSegments: opts.fence.streetSegments } : null;
  const xs = lot.ring.map((p) => p.x);
  const ys = lot.ring.map((p) => p.y);
  // world north (0, 1) expressed in the lot frame
  const north = { x: lot.frame.u.y, y: lot.frame.v.y };
  return {
    lot: lot.ring,
    sides,
    house: lot.house?.ring ?? null,
    others: lot.others.map((b) => b.ring),
    shed,
    fence,
    dims,
    existingDims: existingDims(lot, shed?.corners ?? null),
    streets: lot.streets,
    north,
    extent: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
  };
}
