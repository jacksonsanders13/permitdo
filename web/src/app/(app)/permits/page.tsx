import { cookies } from "next/headers";
import { permitPriceLabel } from "@/domain/plans";
import { requireCompany } from "@/lib/company";
import { companyEntitlements, proPermitsThisMonth } from "@/lib/plan";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { PermitChat } from "./chat";
import { PermitList } from "./sidebar";

export const metadata = { title: "Permits" };
export const instant = false;

export default async function PermitsHome() {
  const { supabase, companyId } = await requireCompany();
  const [plan, used, jar] = await Promise.all([companyEntitlements(supabase, companyId), proPermitsThisMonth(supabase, companyId), cookies()]);
  // the prompt typed on the landing page, sent as the first message once
  const first = jar.get(FIRST_PROMPT_COOKIE)?.value;
  return (
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="hidden lg:block"><PermitList supabase={supabase} /></aside>
      <PermitChat requestId={null} messages={[]} paid={false} priceLabel={permitPriceLabel(plan, used)} version="0" firstPrompt={first ? decodeURIComponent(first) : undefined} />
    </div>
  );
}
