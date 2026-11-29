import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { entitlements, type CompanyPlanState } from "@/domain/plans";

/** The company's plan and what it allows right now, read AS THE USER. */
export async function companyEntitlements(supabase: SupabaseClient, companyId: string) {
  const { data, error } = await supabase.from("companies").select("plan, plan_status, trial_ends_at").eq("id", companyId).single<CompanyPlanState>();
  if (error || !data) throw new Error(`Loading the plan failed: ${error?.message}`);
  return entitlements(data);
}

/** New jobs created this calendar month (Florida time), for Starter's monthly limit. */
export async function jobsThisMonth(supabase: SupabaseClient, companyId: string) {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1, 5)).toISOString(); // ~midnight ET
  const { count, error } = await supabase.from("jobs").select("id", { count: "exact", head: true }).eq("company_id", companyId).gte("created_at", start);
  if (error) throw new Error(`Counting jobs failed: ${error.message}`);
  return count ?? 0;
}
