import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PermitDownload } from "@/components/permit-download";
import { SitePlan } from "@/components/site-plan";
import { permitPriceLabel } from "@/domain/plans";
import { requireCompany } from "@/lib/company";
import type { ChatMessage } from "@/lib/nc/engine";
import { companyGaps, fillByHand } from "@/lib/nc/package";
import { loadCompanyInfo, loadRequest } from "@/lib/nc/requests";
import { permitPaid } from "@/lib/permits";
import { companyEntitlements, proPermitsThisMonth } from "@/lib/plan";
import { supabaseServer } from "@/lib/supabase/server";
import { latestPlan } from "../latest-plan";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/plans/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { data } = await (await supabaseServer()).from("permit_requests").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Plan" };
}

const when = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/**
 * One finished permit: the plan, what was checked, and the download. Contractor Pro downloads
 * straight away (one of the month's permits); pay as you go pays $39 first. The preview is free.
 */
export default async function PlanPage({ params, searchParams }: PageProps<"/plans/[id]">) {
  const { id } = await params;
  const { paid: justPaid } = await searchParams;
  const { supabase, companyId } = await requireCompany();
  const row = await loadRequest(supabase, id);
  if (!row) notFound();
  const [paid, plan, used, company] = await Promise.all([
    permitPaid(supabase, { type: "request", id }),
    companyEntitlements(supabase, companyId),
    proPermitsThisMonth(supabase, companyId),
    loadCompanyInfo(supabase, companyId),
  ]);
  const gaps = companyGaps(company);
  const card = latestPlan(row.messages as ChatMessage[]);
  const ready = row.status === "ready";

  return (
    <div className="flex max-w-[1100px] flex-col gap-6">
      <div>
        <Link href="/plans" className="press -ml-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-2 hover:bg-surface hover:text-ink">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back to Plans
        </Link>
        <h1 className="display mt-1 text-[40px] sm:text-[48px]">{row.title}</h1>
        <p className="mt-1 text-ink-2">{ready ? (paid ? "Bought" : "Ready") : "In progress"}, {when(row.updated_at)}</p>
      </div>

      {justPaid && !paid ? <p role="status" className="rounded-xl bg-sod-tint px-4 py-3 text-sm text-ink">Payment received. The download unlocks here within a minute; refresh if it hasn&apos;t yet.</p> : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {card ? (
          <section aria-label="Site plan" className="rounded-2xl bg-surface p-4">
            <SitePlan model={card.model} className="h-auto w-full" />
          </section>
        ) : null}
        <section aria-label="Download" className="flex flex-col gap-5 rounded-2xl bg-surface p-5">
          {card ? (
            <div className="flex flex-col gap-2 text-sm">
              {card.summary.map((s) => <p key={s} className="text-ink">{s}</p>)}
              <ul className="flex flex-col gap-1.5">
                {card.findings.map((f, i) => (
                  <li key={i} className="flex gap-2">
                    <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${f.level === "pass" ? "bg-pass" : f.level === "fail" ? "bg-fail" : "bg-eng"}`} />
                    <span>
                      <span className={f.level === "fail" ? "text-fail-ink" : "text-ink"}>{f.message}</span>
                      <span className="block text-xs text-ink-3">{f.cite}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {ready && gaps.length ? (
            <p className="rounded-xl bg-sod-tint px-4 py-3 text-sm text-ink">
              The application is missing your {gaps.join(", ")}.{" "}
              <Link href="/settings#company" className="font-semibold text-ink underline">Add {gaps.length > 1 ? "them" : "it"} in Settings</Link>, then download, and {gaps.length > 1 ? "they're" : "it's"} filled in.
            </p>
          ) : null}
          {ready && (row.permit_type === "shed" || row.permit_type === "fence") ? (
            <div className="text-sm">
              <h2 className="font-semibold text-ink">Before you file, you add</h2>
              <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-ink-2">
                {fillByHand(row.permit_type, row.jurisdiction).map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
          ) : null}
          {ready ? (
            <PermitDownload id={id} paid={paid} priceLabel={permitPriceLabel(plan, used)} version={row.updated_at} />
          ) : (
            <p className="text-[15px] text-ink-2">Finish the chat to get the permit package.</p>
          )}
          <Link href={`/permits/${id}`} className="text-sm font-semibold text-ink underline hover:text-ink-2">{ready ? "Open the chat to change something" : "Back to the chat"}</Link>
        </section>
      </div>
    </div>
  );
}
