import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { planModel } from "@/domain/nc/drawing";
import { analyzeLot, type LotInput } from "@/domain/nc/lot";
import { placeShed, planFence, readFenceLayout, readPlacement } from "@/domain/nc/placement";
import { RALEIGH } from "@/domain/nc/raleigh";
vi.mock("server-only", () => ({}));

/**
 * The site plan is what a contractor pays for and files, so its labels must never sit on each other,
 * on the new shed, across a lot line, or off the drawing. Checked on real Raleigh lots, small to large
 * (Wake County GIS, saved in __fixtures__), with sheds of several sizes in several spots and fences in
 * several layouts.
 */
type Box = { x: number; y: number; w: number; h: number };
type Seg = { a: { x: number; y: number }; b: { x: number; y: number } };
const lots: { address: string; heatedArea: number | null; lot: LotInput }[] = JSON.parse(readFileSync(join(__dirname, "__fixtures__/raleigh-lots.json"), "utf8"));

const overlap = (b: Box, o: Box) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h;
const crosses = (bx: Box, s: Seg) => {
  const inside = (q: { x: number; y: number }) => q.x > bx.x && q.x < bx.x + bx.w && q.y > bx.y && q.y < bx.y + bx.h;
  if (inside(s.a) || inside(s.b)) return true;
  const cross = (p1: Seg["a"], p2: Seg["a"], p3: Seg["a"], p4: Seg["a"]) => {
    const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
    if (!d) return false;
    const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
    const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
    return t > 0 && t < 1 && u > 0 && u < 1;
  };
  const c = [{ x: bx.x, y: bx.y }, { x: bx.x + bx.w, y: bx.y }, { x: bx.x + bx.w, y: bx.y + bx.h }, { x: bx.x, y: bx.y + bx.h }];
  return c.some((q, i) => cross(s.a, s.b, q, c[(i + 1) % 4]));
};

async function problems(model: ReturnType<typeof planModel>) {
  const { sitePlanLayout, boxOnPolygon } = await import("./package");
  const { labels, lotLines, shed, box } = await sitePlanLayout(model);
  const out: string[] = [];
  labels.forEach((l, i) => {
    for (const o of labels.slice(i + 1)) if (overlap(l.box, o.box)) out.push(`"${l.text}" overlaps "${o.text}"`);
    if (shed && boxOnPolygon(l.box, shed)) out.push(`"${l.text}" covers the shed`);
    if (lotLines.some((s) => crosses(l.box, s))) out.push(`"${l.text}" crosses a lot line`);
    if (l.box.x < box.x - 2 || l.box.x + l.box.w > box.x + box.w + 2 || l.box.y < box.y - 2 || l.box.y + l.box.h > box.y + box.h + 2) out.push(`"${l.text}" runs off the drawing`);
  });
  return out;
}

const SHEDS = [
  { width: 8, depth: 10, height: 8 },
  { width: 10, depth: 12, height: 10 },
  { width: 12, depth: 16, height: 12 },
];
const SPOTS = ["back left corner", "back right corner", "behind the house", "left side of the yard"];
const FENCES = ["around the backyard", "just the back", "the back and the right side"];

describe("site plan labels never collide", () => {
  it("has real lots to check, small through large", () => {
    expect(lots.length).toBeGreaterThanOrEqual(30);
  });

  // ~400 placements across the lots; about 45 seconds
  it("sheds", { timeout: 300_000 }, async () => {
    const found: string[] = [];
    for (const f of lots) {
      const lot = analyzeLot(f.lot);
      for (const spec of SHEDS) {
        for (const spot of SPOTS) {
          const pl = placeShed(lot, spec, readPlacement(spot), RALEIGH, { zoning: null, heatedArea: f.heatedArea });
          if (!pl.rect) continue; // doesn't fit this lot; the chat says so and draws no shed
          for (const p of await problems(planModel(lot, { shed: { rect: pl.rect, ...spec } }))) found.push(`${f.address}, ${spec.width}x${spec.depth} ${spot}: ${p}`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  it("fences", { timeout: 60_000 }, async () => {
    const found: string[] = [];
    for (const f of lots) {
      const lot = analyzeLot(f.lot);
      for (const where of FENCES) {
        const fence = planFence(lot, readFenceLayout(where), { height: 6, style: "privacy" }, RALEIGH, { zoning: null, heatedArea: null });
        const model = planModel(lot, { fence: { segments: fence.segments, height: 6, styleLabel: "privacy", length: fence.length, streetSegments: fence.streetSegments } });
        for (const p of await problems(model)) found.push(`${f.address}, fence ${where}: ${p}`);
      }
    }
    expect(found).toEqual([]);
  });
});
