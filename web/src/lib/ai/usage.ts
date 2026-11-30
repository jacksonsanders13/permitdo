import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Daily AI allowance per company (document reads and reply drafts together), reset at midnight
 * Eastern. Guards the Anthropic bill against a runaway account or a stuck retry loop. Generous for
 * real work: a busy day is a handful of jobs with a few documents each. Override with AI_DAILY_LIMIT.
 */
export const aiDailyLimit = () => {
  const v = Number(process.env.AI_DAILY_LIMIT);
  return Number.isInteger(v) && v > 0 ? v : 60;
};

/** Claims one AI call for the company. False means today's allowance is used up (or the claim failed). */
export async function claimAiCall(companyId: string, kind: "read_document" | "draft_reply"): Promise<boolean> {
  const { data, error } = await supabaseAdmin().rpc("claim_ai_call", { p_company: companyId, p_kind: kind, p_limit: aiDailyLimit() });
  if (error) {
    console.error("claim_ai_call failed", { companyId, error: error.message });
    return false;
  }
  return data === true;
}
