import Link from "next/link";
import { PlanCards } from "@/components/plan-cards";
import { Notice } from "@/components/ui/panel";
import { PERMIT_PRICE, PLANS, PRO_MONTHLY_PERMITS } from "@/domain/plans";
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

  let summary: string;
  if (plan.pro) {
    summary = `You're on Contractor Pro, $${PLANS.find((p) => p.id === "contractor_pro")?.priceMonthly} a month.`;
    if (used >= PRO_MONTHLY_PERMITS) summary += ` You've used this month's ${PRO_MONTHLY_PERMITS} permits, so extra ones are $${PERMIT_PRICE} each until the 1st.`;
    if (status === "past_due") summary += " Your last payment didn't go through. Update your card to keep your plan.";
  } else if (canceledPro) {
    summary = `Your Contractor Pro plan has ended, so permits are $${PERMIT_PRICE} each. Your permits stay available.`;
  } else {
    summary = `You're paying as you go: $${PERMIT_PRICE} for each permit you download. Describing jobs and the previews are free.`;
  }
  const manage = isQualifier && company.data?.stripe_customer_id && stripeConfigured();

  return (
    <div className="flex max-w-[820px] flex-col gap-6">
      <h1 className="display text-[40px]">Billing</h1>

      <div className="-mt-3 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-ink-2">
          {summary}{" "}
          <Link href="/usage" className="font-semibold text-brand-deep underline-offset-2 hover:underline">See your usage</Link>
        </p>
        {manage ? <ManageBillingButton /> : null}
      </div>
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

    </div>
  );
}
