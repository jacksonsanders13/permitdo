import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { entitlements, type CompanyPlanState } from "@/domain/plans";

/** The company's plan and what it allows right now, read AS THE USER. */
export async function companyEntitlements(supabase: SupabaseClient, companyId: string) {
  const { data, error } = await supabase.from("companies").select("plan, plan_status").eq("id", companyId).single<CompanyPlanState>();
  if (error || !data) throw new Error(`Loading the plan failed: ${error?.message}`);
  return entitlements(data);
}

/**
 * Has the company paid us anything: Contractor Pro that's active, or any permit bought. Companies
 * that haven't get a smaller free allowance (fewer AI reads a day, fewer permits going at once), so
 * pay as you go can't be used forever without buying.
 */
export async function companyHasPaid(client: SupabaseClient, companyId: string): Promise<boolean> {
  const [{ data: co }, { count }] = await Promise.all([
    client.from("companies").select("plan, plan_status").eq("id", companyId).maybeSingle<CompanyPlanState>(),
    client.from("permit_charges").select("id", { count: "exact", head: true }).eq("company_id", companyId),
  ]);
  return (co?.plan === "contractor_pro" && co.plan_status === "active") || (count ?? 0) > 0;
}

/** Permits a company that hasn't paid can have going at once. */
export const FREE_OPEN_PERMITS = 3;

const etPart = (d: Date, type: string, opts: Intl.DateTimeFormatOptions) =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...opts }).formatToParts(d).find((p) => p.type === type)?.value);

/** Midnight Eastern at the start of y-m-d (month 1-12; overflow rolls over, like Date.UTC). */
export function easternMidnight(y: number, m: number, d: number) {
  // Midnight Eastern is 05:00 UTC in winter and 04:00 UTC in summer.
  const winter = new Date(Date.UTC(y, m - 1, d, 5));
  return etPart(winter, "hour", { hour: "numeric", hourCycle: "h23" }) === 0 ? winter : new Date(Date.UTC(y, m - 1, d, 4));
}

/** Today's date in Eastern time. */
function easternToday(now: Date) {
  return { y: etPart(now, "year", { year: "numeric" }), m: etPart(now, "month", { month: "numeric" }), d: etPart(now, "day", { day: "numeric" }) };
}

/** Start of this calendar month in Eastern time, as an ISO timestamp. */
export function easternMonthStart(now = new Date()) {
  const { y, m } = easternToday(now);
  return easternMidnight(y, m, 1).toISOString();
}

/** When the daily AI allowance resets (next midnight Eastern) and when the monthly permits do (the 1st). */
export function usageResets(now = new Date()) {
  const { y, m, d } = easternToday(now);
  return { dayStart: easternMidnight(y, m, d), day: easternMidnight(y, m, d + 1), month: easternMidnight(y, m + 1, 1) };
}

/** Contractor Pro permits used this month (Eastern time). */
export async function proPermitsThisMonth(supabase: SupabaseClient, companyId: string) {
  const { count, error } = await supabase
    .from("permit_charges")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .eq("paid_via", "subscription")
    .gte("created_at", easternMonthStart());
  if (error) throw new Error(`Counting permits failed: ${error.message}`);
  return count ?? 0;
}
