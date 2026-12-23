// Human text for the stable error codes the database and server actions return, so wording can
// change without touching logic. Never shows raw codes to users.

const errorText: Record<string, string> = {
  NOT_QUALIFIER: "Only the license holder can do that.",
  NOT_A_MEMBER: "You're not an active member of this company.",
  PHONE_INVALID: "Enter a US mobile number, like (919) 555-0123.",
  PHONE_REQUIRED: "Enter your mobile number to get text reminders.",
  NOT_FOUND: "Not found, or you don't have access.",
  NOT_AUTHENTICATED: "Sign in again, then try that once more.",
  INVALID_INPUT: "Some fields are missing or invalid. Check them and try again.",
  DUPLICATE: "That already exists.",
  AI_DAILY_LIMIT: "You've reached today's AI limit for your company. It resets at midnight.",
  // jobs
  JOB_CLOSED: "This job is finished. Send a new one from Jobs.",
  JOB_ALREADY_FILED: "This one is already with the town. Send us a message and we'll withdraw it.",
  AUTHORIZATION_REQUIRED: "This company hasn't signed permission to file yet, so it can't be marked filed.",
  // team
  INVITE_INVALID: "That invite link isn't valid. Ask for a new one.",
  INVITE_USED: "That invite was already used.",
  INVITE_EXPIRED: "That invite has expired. Ask for a new one.",
  INVITE_WRONG_EMAIL: "That invite was sent to a different email address. Sign in with the address it was sent to.",
  INVITE_ALREADY_MEMBER: "You're already the license holder for that company.",
  CANNOT_REMOVE_QUALIFIER: "The license holder can't be removed.",
  // plans
  PLAN_INACTIVE: "Your plan has ended. Choose a plan under Billing. Your permits stay available.",
  PLAN_FEATURE: "That's included in Contractor Pro.",
  EMAIL_NOT_CONFIGURED: "Email sending isn't set up yet.",
};

/** Plain-language text for a known code, or null so the caller's own fallback is shown. */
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
