import "server-only";
import type { Pt, Ring } from "@/domain/nc/geometry";
import { streetKey } from "@/domain/nc/cary";
import type { StreetClass } from "@/domain/nc/jurisdiction";
import { rulesFor, WAKE_JURISDICTIONS } from "@/domain/nc/jurisdictions";

/**
 * Public GIS for Wake County, NC. No keys; all coordinates in NC State Plane feet (EPSG 2264).
 * - Parcels (lot lines, owner, lot size, which town governs): Wake County
 * - Street centerlines: Wake County
 * - Zoning: City of Raleigh's map in Raleigh; Wake County's per-town zoning layers everywhere else
 * - Building outlines: City of Raleigh in Raleigh; FEMA's USA Structures elsewhere (it misses some
 *   new houses; the rules then say the house wasn't found instead of guessing)
 * - Overlays: Raleigh only
 * Generic User-Agent, short timeouts; nothing personal is sent.
 */
const WAKE = "https://maps.wake.gov/arcgis/rest/services";
const RAL = "https://maps.raleighnc.gov/arcgis/rest/services";
const FEMA_STRUCTURES = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0";
/** Wake County Planning/Zoning map layer per town (one layer per jurisdiction). */
const WAKE_ZONING_LAYER: Record<string, number> = { AP: 14, AN: 15, CA: 16, WC: 17, FV: 18, GA: 19, HS: 20, KN: 21, MO: 22, RA: 23, RO: 24, WF: 25, WE: 26, ZB: 27 };
const UA = "Mozilla/5.0 (compatible; permit-checker/1.0)";

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`GIS ${res.status}`);
  const j = (await res.json()) as T & { error?: { message?: string } };
  if (j.error) throw new Error(`GIS: ${j.error.message ?? "error"}`);
  return j;
}

const q = (base: string, params: Record<string, string | number | boolean>) =>
  `${base}/query?${new URLSearchParams(Object.fromEntries(Object.entries({ f: "json", outSR: 2264, ...params }).map(([k, v]) => [k, String(v)]))).toString()}`;

// ---------------------------------------------------------------- addresses

const SUFFIX: Record<string, string> = {
  street: "ST", st: "ST", road: "RD", rd: "RD", drive: "DR", dr: "DR", avenue: "AVE", ave: "AVE", av: "AVE", lane: "LN", ln: "LN", court: "CT", ct: "CT",
  circle: "CIR", cir: "CIR", way: "WAY", place: "PL", pl: "PL", boulevard: "BLVD", blvd: "BLVD", trail: "TRL", trl: "TRL", parkway: "PKWY", pkwy: "PKWY",
  terrace: "TER", ter: "TER", loop: "LOOP", run: "RUN", ridge: "RDG", rdg: "RDG", path: "PATH", cove: "CV", cv: "CV", point: "PT", pt: "PT", crossing: "XING", xing: "XING",
};
const DIRS: Record<string, string> = { north: "N", n: "N", south: "S", s: "S", east: "E", e: "E", west: "W", w: "W" };

export interface ParsedAddress {
  number: string;
  street: string; // "FAYETTEVILLE ST"
  name: string; // "FAYETTEVILLE"
}

/** Finds "123 Oak Street" in a sentence. Null when there's no house number and street. */
export function parseAddress(text: string): ParsedAddress | null {
  // Street-name words are never a bare number or "at"/"on"/"for", so "10 by 12 shed at 4605 Westminster Dr" finds 4605.
  const m = /\b(\d{1,6})\s+((?:(?!\d+\s)(?!(?:at|on|for|in|by|of)\s)[a-z0-9'.-]+\s+){0,4}?)(street|st|road|rd|drive|dr|avenue|ave|av|lane|ln|court|ct|circle|cir|way|place|pl|boulevard|blvd|trail|trl|parkway|pkwy|terrace|ter|loop|run|ridge|rdg|path|cove|cv|point|pt|crossing|xing)\b\.?/i.exec(text);
  if (!m) return null;
  const words = m[2].trim().split(/\s+/).filter(Boolean).map((w) => DIRS[w.toLowerCase()] ?? w.toUpperCase().replace(/[.']/g, ""));
  if (!words.length) return null;
  const name = words.join(" ");
  return { number: m[1], street: `${name} ${SUFFIX[m[3].toLowerCase()]}`, name: words.filter((w) => !Object.values(DIRS).includes(w)).join(" ") || name };
}

// ---------------------------------------------------------------- parcels

export interface ParcelMatch {
  pin: string;
  address: string;
  city: string;
  jurisdiction: string; // PLANNING_JURISDICTION code, e.g. "RA" for Raleigh
  /** Inside a town's limits (the county's CITY code is blank in a town's ETJ and unincorporated areas). */
  inTown: boolean;
  owner: string;
  acres: number;
  heatedArea: number | null;
  siteStreet: string;
  zip: string | null;
  ring: Ring;
}

/** "RALEIGH NC 27614-8002" -> "RALEIGH", only when the mailing address is the site itself. */
export function postalCity(addr1: unknown, addr2: unknown, site: unknown): string {
  const norm = (v: unknown) => String(v ?? "").toUpperCase().replace(/\s+/g, " ").trim();
  if (!norm(addr1) || norm(addr1) !== norm(site)) return "";
  const m = /^(.+?)\s+NC\s+\d{5}/.exec(norm(addr2));
  return m ? m[1] : "";
}

type Feature<A> ={ attributes: A; geometry?: { rings?: number[][][]; paths?: number[][][] } };
const toRing = (r: number[][]): Ring => r.map(([x, y]) => ({ x, y }));

/** Parcels at this address (more than one when the same address exists in two towns). */
export async function findParcels(a: ParsedAddress): Promise<ParcelMatch[]> {
  const where = `SITE_ADDRESS LIKE '${`${a.number} ${a.street}`.replace(/'/g, "''")}%'`;
  const j = await get<{ features: Feature<Record<string, string | number | null>>[] }>(
    q(`${WAKE}/Property/Parcels/MapServer/0`, { where, outFields: "PIN_NUM,SITE_ADDRESS,CITY,CITY_DECODE,ADDR1,ADDR2,PLANNING_JURISDICTION,OWNER,CALC_AREA,HEATEDAREA,STNAME,ZIPNUM", returnGeometry: true, resultRecordCount: 10 }),
  );
  return j.features
    .filter((f) => f.geometry?.rings?.length)
    .map((f) => ({
      pin: String(f.attributes.PIN_NUM ?? ""),
      address: String(f.attributes.SITE_ADDRESS ?? ""),
      // Outside town limits the county leaves the city blank. When the owner lives there, their mailing
      // address is the house, and its city is the postal city; otherwise the planning jurisdiction's name.
      city:
        String(f.attributes.CITY_DECODE ?? "").trim() ||
        postalCity(f.attributes.ADDR1, f.attributes.ADDR2, f.attributes.SITE_ADDRESS) ||
        (WAKE_JURISDICTIONS[String(f.attributes.PLANNING_JURISDICTION ?? "")] ?? "").toUpperCase(),
      jurisdiction: String(f.attributes.PLANNING_JURISDICTION ?? ""),
      inTown: !!String(f.attributes.CITY ?? "").trim(),
      owner: String(f.attributes.OWNER ?? ""),
      acres: Number(f.attributes.CALC_AREA ?? 0),
      heatedArea: f.attributes.HEATEDAREA ? Number(f.attributes.HEATEDAREA) : null,
      siteStreet: String(f.attributes.STNAME ?? a.name),
      zip: f.attributes.ZIPNUM ? String(f.attributes.ZIPNUM) : null,
      // the largest ring is the lot (multi-part parcels are rare)
      ring: toRing([...f.geometry!.rings!].sort((x, y) => y.length - x.length)[0]),
    }));
}

// ---------------------------------------------------------------- what's around the lot

const bbox = (r: Ring, pad: number) => {
  const xs = r.map((p) => p.x);
  const ys = r.map((p) => p.y);
  return `${Math.min(...xs) - pad},${Math.min(...ys) - pad},${Math.max(...xs) + pad},${Math.max(...ys) + pad}`;
};
const envelope = (r: Ring, pad: number) => ({ geometry: bbox(r, pad), geometryType: "esriGeometryEnvelope", inSR: 2264, spatialRel: "esriSpatialRelIntersects" });
const point = (p: Pt) => ({ geometry: `${p.x},${p.y}`, geometryType: "esriGeometryPoint", inSR: 2264, spatialRel: "esriSpatialRelIntersects" });

export async function streetsNear(r: Ring): Promise<{ name: string; path: Pt[] }[]> {
  const j = await get<{ features: Feature<{ LABELNAME?: string; CARTONAME?: string }>[] }>(
    q(`${WAKE}/Transportation/StreetsAddrRng/MapServer/0`, { ...envelope(r, 120), outFields: "LABELNAME,CARTONAME", returnGeometry: true }),
  );
  // Some segments have a blank label name but the map name filled in.
  return j.features.flatMap((f) => (f.geometry?.paths ?? []).map((p) => ({ name: String(f.attributes.LABELNAME?.trim() || f.attributes.CARTONAME?.trim() || ""), path: p.map(([x, y]) => ({ x, y })) })));
}

/** Building outlines on and around the lot: Raleigh's map in Raleigh, FEMA's elsewhere. */
export async function buildingsNear(r: Ring, jurisdiction = "RA"): Promise<Ring[]> {
  const url = jurisdiction === "RA" ? `${RAL}/Energov/Energov/MapServer/5` : FEMA_STRUCTURES;
  const j = await get<{ features: Feature<unknown>[] }>(q(url, { ...envelope(r, 10), outFields: "OBJECTID", returnGeometry: true }));
  return j.features.filter((f) => f.geometry?.rings?.length).map((f) => toRing(f.geometry!.rings![0]));
}

/** Zoning district at a point: Raleigh's own map in Raleigh, Wake County's layer for the town elsewhere. */
export async function zoningAt(p: Pt, jurisdiction = "RA"): Promise<{ code: string; name: string } | null> {
  if (jurisdiction === "RA") {
    const j = await get<{ features: Feature<{ ZONING?: string; ZONE_TYPE?: string; ZONE_TYPE_DECODE?: string }>[] }>(
      q(`${RAL}/Planning/Zoning/MapServer/0`, { ...point(p), outFields: "ZONING,ZONE_TYPE,ZONE_TYPE_DECODE", returnGeometry: false }),
    );
    const a = j.features[0]?.attributes;
    return a ? { code: String(a.ZONING ?? a.ZONE_TYPE ?? ""), name: String(a.ZONE_TYPE_DECODE ?? a.ZONING ?? "") } : null;
  }
  const layer = WAKE_ZONING_LAYER[jurisdiction];
  if (layer === undefined) return null;
  const j = await get<{ features: Feature<{ CLASS?: string }>[] }>(q(`${WAKE}/Planning/Zoning/MapServer/${layer}`, { ...point(p), outFields: "CLASS", returnGeometry: false }));
  const code = String(j.features[0]?.attributes.CLASS ?? "").trim();
  return code ? { code, name: code } : null;
}

/** Raleigh overlay districts that change what's allowed or add a review. */
const OVERLAYS: { layer: number; name: string; note: string }[] = [
  { layer: 7, name: "General Historic Overlay District", note: "Exterior changes need a Certificate of Appropriateness from the Raleigh Historic Development Commission before the permit" },
  { layer: 8, name: "Streetside Historic Overlay District", note: "Work visible from the street needs a Certificate of Appropriateness from the Raleigh Historic Development Commission before the permit" },
  { layer: 9, name: "Neighborhood Conservation Overlay District", note: "This neighborhood has its own setback and height rules that can be stricter" },
  { layer: 2, name: "Urban Watershed Protection Overlay District", note: "Impervious-surface limits apply; a shed adds impervious area" },
  { layer: 3, name: "Falls Watershed Protection Overlay District", note: "Impervious-surface limits apply; a shed adds impervious area" },
  { layer: 4, name: "Swift Creek Watershed Protection Overlay District", note: "Impervious-surface limits apply; a shed adds impervious area" },
];

export async function overlaysAt(p: Pt, jurisdiction = "RA"): Promise<{ name: string; note: string }[]> {
  if (jurisdiction !== "RA") return [];
  const hits = await Promise.all(
    OVERLAYS.map(async (o) => {
      try {
        const j = await get<{ features: unknown[] }>(q(`${RAL}/Planning/Overlays/MapServer/${o.layer}`, { ...point(p), outFields: "OBJECTID", returnGeometry: false }));
        return j.features.length ? { name: o.name, note: o.note } : null;
      } catch {
        return null;
      }
    }),
  );
  return hits.filter((h): h is { name: string; note: string } => !!h);
}

/** Cary's thoroughfare and collector map (existing streets), served by the Town of Cary. */
const CARY_THOROUGHFARES = "https://maps-apis.carync.gov/server/rest/services/Transportation/Transportation/MapServer/2";

/** Thoroughfares and collectors near the lot, by upper-case street name. Empty when none (local streets only). */
export async function caryStreetClasses(r: Ring): Promise<Record<string, StreetClass>> {
  const j = await get<{ features: Feature<{ Street?: string; Tfare?: string }>[] }>(q(CARY_THOROUGHFARES, { ...envelope(r, 150), outFields: "Street,Tfare", returnGeometry: false }));
  const out: Record<string, StreetClass> = {};
  for (const f of j.features) {
    const name = streetKey(f.attributes.Street ?? "");
    const t = String(f.attributes.Tfare ?? "");
    const cls: StreetClass | null = /thoroughfare|freeway/i.test(t) ? "thoroughfare" : /collector avenue/i.test(t) ? "collector_avenue" : /collector/i.test(t) ? "collector_street" : null;
    if (name && cls && (!out[name] || rank[cls] > rank[out[name]])) out[name] = cls;
  }
  return out;
}
const rank: Record<StreetClass, number> = { thoroughfare: 3, collector_avenue: 2, collector_street: 1 };

/** True when PermitDo has rules for this Wake planning jurisdiction. */
export const supportedJurisdiction = (code: string) => !!rulesFor(code);
