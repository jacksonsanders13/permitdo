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

  let summary: string;
  if (plan.pro) {
    summary = `You're on Contractor Pro. ${used} of ${PRO_MONTHLY_PERMITS} permits used this month${used >= PRO_MONTHLY_PERMITS ? `, so extra ones are $${PERMIT_PRICE} each until the 1st` : ""}.`;
    if (status === "past_due") summary += " Your last payment didn't go through; update your card to keep your plan.";
  } else if (canceledPro) {
    summary = `Your Contractor Pro plan has ended, so permits are $${PERMIT_PRICE} each. Your jobs and permits stay available.`;
  } else {
    summary = `You're paying as you go: $${PERMIT_PRICE} for each permit you download. Filling in forms and checking jobs is free.`;
  }

  return (
    <div className="flex max-w-[1100px] flex-col gap-6">
      <div>
        <h1 className="display text-[40px]">Billing</h1>
        <p className="mt-2 max-w-2xl text-ink-2">{summary}</p>
      </div>
      {checkout === "success" ? <Notice>Thanks. Your plan updates here within a minute.</Notice> : null}
      {checkout === "canceled" ? <Notice>Checkout was canceled. Nothing was charged.</Notice> : null}
      {!stripeConfigured() ? <Notice>Online billing isn&apos;t switched on yet. Contact PermitDo to start a plan.</Notice> : null}
      {!isQualifier ? <Notice>Only the license holder manages billing</Notice> : null}

      <div className="py-3">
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
      <p className="text-xs text-ink-2">
        Prices in US dollars. A permit is one finished download: a filled form, or a job&apos;s approved package. Downloading the same one again is free. Contractor Pro is billed monthly and can be canceled anytime; it runs to the end of the month you paid for.
      </p>

      {isQualifier && company.data?.stripe_customer_id && stripeConfigured() ? (
        <div>
          <ManageBillingButton />
        </div>
      ) : null}
    </div>
  );
}
