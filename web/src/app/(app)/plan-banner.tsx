import Link from "next/link";
import { requireCompany } from "@/lib/company";

/** Only when it matters: a failed Contractor Pro payment. Nothing ever locks a company out. */
export async function PlanBanner() {
  const { supabase, companyId } = await requireCompany();
  const { data: c } = await supabase.from("companies").select("plan, plan_status").eq("id", companyId).single();
  const text = c?.plan === "contractor_pro" && c.plan_status === "past_due" ? "Your last Contractor Pro payment didn't go through. Update your card to keep your plan." : null;
  if (!text) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">
      <span>{text}</span>
      <Link href="/billing" className="font-semibold text-brand-deep underline underline-offset-2">Go to billing</Link>
    </div>
  );
}
