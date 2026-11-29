/**
 * One job-level verdict, used by the page headline AND the "Run checks" toast so they can never
 * disagree (UTA re-test R-01/R-02/R-03).
 * - Blockers (failed or engineer openings, package fails) → "Not ready".
 * - License verification is PermitDo's job: pending, never counted as something to fix.
 * - "Review" items are named but don't block.
 */

/** Short, action-shaped names for package blockers. */
export const packageBlocker: Record<string, string> = {
  CONTRACT_NOT_SIGNED: "confirm the signed contract",
  LICENSE_MISSING: "add your contractor license",
  LICENSE_EXPIRED: "renew your contractor license",
  INSURANCE_MISSING: "add liability insurance",
  INSURANCE_EXPIRED: "update your liability insurance",
};
export const PENDING_CODES = new Set(["LICENSE_NOT_VERIFIED", "LICENSE_VERIFICATION_STALE"]);

export interface VerdictInput {
  openings: number;
  failing: number;
  engineer: number;
  /** message codes of package-level findings that failed */
  packageFailCodes: string[];
  /** number of approvals with "Review" findings */
  reviewApprovals: number;
}

export function jobVerdict(v: VerdictInput): { ready: boolean; headline: string; detail: string | null; notes: string[] } {
  const pending = v.packageFailCodes.some((c) => PENDING_CODES.has(c));
  const pkg = v.packageFailCodes.filter((c) => !PENDING_CODES.has(c)).map((c) => packageBlocker[c] ?? "sort out the permit package");
  const parts: string[] = [];
  if (v.failing) parts.push(`${v.failing} ${v.failing === 1 ? "opening fails" : "openings fail"}`);
  if (v.engineer) parts.push(`${v.engineer} ${v.engineer === 1 ? "opening needs" : "openings need"} an engineer's letter`);
  parts.push(...pkg);
  const notes: string[] = [];
  if (v.reviewApprovals) notes.push(`${v.reviewApprovals} ${v.reviewApprovals === 1 ? "NOA is" : "NOAs are"} marked Review. That doesn't block filing, but the city may ask`);
  if (pending) notes.push("PermitDo is verifying your license. Nothing for you to do");

  if (parts.length) {
    const n = v.failing + v.engineer + pkg.length;
    return {
      ready: false,
      headline: `Not ready: ${n} ${n === 1 ? "thing" : "things"} to fix`,
      detail: [`To fix: ${parts.join(", ")}`, ...notes].join(". "),
      notes,
    };
  }
  return {
    ready: true,
    headline: pending ? `All ${v.openings} openings pass` : `Ready: all ${v.openings} openings pass`,
    detail: notes.length ? notes.join(". ") : "This job is ready for its permit package",
    notes,
  };
}
