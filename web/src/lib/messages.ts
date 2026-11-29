// Human text for stable codes. Rules and the database only ever emit codes (spec 0002 §3.3),
// so wording can change, or be translated, without touching rule logic.

type Params = Record<string, unknown>;

const findingText: Record<string, (p: Params) => string> = {
  CONTRACT_SIGNED: () => "Signed contract confirmed",
  CONTRACT_NOT_SIGNED: () => "No signed contract confirmed for this job",
  NO_OPENINGS: () => "Add at least one opening",
  LICENSE_ACTIVE: (p) => `Contractor license active until ${p.expiresOn}`,
  LICENSE_MISSING: () => "No contractor license on file (Settings)",
  LICENSE_EXPIRED: (p) => `Contractor license expired ${p.expiresOn}`,
  LICENSE_NOT_VERIFIED: () => "License not yet verified against DBPR by PermitDo",
  LICENSE_VERIFICATION_STALE: (p) => `License last verified ${p.ageDays} days ago (must be within 30)`,
  INSURANCE_ACTIVE: (p) => `Liability insurance valid until ${p.expiresOn}`,
  INSURANCE_MISSING: () => "No general liability insurance on file (Settings)",
  INSURANCE_EXPIRED: (p) => `General liability insurance expired ${p.expiresOn}`,
  APPROVAL_CURRENT: (p) => `Approval valid until ${p.expiresOn}`,
  APPROVAL_NO_EXPIRY: () => "FL approval has no expiration date (follows code edition)",
  APPROVAL_EXPIRED: (p) => `Approval expired ${p.expiresOn}`,
  NOA_EXPIRY_MISSING: () => "Expiration date missing. Every Miami-Dade NOA has one.",
  HVHZ_APPROVED: () => "Approved for HVHZ",
  NOT_HVHZ_APPROVED: () => "Not approved for the High-Velocity Hurricane Zone",
  CODE_EDITION_CURRENT: (p) => `Approved under FBC ${p.approvalEdition}`,
  CODE_EDITION_OUTDATED: (p) => `Approved under FBC ${p.approvalEdition} (current is ${p.currentEdition}). The city may ask for a current approval.`,
  CODE_EDITION_UNKNOWN: () => "Code edition of the approval not entered",
  FBC_APPROVED: () => "Status confirmed on floridabuilding.org",
  FBC_NOT_VERIFIED: () => "Not yet checked against floridabuilding.org",
  FBC_STATUS_INVALID: (p) => `floridabuilding.org shows this approval as ${p.status}`,
  FBC_STATUS_UNCLEAR: (p) => `floridabuilding.org status: ${p.status}`,
  OPENING_HAS_APPROVAL: (p) => `Uses ${p.config}`,
  OPENING_NO_APPROVAL: () => "No product approval row assigned",
  DP_POSITIVE_OK: (p) => `+${p.rated} psf rated ≥ +${p.required} psf required`,
  DP_POSITIVE_INSUFFICIENT: (p) => `Positive pressure: rated +${p.rated} psf is below required +${p.required} psf`,
  DP_NEGATIVE_OK: (p) => `−${p.rated} psf rated ≥ −${p.required} psf required`,
  DP_NEGATIVE_INSUFFICIENT: (p) => `Negative pressure: rated −${p.rated} psf is below required −${p.required} psf`,
  SIZE_OK: (p) => `${p.unitWidthIn}×${p.heightIn} in per unit fits ${p.maxWidthIn}×${p.maxHeightIn} in`,
  SIZE_EXCEEDS_APPROVAL: (p) => `${p.unitWidthIn}×${p.heightIn} in per unit exceeds the approval's ${p.maxWidthIn}×${p.maxHeightIn} in`,
  MULLION_IN_APPROVAL: () => "Mullion covered by the approval",
  MULLION_NOT_IN_APPROVAL: () => "Mullion not covered by this approval. Needs a licensed engineer's letter.",
};

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const prettyDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function describeFinding(code: string, params: Params): string {
  // Show dates the way people write them ("Sep 30, 2026"), not as stored ("2026-09-30").
  const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "string" && isoDate.test(v) ? prettyDate(v) : v]));
  return findingText[code]?.(p) ?? code;
}

const errorText: Record<string, string> = {
  JOB_LOCKED: "This job has been filed, so its facts are locked.",
  STALE_FACTS: "Someone changed this job while the checks were running. Run them again.",
  JOB_NOT_CHECKABLE: "Checks can't run on a job in this state.",
  NOT_QUALIFIER: "Only the license holder can do that.",
  NOT_FOUND: "Not found, or you don't have access.",
  MISSING_SECRET_KEY: "The server secret key isn't set yet (web/.env.local). Checks can't be saved until it is.",
  INVALID_INPUT: "Some fields are missing or invalid.",
  DUPLICATE: "That already exists on this job.",
};

export function describeError(code: string | undefined): string | null {
  if (!code) return null;
  return errorText[code] ?? `Something went wrong (${code}).`;
}

/** Map a Supabase/Postgres error to one of our stable codes. */
export function errorCode(err: { message?: string; code?: string } | null): string {
  if (!err) return "UNKNOWN";
  if (err.code === "23505") return "DUPLICATE";
  if (err.code === "23514" || err.code === "22P02" || err.code === "23502") return "INVALID_INPUT";
  const m = err.message ?? "";
  return /^[A-Z_]+$/.test(m) ? m : "UNKNOWN";
}
