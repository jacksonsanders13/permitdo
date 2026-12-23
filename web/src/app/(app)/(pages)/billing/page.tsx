import Link from "next/link";
import { fmtDay } from "@/components/job-status";
import { Notice, Panel, PanelEmpty, PanelHeader } from "@/components/ui/panel";
import { FILING_PRICE, isBillable, kindLabel } from "@/domain/service";
import { requireCompany } from "@/lib/company";
import { companyEntitlements } from "@/lib/plan";
import { loadJobs, paidJobs } from "@/lib/service";
import { stripeConfigured } from "@/lib/stripe";
import { ManageBillingButton } from "./billing-forms";

export const metadata = { title: "Billing" };
export const instant = false;

/** What's been filed and whether it's paid. A company still on the old Contractor Pro plan can manage or cancel it here. */
export default async function BillingPage() {
  const { supabase, companyId, role } = await requireCompany();
  const [jobs, paid, plan, company] = await Promise.all([
    loadJobs(supabase, companyId),
    paidJobs(supabase, companyId),
    companyEntitlements(supabase, companyId),
    supabase.from("companies").select("stripe_customer_id").eq("id", companyId).single<{ stripe_customer_id: string | null }>(),
  ]);
  const filed = jobs.filter((j) => isBillable(j.status));
  const due = filed.filter((j) => !paid.has(j.id));

  return (
    <div className="flex max-w-[820px] flex-col gap-6">
      <div>
        <h1 className="display text-[48px]">Billing</h1>
        <p className="mt-2 max-w-2xl text-ink-2">${FILING_PRICE} for each permit, due once we&apos;ve filed it. The town&apos;s own fee is separate.</p>
      </div>
      {due.length ? <Notice className="text-[15px]">{due.length === 1 ? "1 permit is" : `${due.length} permits are`} waiting on payment, ${due.length * FILING_PRICE} in all</Notice> : null}
      <Panel label="Filed permits">
        <PanelHeader title="Filed permits" />
        {filed.length ? (
          <ul>
            {filed.map((j) => (
              <li key={j.id} className="border-t border-line first:border-t-0">
                <Link href={`/jobs/${j.id}`} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-6 px-5 py-3 hover:bg-ground">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">{j.address}</span>
                    <span className="block text-sm text-ink-2">{kindLabel(j.kind)}{j.filed_at ? `, filed ${fmtDay(j.filed_at)}` : ""}</span>
                  </span>
                  <span className={paid.has(j.id) ? "text-sm text-ink-2" : "text-sm font-semibold text-ink underline"}>{paid.has(j.id) ? "Paid" : `Pay $${FILING_PRICE}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <PanelEmpty>Nothing yet. Permits show up here when we file them.</PanelEmpty>
        )}
      </Panel>
      {plan.pro || company.data?.stripe_customer_id ? (
        <Panel label="Contractor Pro">
          <PanelHeader title={plan.pro ? "Contractor Pro" : "Past invoices"} />
          <div className="flex flex-col items-start gap-4 px-5 pb-5">
            {plan.pro ? <p className="max-w-xl text-[15px] text-ink-2">This is the old plan for permits you make yourself. It doesn&apos;t cover permits we file. You can cancel it anytime.</p> : null}
            {role === "qualifier" && stripeConfigured() ? <ManageBillingButton /> : null}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
