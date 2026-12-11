/**
 * One town's rules for sheds and fences, so the chat, the placement search and the package work the same
 * way everywhere. Each town lives in its own file (raleigh.ts, garner.ts) and is registered in
 * jurisdictions.ts. Code decides every pass/fail; each finding cites the ordinance section it comes from.
 */
import type { FrameRect } from "./geometry";
import type { Lot } from "./lot";

export interface Finding {
  ok: boolean;
  /** warn = allowed, but the contractor should know or confirm something */
  level: "pass" | "fail" | "warn";
  message: string;
  cite: string;
}

export interface ShedSpec {
  width: number; // ft, along the street
  depth: number; // ft
  height: number; // ft
}

export type FenceStyle = "privacy" | "picket" | "chain_link" | "other";
export interface FenceSpec {
  height: number;
  style: FenceStyle;
}
export interface FenceSegment {
  a: { x: number; y: number };
  b: { x: number; y: number };
}

/** What the rules need to know about the lot besides its shape. */
export interface SiteContext {
  /** Zoning district code from the town's zoning map, e.g. "R4-C". */
  zoning: string | null;
  /** The house's heated square footage from county records. */
  heatedArea: number | null;
  /** Inside the town's limits (false in its ETJ); null or missing when unknown. */
  inTownLimits?: boolean | null;
  /** Classified streets by the lot, keyed by upper-case street name (Cary's thoroughfare map). */
  streetClasses?: Record<string, StreetClass> | null;
}

export type StreetClass = "thoroughfare" | "collector_avenue" | "collector_street";

export interface Rules {
  /** Wake County planning jurisdiction code, e.g. "RA". */
  code: string;
  /** "Raleigh", "Garner". */
  name: string;
  /** How the ordinance is named in a sentence: "the City of Raleigh UDO". */
  ordinance: string;
  /** The ordinance and when PermitDo read it. */
  source: string;
  /** Null when PermitDo covers houses in this district; otherwise why not (said to the contractor). */
  unsupportedZoning(zoning: string | null): string | null;
  checkShed(lot: Lot, rect: FrameRect, s: ShedSpec, ctx: SiteContext): Finding[];
  /** Which permit the town issues for this shed. */
  shedPermit(s: ShedSpec): { kind: "zoning" | "building" | "none"; message: string };
  /** Findings, and which segments are in a street-facing yard (drawn in orange). */
  checkFence(lot: Lot, segs: FenceSegment[], f: FenceSpec, ctx: SiteContext): { findings: Finding[]; streetSegments: number[] };
  /** One line on whether a fence needs a permit here. */
  fencePermit: string;
  /** True when the town issues no permit for a residential fence (the package is a rules check only). */
  noFencePermit?: boolean;
  /** For a town with noFencePermit, the exceptions: whether this fence (or, with null segments, any fence on this lot) needs one. */
  fencePermitNeeded?(lot: Lot, segs: FenceSegment[] | null, ctx: SiteContext, height?: number): boolean;
  /** How to file, step by step. */
  filing: Record<"shed" | "fence", string[]>;
  /** What the contractor adds by hand before filing. */
  byHand: Record<"shed" | "fence", string[]>;
  /** Where the lot and building data came from, for the site plan's note. */
  dataNote: string;
  /** The town's own application form PermitDo fills, if it has one. */
  form: "raleigh-residential" | null;
  /** Plain-sentence rule facts for answering side questions (see facts.ts). */
  facts(type: "shed" | "fence" | undefined, lot: Lot | null, s: ShedSpec | null, ctx: SiteContext): string[];
}

/**
 * True when the town issues no permit for this job, so the package is a rules check and site plan to keep with
 * the job. With nothing known yet about the job (no size, no lot), it's false: assume there's something to file.
 */
export function nothingToFile(rules: Rules, j: { type: "shed" | "fence"; spec?: ShedSpec | null; lot?: Lot | null; segs?: FenceSegment[] | null; height?: number; ctx: SiteContext }): boolean {
  if (j.type === "shed") return !!j.spec && rules.shedPermit(j.spec).kind === "none";
  if (!rules.noFencePermit) return false;
  if (!rules.fencePermitNeeded) return true;
  return !!j.lot && !rules.fencePermitNeeded(j.lot, j.segs ?? null, j.ctx, j.height);
}

export const fmtFt =(n: number) => (Math.round(n * 10) / 10).toString();
