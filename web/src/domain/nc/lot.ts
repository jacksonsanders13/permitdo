/**
 * Reading a lot from GIS data: which lot line faces the street (the front), which face other streets
 * (corner lots), which is the rear, and where the house sits. Pure: the GIS calls live in lib/nc/gis.ts.
 */
import { area, centroid, dot, frameFor, len, mul, norm, openRing, pointInRing, sides, sub, toFrame, distToSegment, type Frame, type Pt, type Ring } from "./geometry";

export type SideKind = "front" | "street" | "side" | "rear";

export interface LotSide {
  kind: SideKind;
  /** Endpoints in the lot frame (feet). */
  a: Pt;
  b: Pt;
  length: number;
  street: string | null;
  /** "left" or "right" as seen from the street, for side lot lines. */
  hand: "left" | "right" | null;
}

export interface Building {
  ring: Ring; // lot frame
  u0: number;
  u1: number;
  v0: number; // front wall (closest to the street)
  v1: number; // back wall
  area: number;
}

export interface Lot {
  frame: Frame;
  ring: Ring; // lot frame
  sides: LotSide[];
  areaSqft: number;
  corner: boolean;
  house: Building | null;
  others: Building[];
  /** Centerlines of the streets this lot faces, in the lot frame, for the drawing. */
  streets: { name: string; path: Pt[] }[];
  /** Extent in the lot frame. */
  minU: number;
  maxU: number;
  maxV: number;
}

export interface LotInput {
  ring: Ring; // world feet (NC State Plane)
  streets: { name: string; path: Pt[] }[];
  buildings: Ring[];
  /** The lot's own street name from its address, like "FAYETTEVILLE". */
  siteStreet: string;
}

const STREET_MAX_FT = 80; // a lot line this close to a street centerline, and parallel to it, faces that street
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim();

function nearestStreet(a: Pt, b: Pt, streets: LotInput["streets"]) {
  const mid = mul({ x: a.x + b.x, y: a.y + b.y }, 0.5);
  const dir = norm(sub(b, a));
  let best: { name: string; dist: number } | null = null;
  for (const s of streets) {
    for (let i = 0; i < s.path.length - 1; i++) {
      const p = s.path[i];
      const q = s.path[i + 1];
      const d = distToSegment(mid, p, q);
      const parallel = Math.abs(dot(dir, norm(sub(q, p))));
      if (d < STREET_MAX_FT && parallel > 0.8 && (!best || d < best.dist)) best = { name: s.name, dist: d };
    }
  }
  return best;
}

/**
 * Drops building outlines on the lot that are far bigger than the county's heated area says the house is.
 * FEMA's map (used outside Raleigh) has some outlines from older imagery that merge buildings or predate the
 * house; placing a shed against a wrong house is worse than saying the house isn't on the map. A one-story
 * house's footprint is about its heated area plus a garage and porches, so more than that plus 900 sq ft is
 * not this house.
 */
export function dropImplausibleBuildings(buildings: Ring[], lot: Ring, heatedArea: number | null): Ring[] {
  if (!heatedArea) return buildings;
  return buildings.filter((b) => !(pointInRing(centroid(b), openRing(lot)) && Math.abs(area(b)) > heatedArea + 900));
}

/** Throws "NO_FRONT" if no lot line faces a street (the caller asks the contractor instead). */
export function analyzeLot(input: LotInput): Lot {
  const ring = openRing(input.ring);
  const raw = sides(ring);
  const tagged = raw.map((s) => ({ ...s, street: nearestStreet(s.a, s.b, input.streets) }));
  const onStreet = tagged.filter((s) => s.street);
  if (!onStreet.length) throw new Error("NO_FRONT");
  const site = clean(input.siteStreet);
  const front =
    onStreet.filter((s) => site && clean(s.street!.name).includes(site)).sort((x, y) => y.length - x.length)[0] ??
    [...onStreet].sort((x, y) => x.street!.dist - y.street!.dist)[0];

  const frame = frameFor(front, ring);
  const fr = ring.map((p) => toFrame(frame, p));
  const minU = Math.min(...fr.map((p) => p.x));
  const maxU = Math.max(...fr.map((p) => p.x));
  const maxV = Math.max(...fr.map((p) => p.y));
  const midU = (minU + maxU) / 2;

  const lotSides: LotSide[] = tagged.map((s) => {
    const a = toFrame(frame, s.a);
    const b = toFrame(frame, s.b);
    const d = norm(sub(b, a));
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let kind: SideKind;
    // Another line on the front's own street is more of the frontage (a cul-de-sac's curve or a bend in the
    // road), not a second street: only a different street makes a corner lot.
    if (s === front || (s.street && clean(s.street.name) === clean(front.street!.name))) kind = "front";
    else if (s.street) kind = "street";
    else if (Math.abs(d.x) > 0.7 && mid.y > maxV / 2) kind = "rear";
    else kind = "side";
    return { kind, a, b, length: s.length, street: s.street?.name ?? null, hand: kind === "side" || kind === "street" ? (mid.x < midU ? "left" : "right") : null };
  });

  const buildings: Building[] = input.buildings
    .filter((b) => pointInRing(centroid(b), ring))
    .map((b) => {
      const r = openRing(b).map((p) => toFrame(frame, p));
      return { ring: r, u0: Math.min(...r.map((p) => p.x)), u1: Math.max(...r.map((p) => p.x)), v0: Math.min(...r.map((p) => p.y)), v1: Math.max(...r.map((p) => p.y)), area: Math.abs(area(b)) };
    })
    .sort((x, y) => y.area - x.area);

  const facing = new Set(lotSides.filter((s) => s.street).map((s) => clean(s.street!)));
  const streets = input.streets.filter((s) => facing.has(clean(s.name))).map((s) => ({ name: s.name, path: s.path.map((p) => toFrame(frame, p)) }));

  return {
    frame,
    ring: fr,
    sides: lotSides,
    areaSqft: Math.abs(area(ring)),
    corner: lotSides.some((s) => s.kind === "street"),
    house: buildings[0] ?? null,
    others: buildings.slice(1),
    streets,
    minU,
    maxU,
    maxV,
  };
}

/** Distance from a frame point to the nearest lot side of a kind (Infinity if the lot has none). */
export function distToKind(lot: Lot, p: Pt, kind: SideKind) {
  const ds = lot.sides.filter((s) => s.kind === kind).map((s) => distToSegment(p, s.a, s.b));
  return ds.length ? Math.min(...ds) : Infinity;
}

export const sideLength = (a: Pt, b: Pt) => len(sub(b, a));
