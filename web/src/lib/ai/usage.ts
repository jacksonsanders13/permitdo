import "server-only";
import { companyHasPaid } from "@/lib/plan";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Daily AI allowance per company (document reads and reply drafts together), reset at midnight
 * Eastern. Guards the Anthropic bill against a runaway account or a stuck retry loop. Generous for
 * real work: a busy day is a handful of jobs with a few documents each. Override with AI_DAILY_LIMIT.
 */
export const aiDailyLimit = () => {
  const v = Number(process.env.AI_DAILY_LIMIT);
  return Number.isInteger(v) && v > 0 ? v : 120;
};

/** Until a company has paid for something, enough to try a few jobs (a chat reads about 4 messages), not to run on for free. */
export const FREE_AI_DAILY_LIMIT = 30;

/**
 * Claims one AI call for the company. False means today's allowance is used up (or the claim failed);
 * the chat then carries on with its own word matching.
 */
/**
 * Across every company, the most AI calls a day. A backstop for the bill if many accounts are made
 * at once; real use is far below it. Override with AI_GLOBAL_DAILY_LIMIT.
 */
export const aiGlobalDailyLimit = () => {
  const v = Number(process.env.AI_GLOBAL_DAILY_LIMIT);
  return Number.isInteger(v) && v > 0 ? v : 2000;
};

export async function claimAiCall(companyId: string, kind: "read_document" | "draft_reply"): Promise<boolean> {
  const admin = supabaseAdmin();
  const limit = (await companyHasPaid(admin, companyId)) ? aiDailyLimit() : Math.min(FREE_AI_DAILY_LIMIT, aiDailyLimit());
  const { data, error } = await admin.rpc("claim_ai_call", { p_company: companyId, p_kind: kind, p_limit: limit, p_global_limit: aiGlobalDailyLimit() });
  if (error) {
    console.error("claim_ai_call failed", { companyId, error: error.message });
    return false;
  }
  return data === true;
}
