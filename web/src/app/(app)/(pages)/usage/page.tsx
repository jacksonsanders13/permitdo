import Link from "next/link";
import { PERMIT_PRICE, PRO_MONTHLY_PERMITS } from "@/domain/plans";
import { aiDailyLimit, FREE_AI_DAILY_LIMIT } from "@/lib/ai/usage";
import { requireCompany } from "@/lib/company";
import { companyEntitlements, companyHasPaid, easternMonthStart, FREE_OPEN_PERMITS, usageResets } from "@/lib/plan";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Usage" };
export const instant = false;

/** "Resets in 3 hr 12 min" for today's allowance; "Resets Jan 1" for the month. */
function resetsIn(at: Date, now: Date) {
  const mins = Math.max(1, Math.round((at.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  return `Resets in ${h ? `${h} hr ` : ""}${mins % 60} min`;
}
const resetsOn = (at: Date) => `Resets ${at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}`;

/** One meter: what it is, when it resets, how much is used, and a bar. */
function Meter({ label, note, used, limit }: { label: string; note: string; used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div className="flex flex-col gap-3 px-5 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <div className="text-[15px] font-semibold text-ink">{label}</div>
          <div className="text-sm text-ink-2">{note}</div>
        </div>
        <div className="num text-sm text-ink-2"><span className="text-[15px] font-semibold text-ink">{used}</span> of {limit} used</div>
      </div>
      <div className="h-2 overflow-hidden rounded-sm bg-ground" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}>
        <div className={pct >= 100 ? "h-full bg-fail" : "h-full bg-ink"} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Like a usage page anywhere: each limit as a meter with its reset time, then this month's totals. */
export default async function UsagePage() {
  const { supabase, companyId } = await requireCompany();
  const admin = supabaseAdmin();
  const now = new Date();
  const resets = usageResets(now);
  const dayStart = resets.dayStart;
  const monthStart = easternMonthStart(now);

  const [plan, paid, aiToday, charges, open] = await Promise.all([
    companyEntitlements(supabase, companyId),
    companyHasPaid(supabase, companyId),
    admin.from("ai_calls").select("id", { count: "exact", head: true }).eq("company_id", companyId).gte("created_at", dayStart.toISOString()),
    supabase.from("permit_charges").select("paid_via").eq("company_id", companyId).gte("created_at", monthStart),
    supabase.from("permit_requests").select("id", { count: "exact", head: true }).eq("company_id", companyId).neq("status", "closed"),
  ]);
  const aiLimit = paid ? aiDailyLimit() : Math.min(FREE_AI_DAILY_LIMIT, aiDailyLimit());
  const fromPlan = (charges.data ?? []).filter((c) => c.paid_via === "subscription").length;
  const bought = (charges.data ?? []).filter((c) => c.paid_via !== "subscription").length;
  const month = now.toLocaleDateString("en-US", { month: "long", timeZone: "America/New_York" });

  return (
    <div className="flex max-w-[820px] flex-col gap-6">
      <div>
        <h1 className="display text-[40px]">Usage</h1>
        <p className="mt-2 text-ink-2">{plan.pro ? "Contractor Pro" : "Pay as you go"}{paid ? "" : ". The free allowance grows after your first permit"}</p>
      </div>

      <section aria-label="Limits" className="divide-y divide-line rounded-2xl bg-surface">
        {plan.pro ? <Meter label="Permits this month" note={resetsOn(resets.month)} used={fromPlan} limit={PRO_MONTHLY_PERMITS} /> : null}
        <Meter label="AI reading today" note={`${resetsIn(resets.day, now)}. When it runs out, the chat keeps going on plain wording`} used={aiToday.count ?? 0} limit={aiLimit} />
        {!paid ? <Meter label="Permits going at once" note="Download one to start more, or switch to Contractor Pro" used={open.count ?? 0} limit={FREE_OPEN_PERMITS} /> : null}
      </section>

      <section aria-label={`${month} so far`} className="rounded-2xl bg-surface px-5 py-5">
        <h2 className="text-[15px] font-semibold">{month} so far</h2>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-[15px]">
          {plan.pro ? (
            <>
              <dt className="text-ink-2">From your plan</dt>
              <dd className="num">{fromPlan} {fromPlan === 1 ? "permit" : "permits"}</dd>
            </>
          ) : null}
          <dt className="text-ink-2">Bought one at a time</dt>
          <dd className="num">{bought} {bought === 1 ? "permit" : "permits"}{bought ? `, $${bought * PERMIT_PRICE}` : ""}</dd>
        </dl>
        <Link href="/billing" className="mt-4 inline-block text-sm font-semibold text-brand-deep underline-offset-2 hover:underline">Plans and billing</Link>
      </section>
    </div>
  );
}
