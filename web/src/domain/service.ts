/**
 * PermitDo as a filing service (owner, 2026-12-23): the contractor sends the job, PermitDo prepares
 * the permit, a person checks it and files it. What it takes on, where a job can stand, and the words
 * a contractor signs. Mirrored in supabase/migrations/20261223002100_filing_service.sql.
 */

/** What filing one permit costs, before the town's own fee. Also set STRIPE_PRICE_FILING to match. */
export const FILING_PRICE = 75;

export const JOB_KINDS = [
  ["fence", "Fence"],
  ["shed", "Shed"],
  ["deck", "Deck"],
  ["plumbing", "Plumbing"],
  ["electrical", "Electrical"],
  ["hvac", "Heating and air"],
  ["other", "Something else"],
] as const;
export type JobKind = (typeof JOB_KINDS)[number][0];
export const isJobKind = (s: string): s is JobKind => JOB_KINDS.some(([k]) => k === s);
export const kindLabel = (k: string) => (k === "other" ? "Permit" : (JOB_KINDS.find(([id]) => id === k)?.[1] ?? "Permit"));

/** The kinds PermitDo can prepare by itself: it finds the lot, checks the rules and draws the plan. */
export const canPrep = (k: string): k is "fence" | "shed" => k === "fence" || k === "shed";

export type JobStatus = "new" | "needs_info" | "preparing" | "filed" | "corrections" | "approved" | "done" | "cancelled";

/** `flag` is the survey-flag shape beside the word (components/lot), so status never rests on colour alone. */
interface StatusInfo {
  label: string;
  /** The same status in the admin queue. */
  admin: string;
  /** One line for the contractor: what's going on and whether they have to do anything. */
  says: string;
  flag: "open" | "solid" | "ink" | "down";
}

export const STATUS: Record<JobStatus, StatusInfo> = {
  new: { label: "Got it", admin: "New", says: "We have your job. Nothing for you to do yet.", flag: "open" },
  needs_info: { label: "Needs you", admin: "Waiting on contractor", says: "We need an answer from you before we can go on.", flag: "solid" },
  preparing: { label: "Getting it ready", admin: "Preparing", says: "We're putting the permit together. Nothing for you to do.", flag: "open" },
  filed: { label: "Filed", admin: "Filed", says: "It's with the town. We'll tell you when they answer.", flag: "ink" },
  corrections: { label: "Town wants changes", admin: "Corrections", says: "The town asked for changes. We're on it.", flag: "open" },
  approved: { label: "Approved", admin: "Approved", says: "The permit is approved. You can start.", flag: "ink" },
  done: { label: "Done", admin: "Done", says: "This one is finished.", flag: "ink" },
  cancelled: { label: "Cancelled", admin: "Cancelled", says: "This job was cancelled.", flag: "down" },
};
export const STATUSES = Object.keys(STATUS) as JobStatus[];
export const statusInfo = (s: string): StatusInfo => STATUS[s as JobStatus] ?? STATUS.new;

export const isClosed = (s: string) => s === "done" || s === "cancelled";
/** Before it's with the town the contractor can call it off themselves. */
export const canCancel = (s: string) => s === "new" || s === "needs_info" || s === "preparing";
/** Payment comes due once it's filed. */
export const isBillable = (s: string) => s === "filed" || s === "corrections" || s === "approved" || s === "done";

/** The admin's queue: whose move it is. */
export const QUEUES = [
  ["todo", "To do", ["new", "preparing", "corrections"]],
  ["waiting", "Waiting on contractor", ["needs_info"]],
  ["town", "With the town", ["filed", "approved"]],
  ["closed", "Finished", ["done", "cancelled"]],
] as const satisfies readonly (readonly [string, string, readonly JobStatus[]])[];

/**
 * What the license holder agrees to. The exact text is stored with each signature, so change
 * AUTHORIZATION_VERSION whenever the words change. DRAFT: have a North Carolina attorney read it
 * before filing for a real customer.
 */
export const AUTHORIZATION_VERSION = "2026-12-23";
export function authorizationText(company: string): string[] {
  return [
    `${company} gives PermitDo permission to prepare, sign as our agent and submit permit applications to town and county offices in North Carolina, for the jobs we send it.`,
    "PermitDo may use our company, license and contact details on those applications, talk with the permit office about them, answer its questions and schedule inspections.",
    `${company} remains the contractor. We're responsible for the work, for our license and insurance, and for the job details we give being true.`,
    "We can take this permission back at any time in Settings. That stops new filings. It doesn't undo what's already filed.",
  ];
}

/** "$1,240.50", or "$75" for whole dollars. */
export const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Reads a dollar amount typed by hand into cents. null = left blank, undefined = not an amount. */
export function readFee(raw: string): number | null | undefined {
  const s = raw.replace(/[$,\s]/g, "");
  if (!s) return null;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return undefined;
  return Math.round(Number(s) * 100);
}
