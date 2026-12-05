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
  /** Direction of true north in drawing coordinates (x right, y up), as a unit vector. */
  north: Pt;
  extent: { minX: number; maxX: number; minY: number; maxY: number };
}

const ft = (n: number) => `${Math.round(n)}'`;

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
    for (const d of [rear, side]) if (d && Number.isFinite(d.d)) dims.push({ a: d.a, b: d.b, label: ft(d.d) });
    if (lot.house) {
      const h = lot.house.ring;
      const toHouse = h.map((p, i) => dimTo(r, p, h[(i + 1) % h.length])).sort((x, y) => x.d - y.d)[0];
      if (toHouse && toHouse.d < 60) dims.push({ a: toHouse.a, b: toHouse.b, label: ft(toHouse.d) });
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
    north,
    extent: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
  };
}
