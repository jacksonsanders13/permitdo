// Human text for stable codes. Rules and the database only ever emit codes (spec 0002 §3.3),
// so wording can change, or be translated, without touching rule logic.

type Params = Record<string, unknown>;

const findingText: Record<string, (p: Params) => string> = {
  CONTRACT_SIGNED: () => "Signed contract confirmed",
  CONTRACT_NOT_SIGNED: () => "No signed contract confirmed for this job",
  NO_OPENINGS: () => "Add at least one opening",
  LICENSE_ACTIVE: (p) => `Contractor license active until ${p.expiresOn}`,
  LICENSE_MISSING: () => "No contractor license on file. Add it under License & insurance.",
  LICENSE_EXPIRED: (p) => `Contractor license expired ${p.expiresOn}`,
  LICENSE_NOT_VERIFIED: () => "PermitDo is verifying your license with the state (DBPR). Nothing for you to do.",
  LICENSE_VERIFICATION_STALE: () => "PermitDo is re-checking your license with the state (DBPR). Nothing for you to do.",
  INSURANCE_ACTIVE: (p) => `Liability insurance valid until ${p.expiresOn}`,
  INSURANCE_MISSING: () => "No general liability insurance on file. Add it under License & insurance.",
  INSURANCE_EXPIRED: (p) => `General liability insurance expired ${p.expiresOn}`,
  APPROVAL_CURRENT: (p) => `Approval valid until ${p.expiresOn}`,
  APPROVAL_NO_EXPIRY: () => "FL approval has no expiration date (follows code edition)",
  APPROVAL_EXPIRED: (p) => `Approval expired ${p.expiresOn}`,
  NOA_EXPIRY_MISSING: () => "Expiration date missing. Every Miami-Dade NOA has one.",
  HVHZ_APPROVED: () => "Approved for HVHZ",
  NOT_HVHZ_APPROVED: () => "Not approved for the High-Velocity Hurricane Zone",
  CODE_EDITION_CURRENT: (p) => `Approved under the ${p.approvalEdition} Florida Building Code`,
  CODE_EDITION_OUTDATED: (p) => `Approved under the ${p.approvalEdition} Florida Building Code (current is ${p.currentEdition}). The city may ask for a current approval.`,
  CODE_EDITION_UNKNOWN: () => "Code edition not entered, so PermitDo can't tell if the approval is current",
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

/** What to do about a failed check (design.md: errors say what happened AND what to do). */
const fixText: Record<string, (p: Params) => string> = {
  CONTRACT_NOT_SIGNED: () => "Confirm the signed contract in the Package panel.",
  OPENING_NO_APPROVAL: () => "Pick the NOA rating row this window or door uses.",
  DP_POSITIVE_INSUFFICIENT: (p) => `Pick a rating row rated at least +${p.required} psf, or add one from the NOA's table. If the required value looks wrong, check the wind calc.`,
  DP_NEGATIVE_INSUFFICIENT: (p) => `Pick a rating row rated at least −${p.required} psf, or add one from the NOA's table. If the required value looks wrong, check the wind calc.`,
  SIZE_EXCEEDS_APPROVAL: () => "Pick a rating row that allows this size, or add one from the NOA's table. Or check the measurement.",
  MULLION_NOT_IN_APPROVAL: () => "Engineer means a licensed engineer must sign off: get their mullion letter, or use a product whose NOA covers mullions.",
  APPROVAL_EXPIRED: () => "Use a current NOA for this product. Manufacturers post renewals on the Miami-Dade site.",
  NOA_EXPIRY_MISSING: () => "Edit the NOA and enter the expiration date from its first page.",
  // Most often the box was simply left unticked (it starts unticked on purpose).
  NOT_HVHZ_APPROVED: () => "If page 1 of the NOA says it's approved for the HVHZ, edit the NOA and tick that box. Otherwise use a product that is.",
  CODE_EDITION_OUTDATED: () => "Optional: ask the manufacturer for the approval under the current code.",
  CODE_EDITION_UNKNOWN: () => "Edit the NOA and enter the Florida Building Code year from its first page.",
  LICENSE_EXPIRED: () => "Renew your license, then update its expiration date under License & insurance.",
  INSURANCE_EXPIRED: () => "Add the renewed certificate's expiration date under License & insurance.",
};

export function describeFix(code: string, params: Params): string | null {
  return fixText[code]?.(params) ?? null;
}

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
  AI_DAILY_LIMIT: "You've reached today's AI limit for your company. It resets at midnight; until then, enter values by hand.",
  NOT_A_MEMBER:"You're not an active member of this company.",
  PHONE_INVALID: "Enter a US mobile number, like (305) 555-0123.",
  PHONE_REQUIRED: "Enter your mobile number to get text reminders.",
  NOT_FOUND: "Not found, or you don't have access.",
  MISSING_SECRET_KEY: "Checks can't be saved right now. Try again in a few minutes.",
  INVALID_INPUT: "Some fields are missing or invalid. Check the highlighted values and try again.",
  DUPLICATE: "That already exists on this job.",
  // package and approval guards (migrations 0200, 0500, 0900)
  NOT_AUTHENTICATED: "Sign in again, then try that once more.",
  CREDENTIALS_INACTIVE: "To approve, your contractor license must be current and verified by PermitDo in the last 30 days, and your liability insurance must be current. Check License & insurance.",
  PACKAGE_NOT_DRAFT: "This package version was already approved or replaced. Refresh the page.",
  STALE_VIEW: "This job changed since you opened it. Refresh the page and try again.",
  JOB_NOT_CHECKED: "Run checks first. A package can only be built from current check results.",
  STALE_CHECKS: "Something changed since the last check. Run checks again.",
  CHECKS_FAILED: "Fix every failing item and run checks again before building the package.",
  ENGINEER_ITEMS_OPEN: "Every opening flagged for an engineer needs the engineer's letter attached and acknowledged by the license holder.",
  PACKAGE_NOT_APPROVED: "The license holder has to approve this package before it's filed.",
  PACKAGE_OUTDATED: "The job changed after this package was approved. Run checks and build a new version.",
  SUBMISSION_DATE_INVALID: "The filing date can't be before the approval or in the future.",
  ENGINEER_DOCUMENT_MISSING: "Attach the engineer's letter first.",
  JOB_NOT_FILED: "Record the city filing first.",
  PERMIT_NO_REQUIRED: "Enter the permit number from the city.",
  ISSUED_DATE_INVALID: "The issue date can't be in the future.",
  PACKAGE_IMMUTABLE: "Approved packages can't be changed. Build a new version instead.",
  FIELD_DECISION_REQUIRED: "Confirm, correct or reject the value.",
  FIELD_CORRECTION_EMPTY: "Enter the corrected value.",
  // team
  INVITE_INVALID: "That invite link isn't valid. Ask for a new one.",
  INVITE_USED: "That invite was already used.",
  INVITE_EXPIRED: "That invite has expired. Ask for a new one.",
  INVITE_WRONG_EMAIL: "That invite was sent to a different email address. Sign in with the address it was sent to.",
  INVITE_ALREADY_MEMBER: "You're already the license holder for that company.",
  CANNOT_REMOVE_QUALIFIER: "The license holder can't be removed.",
  // plans
  PLAN_LIMIT: "Your plan's job limit for this month is reached. Upgrade under Billing to start more jobs.",
  PLAN_INACTIVE: "Your trial or plan has ended. Choose a plan under Billing to start new jobs. Your existing jobs stay available.",
  PLAN_FEATURE: "That's included in the Pro and Business plans.",
  AI_NOT_CONFIGURED: "AI reading isn't set up yet. Enter the values by hand for now.",
  EMAIL_NOT_CONFIGURED: "Email sending isn't set up yet.",
};

/**
 * Plain-language text for a known code, or null so the caller's own specific fallback
 * ("Couldn't add the opening.") is shown. Never shows raw codes to users (UTA FRC-002).
 */
export function describeError(code: string | undefined): string | null {
  if (!code) return null;
  return errorText[code] ?? null;
}

/** Map a Supabase/Postgres error to one of our stable codes. */
export function errorCode(err: { message?: string; code?: string } | null): string {
  if (!err) return "UNKNOWN";
  if (err.code === "23505") return "DUPLICATE";
  if (err.code === "23514" || err.code === "22P02" || err.code === "23502") return "INVALID_INPUT";
  const m = err.message ?? "";
  return /^[A-Z_]+$/.test(m) ? m : "UNKNOWN";
}
