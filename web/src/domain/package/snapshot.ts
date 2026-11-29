/**
 * The permit package as frozen at approval time (spec 0001 C7, C8; invariant I3).
 * Pure: the same inputs always give the same snapshot, and `canonicalJson` gives the same bytes,
 * so its SHA-256 identifies exactly what the license holder approved.
 */
import type { Outcome } from "@/domain/rules/types";

export const SNAPSHOT_SCHEMA = 1;

export interface PackageSnapshot {
  schema: number;
  job: { address: string; city: string; zip: string; folio: string | null; jurisdiction: string; contractValueCents: number | null };
  contractor: {
    company: string;
    license: { number: string; type: string; expiresOn: string } | null;
    insurance: { kind: string; expiresOn: string }[];
  };
  check: { ruleSetVersion: string; checkRunId: string; checkedAt: string; factsHash: string };
  approvals: {
    number: string;
    source: "miami_dade_noa" | "fl_pa";
    revision: string;
    manufacturer: string | null;
    product: string | null;
    expiresOn: string | null;
    hvhz: boolean;
    codeEditionYear: number | null;
  }[];
  openings: {
    mark: string;
    type: string;
    width: string;
    height: string;
    units: number;
    requiredPos: number;
    requiredNeg: number;
    approval: string | null;
    row: string | null;
    ratedPos: number | null;
    ratedNeg: number | null;
    maxWidth: number | null;
    maxHeight: number | null;
    result: Outcome | null;
  }[];
  engineerLetters: { mark: string; rule: string; document: string | null; acknowledgedAt: string | null }[];
  reviewNotes: string[];
  documents: { kind: string; name: string; pages: number | null; sha256: string }[];
  checklist: { item: string; done: boolean }[];
}

export interface SnapshotInput {
  job: { address_line: string; city: string; zip: string; folio: string | null; contract_value_cents: number | null; contract_signed_confirmed: boolean; jurisdictionName: string };
  companyName: string;
  license: { number: string; license_type: string; expires_on: string } | null;
  insurance: { kind: string; expires_on: string }[];
  ruleSetVersion: string;
  checkRun: { id: string; ran_at: string; facts_hash: string };
  approvals: { id: string; source: "miami_dade_noa" | "fl_pa"; number: string; revision: string; manufacturer: string | null; product_name: string | null; expires_on: string | null; hvhz_approved: boolean; code_edition_year: number | null }[];
  configs: { id: string; product_approval_id: string; label: string; max_width_in: number; max_height_in: number; rated_pos_psf: number; rated_neg_psf: number }[];
  openings: { id: string; mark: string; opening_type: string; width_in: number; height_in: number; width_text: string | null; height_text: string | null; unit_count: number; required_pos_psf: number; required_neg_psf: number; approval_config_id: string | null }[];
  openingResults: Record<string, Outcome | null>;
  engineerItems: { opening_id: string; rule_id: string; document_id: string | null; acknowledged_at: string | null }[];
  documents: { id: string; kind: string; file_name: string | null; page_count: number | null; sha256: string }[];
  reviewNotes: string[];
}

const n = (v: number) => Number(v);
const approvalName = (a: { source: string; number: string; revision: string }) => `${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}`;

/**
 * What a building department typically wants for a residential window/door replacement permit.
 * Generic until each jurisdiction's own list is captured in its profile (open decision D1);
 * the package says so, and the contractor confirms each item against their department.
 */
function checklist(i: SnapshotInput): { item: string; done: boolean }[] {
  const has = (kind: string) => i.documents.some((d) => d.kind === kind);
  return [
    { item: "Building permit application, signed by the license holder", done: false },
    { item: "Product approval (NOA or FL approval) for every product, rows used marked", done: has("noa") || has("fl_approval") },
    { item: "Opening schedule (this package)", done: true },
    { item: "Wind load calculation with required pressures for each opening", done: has("wind_calc") },
    { item: "Signed contract", done: i.job.contract_signed_confirmed },
    { item: "Contractor license and certificate of liability insurance", done: !!i.license && i.insurance.some((x) => x.kind === "general_liability") },
    ...(i.engineerItems.length ? [{ item: "Engineer's letter for each flagged opening", done: i.engineerItems.every((e) => e.document_id) }] : []),
  ];
}

export function buildSnapshot(i: SnapshotInput): PackageSnapshot {
  const approvalById = new Map(i.approvals.map((a) => [a.id, a]));
  const configById = new Map(i.configs.map((c) => [c.id, c]));
  const markById = new Map(i.openings.map((o) => [o.id, o.mark]));
  const docById = new Map(i.documents.map((d) => [d.id, d]));
  return {
    schema: SNAPSHOT_SCHEMA,
    job: { address: i.job.address_line, city: i.job.city, zip: i.job.zip, folio: i.job.folio, jurisdiction: i.job.jurisdictionName, contractValueCents: i.job.contract_value_cents },
    contractor: {
      company: i.companyName,
      license: i.license ? { number: i.license.number, type: i.license.license_type, expiresOn: i.license.expires_on } : null,
      insurance: [...i.insurance].sort((a, b) => a.kind.localeCompare(b.kind)).map((x) => ({ kind: x.kind, expiresOn: x.expires_on })),
    },
    check: { ruleSetVersion: i.ruleSetVersion, checkRunId: i.checkRun.id, checkedAt: i.checkRun.ran_at, factsHash: i.checkRun.facts_hash },
    approvals: [...i.approvals]
      .sort((a, b) => approvalName(a).localeCompare(approvalName(b)))
      .map((a) => ({ number: a.number, source: a.source, revision: a.revision, manufacturer: a.manufacturer, product: a.product_name, expiresOn: a.expires_on, hvhz: a.hvhz_approved, codeEditionYear: a.code_edition_year })),
    openings: [...i.openings]
      .sort((a, b) => a.mark.localeCompare(b.mark, undefined, { numeric: true }))
      .map((o) => {
        const c = o.approval_config_id ? configById.get(o.approval_config_id) : undefined;
        const a = c ? approvalById.get(c.product_approval_id) : undefined;
        return {
          mark: o.mark,
          type: o.opening_type,
          width: o.width_text ?? String(n(o.width_in)),
          height: o.height_text ?? String(n(o.height_in)),
          units: o.unit_count,
          requiredPos: n(o.required_pos_psf),
          requiredNeg: n(o.required_neg_psf),
          approval: a ? approvalName(a) : null,
          row: c?.label ?? null,
          ratedPos: c ? n(c.rated_pos_psf) : null,
          ratedNeg: c ? n(c.rated_neg_psf) : null,
          maxWidth: c ? n(c.max_width_in) : null,
          maxHeight: c ? n(c.max_height_in) : null,
          result: i.openingResults[o.id] ?? null,
        };
      }),
    engineerLetters: i.engineerItems
      .map((e) => ({ mark: markById.get(e.opening_id) ?? "?", rule: e.rule_id, document: e.document_id ? (docById.get(e.document_id)?.file_name ?? "Engineer's letter") : null, acknowledgedAt: e.acknowledged_at }))
      .sort((a, b) => a.mark.localeCompare(b.mark, undefined, { numeric: true })),
    reviewNotes: [...i.reviewNotes].sort(),
    documents: [...i.documents]
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.sha256.localeCompare(b.sha256))
      .map((d) => ({ kind: d.kind, name: d.file_name ?? "Document", pages: d.page_count, sha256: d.sha256 })),
    checklist: checklist(i),
  };
}

/** Stable JSON: object keys sorted at every level, so the hash never depends on key order. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as Record<string, unknown>)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}
