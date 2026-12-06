import Link from "next/link";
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

  return (
    <div className="flex flex-col gap-10">
      <h1 className="display text-[40px]">Plans</h1>
      {!plans.length ? (
        <div className="max-w-md">
          <p className="text-ink-2">Site plans show up here once PermitDo has drawn one for a permit.</p>
          <Link href="/permits" className="mt-4 inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-semibold text-white hover:bg-brand-deep">Start a permit</Link>
        </div>
      ) : null}
      {[
        ["Finished", finished],
        ["In progress", going],
      ].map(([label, list]) =>
        (list as typeof plans).length ? (
          <section key={label as string} aria-label={label as string}>
            <h2 className="display text-[22px]">{label as string}</h2>
            <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {(list as typeof plans).map((p) => (
                <li key={p.id} className="flex flex-col rounded-2xl bg-surface">
                  <Link href={p.status === "ready" ? `/plans/${p.id}` : `/permits/${p.id}`} className="flex flex-1 flex-col rounded-2xl p-4 transition-colors hover:bg-paper">
                    <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-ground p-3">
                      <SitePlan model={p.plan.model} className="h-full max-h-full w-auto max-w-full" />
                    </div>
                    <div className="mt-3 truncate font-semibold text-ink">{p.title}</div>
                    <div className="text-sm text-ink-2">
                      {p.status === "ready" ? (paid.has(p.id) ? "Bought" : "Complete") : "In progress"}, {when(p.updated_at)}
                    </div>
                  </Link>
                  {p.status === "ready" ? (
                    paid.has(p.id) ? (
                      <a href={`/permits/${p.id}/pdf`} className="mx-4 mb-4 text-sm font-semibold text-brand-deep underline-offset-2 hover:underline">Download the package</a>
                    ) : (
                      <Link href={`/plans/${p.id}`} className="mx-4 mb-4 text-sm font-semibold text-brand-deep underline-offset-2 hover:underline">{pro ? "Download" : `Preview, or pay $${PERMIT_PRICE} to download`}</Link>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}
