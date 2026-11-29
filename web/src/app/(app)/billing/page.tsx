import { PlanCards } from "@/components/plan-cards";
import { Notice } from "@/components/ui/panel";
import { requireCompany } from "@/lib/company";
import { companyEntitlements, jobsThisMonth } from "@/lib/plan";
import { stripeConfigured } from "@/lib/stripe";
import { ChoosePlanButton, ManageBillingButton } from "./billing-forms";

export const metadata = { title: "Billing" };
export const instant = false;

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const { checkout } = await searchParams;
  const { supabase, companyId, role } = await requireCompany();
  const [plan, used, company] = await Promise.all([
    companyEntitlements(supabase, companyId),
    jobsThisMonth(supabase, companyId),
    supabase.from("companies").select("plan, plan_status, stripe_customer_id").eq("id", companyId).single(),
  ]);
  const isQualifier = role === "qualifier";
  const paid = company.data?.plan && company.data.plan !== "trial" ? company.data.plan : null;

  return (
    <div className="flex max-w-[1100px] flex-col gap-6">
      <div>
        <h1 className="display text-[40px] tracking-[-0.02em]">Billing</h1>
        <p className="mt-2 text-ink-2">
          {plan.isTrial
            ? plan.active
              ? `You're on a free trial of Pro, ${plan.trialDaysLeft} day${plan.trialDaysLeft === 1 ? "" : "s"} left.`
              : "Your free trial has ended. Choose a plan to start new jobs. Your existing jobs stay available."
            : `You're on ${plan.plan.name}${company.data?.plan_status === "past_due" ? ". Your last payment didn't go through; update your card to keep your plan." : company.data?.plan_status === "canceled" ? ", which has ended. Choose a plan to start new jobs." : "."}`}
          {plan.jobsPerMonth !== null ? ` ${used} of ${plan.jobsPerMonth} new jobs used this month.` : ""}
        </p>
      </div>
      {checkout === "success" ? <Notice>Thanks. Your plan updates here within a minute.</Notice> : null}
      {checkout === "canceled" ? <Notice>Checkout was canceled. Nothing was charged.</Notice> : null}
      {!stripeConfigured() ? <Notice>Online billing isn&apos;t switched on yet. Contact PermitDo to start a plan.</Notice> : null}
      {!isQualifier ? <Notice>Only the license holder manages billing</Notice> : null}

      <div className="py-3">
        <PlanCards
          current={paid && company.data?.plan_status !== "canceled" ? (paid as "starter" | "pro" | "business") : null}
          action={(p) =>
            isQualifier && stripeConfigured() ? (
              <ChoosePlanButton plan={p.id} label={paid ? `Switch to ${p.name}` : `Choose ${p.name}`} primary={!!p.highlight} />
            ) : (
              <span className="text-sm text-ink-2">${p.priceMonthly} a month</span>
            )
          }
        />
      </div>
      <p className="text-xs text-ink-2">Prices in US dollars, billed monthly. Cancel anytime from the billing page; your plan runs to the end of the month you paid for. Changing plans is prorated by Stripe.</p>

      {isQualifier && company.data?.stripe_customer_id && stripeConfigured() ? (
        <div>
          <ManageBillingButton />
        </div>
      ) : null}
    </div>
  );
}
