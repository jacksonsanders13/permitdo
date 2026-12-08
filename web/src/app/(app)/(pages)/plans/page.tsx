import Link from "next/link";
import { PermitPhase } from "@/components/lot";
import { SitePlan } from "@/components/site-plan";
import { requireCompany } from "@/lib/company";
import type { ChatMessage } from "@/lib/nc/engine";
import { PERMIT_PRICE } from "@/domain/plans";
import { companyEntitlements } from "@/lib/plan";
import { latestPlan, type PlanCard } from "./latest-plan";

export const metadata = { title: "Plans" };
export const instant = false;

const when = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/**
 * Every site plan the company has drawn: finished permits and the ones still being worked on.
 * Each card is the latest drawing from that permit's chat. A finished one opens its plan page
 * (preview, download or pay); one in progress opens its chat.
 */
export default async function PlansPage() {
  const { supabase, companyId } = await requireCompany();
  const [requests, charges, entitlements] = await Promise.all([
    supabase.from("permit_requests").select("id, title, status, updated_at, messages").eq("company_id", companyId).order("updated_at", { ascending: false }).limit(60),
    supabase.from("permit_charges").select("subject_id").eq("company_id", companyId).eq("subject_type", "request"),
    companyEntitlements(supabase, companyId),
  ]);
  const pro = entitlements.pro;
  const paid = new Set((charges.data ?? []).map((c) => c.subject_id as string));
  const plans = (requests.data ?? [])
    .map((r) => ({ ...r, plan: latestPlan((r.messages ?? []) as ChatMessage[]) }))
    .filter((r): r is typeof r & { plan: PlanCard } => !!r.plan);
  const finished = plans.filter((p) => p.status === "ready");
  const going = plans.filter((p) => p.status !== "ready");

  const all = [...finished, ...going];
  return (
    <div className="flex flex-col gap-8">
      <h1 className="display text-[48px]">Plans</h1>
      {!plans.length ? (
        <div className="max-w-md">
          <p className="text-ink-2">Site plans show up here once PermitDo has drawn one for a permit.</p>
          <Link href="/permits" className="press mt-4 inline-flex h-11 items-center rounded-lg bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-deep">Start a permit</Link>
        </div>
      ) : (
        // One board, fixed columns: the drawing, the job, where it stands, when, and what you can do.
        <div className="bg-surface">
          <div className="hidden grid-cols-[96px_minmax(0,1fr)_120px_120px_220px] gap-6 border-b border-line px-5 py-3 text-[13px] font-semibold text-ink-2 md:grid">
            <span>Plan</span>
            <span>Job</span>
            <span>Status</span>
            <span>Updated</span>
            <span>Next</span>
          </div>
          <ul>
            {all.map((p) => {
              const ready = p.status === "ready";
              const bought = paid.has(p.id);
              const href = ready ? `/plans/${p.id}` : `/permits/${p.id}`;
              return (
                <li key={p.id} className="relative grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-4 gap-y-1 border-b border-line px-4 py-4 transition-colors last:border-b-0 hover:bg-ground md:grid-cols-[96px_minmax(0,1fr)_120px_120px_220px] md:gap-6 md:px-5">
                  <div className="row-span-3 grid aspect-square place-items-center bg-ground p-1.5 md:row-span-1">
                    <SitePlan model={p.plan.model} bare className="h-full max-h-full w-auto max-w-full" />
                  </div>
                  {/* the whole row opens the permit; the download link sits above it */}
                  <Link href={href} className="min-w-0 truncate font-semibold text-ink after:absolute after:inset-0">{p.title}</Link>
                  <PermitPhase status={p.status} paid={bought} />
                  <span className="num text-sm text-ink-2">{when(p.updated_at)}</span>
                  <span className="relative z-10 text-sm col-start-2 md:col-start-auto">
                    {ready ? (
                      bought ? (
                        <a href={`/permits/${p.id}/pdf`} className="font-semibold text-ink underline hover:text-ink-2">Download the package</a>
                      ) : (
                        <Link href={`/plans/${p.id}`} className="font-semibold text-ink underline hover:text-ink-2">{pro ? "Download" : `Preview, or $${PERMIT_PRICE} to download`}</Link>
                      )
                    ) : (
                      <Link href={`/permits/${p.id}`} className="text-ink-2 hover:text-ink hover:underline">Finish the chat</Link>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
