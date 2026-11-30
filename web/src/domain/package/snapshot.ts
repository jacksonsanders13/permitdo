/**
 * The permit package as frozen at approval time (spec 0001 C7, C8; invariant I3).
 * Pure: the same inputs always give the same snapshot, and `canonicalJson` gives the same bytes,
 * so its SHA-256 identifies exactly what the license holder approved.
 */
import type { Outcome } from "@/domain/rules/types";
import type { ApplicationData } from "@/domain/forms/application";

/** 2 added `application` and per-department checklist items with `verified`. Schema 1 packages still render. */
export const SNAPSHOT_SCHEMA = 2;

/** A building department's profile (jurisdiction_profiles.profile). Every part may be missing. */
export interface DepartmentProfile {
  portal?: { name?: string; url?: string | null; verified?: boolean };
  application?: { form?: string; workType?: string; verified?: boolean; notes?: string[] };
  checklist?: { key: string; item: string; verified?: boolean }[];
  source?: string;
}

/** Florida's Notice of Commencement threshold (ch. 713). Shown as "confirm" in every profile. */
export const NOC_THRESHOLD_CENTS = 250_000;

export interface ApplicationSheet {
  form: string;
  workType: string | null;
  portal: string | null;
  verified: boolean;
  notes: string[];
  source: string | null;
  fields: { label: string; value: string }[];
}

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
  /** `verified: false` means the department's own material hasn't confirmed the item yet. */
  checklist: { item: string; done: boolean; verified?: boolean }[];
  application?: ApplicationSheet;
  /** Structured values for filling the department's own application PDF (domain/forms). */
  applicationData?: ApplicationData;
}

export interface SnapshotInput {
  job: {
    address_line: string;
    city: string;
    zip: string;
    folio: string | null;
    contract_value_cents: number | null;
    contract_signed_confirmed: boolean;
    jurisdictionName: string;
    owner_name?: string | null;
    owner_mailing_address?: string | null;
    owner_phone?: string | null;
    owner_email?: string | null;
    owner_mailing_city?: string | null;
    owner_mailing_state?: string | null;
    owner_mailing_zip?: string | null;
    jurisdictionCode?: string;
  };
  profile?: DepartmentProfile | null;
  companyName: string;
  company?: { address_line: string | null; city: string | null; state: string | null; zip: string | null; phone: string | null; email: string | null; qualifier_name: string | null } | null;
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

const isDoor = (mark: string, type: string) => /^D/i.test(mark) || /door/i.test(type);
const sqft = (o: { width_in: number; height_in: number }) => (n(o.width_in) * n(o.height_in)) / 144;
const round1 = (v: number) => Math.round(v * 10) / 10;
const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Window and door counts and areas, by code: each opening's overall width x height. */
export function openingTotals(openings: SnapshotInput["openings"]) {
  const doors = openings.filter((o) => isDoor(o.mark, o.opening_type));
  const windows = openings.filter((o) => !isDoor(o.mark, o.opening_type));
  const area = (xs: typeof openings) => round1(xs.reduce((s, o) => s + sqft(o), 0));
  return { windows: windows.length, windowSqft: area(windows), doors: doors.length, doorSqft: area(doors), totalSqft: area(openings) };
}

/**
 * The values the department's permit application asks for, in one place to copy from. PermitDo
 * never fills in or files the department's own form; the contractor does, and signs it.
 */
function applicationSheet(i: SnapshotInput): ApplicationSheet {
  const p = i.profile ?? {};
  const t = openingTotals(i.openings);
  const value = i.job.contract_value_cents;
  const approvals = [...i.approvals].map(approvalName).sort();
  const scopeParts = [
    t.windows ? `${t.windows} window${t.windows === 1 ? "" : "s"} (${t.windowSqft} sq ft)` : "",
    t.doors ? `${t.doors} door${t.doors === 1 ? "" : "s"} (${t.doorSqft} sq ft)` : "",
  ].filter(Boolean);
  const fields: { label: string; value: string }[] = [
    ...(p.application?.workType ? [{ label: "Type of work", value: p.application.workType }] : []),
    { label: "Job address", value: `${i.job.address_line}, ${i.job.city} FL ${i.job.zip}` },
    { label: "Folio number", value: i.job.folio ?? "Not entered" },
    { label: "Property owner", value: i.job.owner_name || "Not entered" },
    {
      label: "Owner's mailing address",
      value: i.job.owner_mailing_address
        ? [i.job.owner_mailing_address, [i.job.owner_mailing_city, [i.job.owner_mailing_state, i.job.owner_mailing_zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ")
        : i.job.owner_name ? "Same as the job address" : "Not entered",
    },
    { label: "Owner's phone", value: i.job.owner_phone || "Not entered" },
    { label: "Contractor", value: i.companyName },
    { label: "License", value: i.license ? `${i.license.license_type} ${i.license.number}` : "Not on file" },
    { label: "Job value", value: value == null ? "Not entered" : money(value) },
    { label: "Scope of work", value: scopeParts.length ? `Replace ${scopeParts.join(" and ")} with products listed in the attached product approvals` : "No openings entered" },
    { label: "Windows", value: `${t.windows}, ${t.windowSqft} sq ft` },
    { label: "Doors", value: `${t.doors}, ${t.doorSqft} sq ft` },
    { label: "Total area of openings", value: `${t.totalSqft} sq ft` },
    { label: "Product approvals", value: approvals.join(", ") || "None" },
    {
      label: "Notice of Commencement",
      value: value == null ? "Enter the job value to know" : value > NOC_THRESHOLD_CENTS ? "Needed (job value over $2,500). Record it before the first inspection" : "Not needed at this job value",
    },
  ];
  return {
    form: p.application?.form ?? "The building department's permit application",
    workType: p.application?.workType ?? null,
    portal: p.portal?.name ?? null,
    verified: !!p.application?.verified,
    notes: p.application?.notes ?? [],
    source: p.source ?? null,
    fields,
  };
}

/** The structured values the official-form filler uses. Same facts as the field sheet. */
function applicationData(i: SnapshotInput): ApplicationData {
  const t = openingTotals(i.openings);
  const sheet = applicationSheet(i);
  const scope = sheet.fields.find((f) => f.label === "Scope of work")?.value ?? "";
  const approvals = [...i.approvals].map(approvalName).sort();
  const c = i.company ?? null;
  return {
    jurisdictionCode: i.job.jurisdictionCode ?? "",
    job: { street: i.job.address_line, city: i.job.city, zip: i.job.zip, folio: i.job.folio },
    owner: {
      name: i.job.owner_name ?? null,
      phone: i.job.owner_phone ?? null,
      email: i.job.owner_email ?? null,
      street: i.job.owner_mailing_address ?? null,
      city: i.job.owner_mailing_city ?? null,
      state: i.job.owner_mailing_state ?? null,
      zip: i.job.owner_mailing_zip ?? null,
    },
    contractor: {
      company: i.companyName,
      street: c?.address_line ?? null,
      city: c?.city ?? null,
      state: c?.state ?? null,
      zip: c?.zip ?? null,
      phone: c?.phone ?? null,
      email: c?.email ?? null,
      qualifierName: c?.qualifier_name ?? null,
      licenseNumber: i.license?.number ?? null,
    },
    work: {
      description: approvals.length ? `${scope}: ${approvals.join(", ")}` : scope,
      valueCents: i.job.contract_value_cents,
      totalSqft: t.totalSqft,
      windows: t.windows,
      doors: t.doors,
      approvals,
    },
  };
}

/**
 * The upload checklist. Uses the department's own list from its profile when there is one, each item
 * marked verified or not; otherwise a general list. Ticks only what the job actually has.
 */
function checklist(i: SnapshotInput): { item: string; done: boolean; verified?: boolean }[] {
  const has = (kind: string) => i.documents.some((d) => d.kind === kind);
  const engineer = i.engineerItems.length ? [{ item: "Engineer's letter for each flagged opening", done: i.engineerItems.every((e) => e.document_id), verified: true }] : [];
  const items = i.profile?.checklist;
  if (items?.length) {
    const value = i.job.contract_value_cents;
    const doneFor: Record<string, boolean> = {
      application: false,
      approvals: has("noa") || has("fl_approval"),
      schedule: true,
      elevation: false,
      wind_calc: has("wind_calc"),
      noc: false,
      insurance: !!i.license && i.insurance.some((x) => x.kind === "general_liability"),
      survey: false,
      registration: false,
      contract: i.job.contract_signed_confirmed,
    };
    return [
      ...items
        .filter((x) => x.key !== "noc" || value == null || value > NOC_THRESHOLD_CENTS)
        .map((x) => ({ item: x.item, done: doneFor[x.key] ?? false, verified: !!x.verified })),
      ...engineer,
    ];
  }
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
    application: applicationSheet(i),
    applicationData: applicationData(i),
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
