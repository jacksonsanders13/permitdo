/**
 * Lot geometry in feet. Wake County's GIS gives lot lines and buildings in NC State Plane (feet), so
 * every distance here is real feet. Pure functions, no I/O.
 *
 * The "lot frame": u runs along the front lot line (left to right as you stand in the street looking
 * at the house), v runs from the front lot line into the lot. Front = small v, back = large v.
 */
export type Pt = { x: number; y: number };
export type Ring = Pt[];

export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
export const len = (a: Pt) => Math.hypot(a.x, a.y);
export const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};

/** Drops a closing duplicate point, if the ring has one. */
export function openRing(r: Ring): Ring {
  if (r.length > 1 && r[0].x === r[r.length - 1].x && r[0].y === r[r.length - 1].y) return r.slice(0, -1);
  return r;
}

export function area(r: Ring): number {
  const p = openRing(r);
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function centroid(r: Ring): Pt {
  const p = openRing(r);
  let cx = 0;
  let cy = 0;
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const p0 = p[i];
    const p1 = p[(i + 1) % p.length];
    const f = p0.x * p1.y - p1.x * p0.y;
    cx += (p0.x + p1.x) * f;
    cy += (p0.y + p1.y) * f;
    a += f;
  }
  if (Math.abs(a) < 1e-9) return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function pointInRing(pt: Pt, r: Ring): boolean {
  const p = openRing(r);
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i];
    const b = p[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return len(sub(p, add(a, mul(ab, t))));
}

export interface Side {
  a: Pt;
  b: Pt;
  length: number;
}

/**
 * The lot's sides: consecutive edges that run in nearly the same direction (within `tolDeg`) are
 * merged, so a lot line drawn as several short pieces counts as one side.
 */
export function sides(r: Ring, tolDeg = 12): Side[] {
  const p = openRing(r).filter((q, i, arr) => i === 0 || len(sub(q, arr[i - 1])) > 0.01);
  if (p.length < 3) return [];
  const edges = p.map((a, i) => ({ a, b: p[(i + 1) % p.length] })).filter((e) => len(sub(e.b, e.a)) > 0.5);
  const tol = Math.cos((tolDeg * Math.PI) / 180);
  const merged: { a: Pt; b: Pt }[] = [];
  for (const e of edges) {
    const last = merged[merged.length - 1];
    if (last && dot(norm(sub(last.b, last.a)), norm(sub(e.b, e.a))) > tol) last.b = e.b;
    else merged.push({ ...e });
  }
  // the last side may continue into the first
  if (merged.length > 2) {
    const first = merged[0];
    const last = merged[merged.length - 1];
    if (dot(norm(sub(last.b, last.a)), norm(sub(first.b, first.a))) > tol) {
      first.a = last.a;
      merged.pop();
    }
  }
  return merged.map((s) => ({ ...s, length: len(sub(s.b, s.a)) }));
}

export interface Frame {
  origin: Pt; // a point on the front lot line
  u: Pt; // along the front line, left to right seen from the street
  v: Pt; // into the lot
}

/** World point → lot frame (u, v) in feet. */
export const toFrame = (f: Frame, p: Pt): Pt => {
  const d = sub(p, f.origin);
  return { x: dot(d, f.u), y: dot(d, f.v) };
};
/** Lot frame (u, v) → world point. */
export const fromFrame = (f: Frame, q: Pt): Pt => add(f.origin, add(mul(f.u, q.x), mul(f.v, q.y)));

/** The frame for a lot whose front lot line is `front`. v points into the lot (toward its centroid). */
export function frameFor(front: Side, lot: Ring): Frame {
  const dir = norm(sub(front.b, front.a));
  let v = { x: -dir.y, y: dir.x };
  const c = centroid(lot);
  const mid = mul(add(front.a, front.b), 0.5);
  if (dot(sub(c, mid), v) < 0) v = mul(v, -1);
  // u is "left to right as seen from the street": standing in the street you face +v, so your right is v rotated clockwise
  const u = { x: v.y, y: -v.x };
  return { origin: mid, u, v };
}

/** Axis-aligned rectangle in the lot frame (u from u0 to u1, v from v0 to v1). */
export interface FrameRect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
export const rectCorners = (r: FrameRect): Pt[] => [
  { x: r.u0, y: r.v0 },
  { x: r.u1, y: r.v0 },
  { x: r.u1, y: r.v1 },
  { x: r.u0, y: r.v1 },
];

/** Shortest distance from a rectangle (in frame coords) to a segment (in frame coords). */
export function rectToSegment(r: FrameRect, a: Pt, b: Pt): number {
  const cs = rectCorners(r);
  let d = Math.min(...cs.map((c) => distToSegment(c, a, b)));
  // segment endpoints inside or near the rectangle's edges
  for (let i = 0; i < 4; i++) d = Math.min(d, distToSegment(a, cs[i], cs[(i + 1) % 4]), distToSegment(b, cs[i], cs[(i + 1) % 4]));
  return d;
}

/** Shortest distance between two rings (0 if they overlap or touch). */
export function ringDistance(a: Ring, b: Ring): number {
  const pa = openRing(a);
  const pb = openRing(b);
  if (pa.some((p) => pointInRing(p, pb)) || pb.some((p) => pointInRing(p, pa))) return 0;
  let d = Infinity;
  for (let i = 0; i < pa.length; i++) for (let j = 0; j < pb.length; j++) {
    d = Math.min(d, distToSegment(pa[i], pb[j], pb[(j + 1) % pb.length]), distToSegment(pb[j], pa[i], pa[(i + 1) % pa.length]));
  }
  return d;
}
