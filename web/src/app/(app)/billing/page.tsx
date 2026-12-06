import { PlanCards } from "@/components/plan-cards";
import { Notice } from "@/components/ui/panel";
import { PERMIT_PRICE, PRO_MONTHLY_PERMITS } from "@/domain/plans";
import { requireCompany } from "@/lib/company";
import { companyEntitlements, proPermitsThisMonth } from "@/lib/plan";
import { stripeConfigured } from "@/lib/stripe";
import { ChoosePlanButton, ManageBillingButton } from "./billing-forms";

export const metadata = { title: "Billing" };
export const instant = false;

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const { checkout } = await searchParams;
  const { supabase, companyId, role } = await requireCompany();
  const [plan, used, company] = await Promise.all([
    companyEntitlements(supabase, companyId),
    proPermitsThisMonth(supabase, companyId),
    supabase.from("companies").select("plan, plan_status, stripe_customer_id").eq("id", companyId).single(),
  ]);
  const isQualifier = role === "qualifier";
  const status = company.data?.plan_status;
  const canceledPro = company.data?.plan === "contractor_pro" && status === "canceled";

  let summary: string | null = null;
  if (plan.pro) {
    if (used >= PRO_MONTHLY_PERMITS) summary = `Extra permits are $${PERMIT_PRICE} each until the 1st.`;
    if (status === "past_due") summary = `${summary ?? ""} Your last payment didn't go through. Update your card to keep your plan.`.trim();
  } else if (canceledPro) {
    summary = `Your Contractor Pro plan has ended, so permits are $${PERMIT_PRICE} each. Your permits stay available.`;
  } else {
    summary = `You're paying as you go: $${PERMIT_PRICE} for each permit you download. Describing jobs and the previews are free.`;
  }
  const manage = isQualifier && company.data?.stripe_customer_id && stripeConfigured();

  return (
    <div className="flex max-w-[820px] flex-col gap-6">
      <h1 className="display text-[40px]">Billing</h1>

      {/* Contractor Pro: this month's permits are the one number that matters here */}
      {plan.pro ? (
        <section aria-label="This month" className="rounded-2xl bg-surface p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-ink-2">Contractor Pro, this month</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="display num text-[40px] leading-none">{used}</span>
                <span className="text-ink-2">of {PRO_MONTHLY_PERMITS} permits used</span>
              </p>
            </div>
            {manage ? <ManageBillingButton /> : null}
          </div>
          <div className="mt-5 h-2 overflow-hidden rounded-sm bg-ground" role="progressbar" aria-valuemin={0} aria-valuemax={PRO_MONTHLY_PERMITS} aria-valuenow={used} aria-label="Permits used this month">
            <div className="h-full bg-ink" style={{ width: `${Math.min(100, (used / PRO_MONTHLY_PERMITS) * 100)}%` }} />
          </div>
          <p className="mt-3 text-sm text-ink-2">Starts again on the 1st{summary ? `. ${summary}` : ""}</p>
        </section>
      ) : summary ? (
        <p className="-mt-3 max-w-2xl text-ink-2">{summary}</p>
      ) : null}
      {checkout === "success" ? <Notice>Thanks. Your plan updates here within a minute.</Notice> : null}
      {checkout === "canceled" ? <Notice>Checkout was canceled. Nothing was charged.</Notice> : null}
      {!stripeConfigured() ? <Notice>Online billing isn&apos;t switched on yet. Contact PermitDo to start a plan.</Notice> : null}
      {!isQualifier ? <Notice>Only the license holder manages billing</Notice> : null}

      <div>
        <PlanCards
          current={plan.pro ? "contractor_pro" : "payg"}
          action={(p) =>
            p.id === "contractor_pro" && isQualifier && stripeConfigured() ? (
              <ChoosePlanButton plan={p.id} label="Switch to Contractor Pro" primary />
            ) : p.id === "contractor_pro" ? (
              <span className="text-sm text-ink-2">${p.priceMonthly} a month</span>
            ) : (
              <span className="text-sm text-ink-2">Cancel Contractor Pro under Manage billing to go back to this</span>
            )
          }
        />
      </div>
      <p className="max-w-2xl text-xs text-ink-2">
        Prices in US dollars. A permit is one finished download, and downloading the same one again is free. Contractor Pro is billed monthly and can be canceled anytime. It runs to the end of the month you paid for.
      </p>

      {manage && !plan.pro ? (
        <div>
          <ManageBillingButton />
        </div>
      ) : null}
    </div>
  );
}
