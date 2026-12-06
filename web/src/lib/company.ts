import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

/** The signed-in user's company. Sends them to onboarding if they don't have one yet. */
export async function requireCompany() {
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const { data } = await supabase
    .from("members")
    .select("id, role, company_id, companies(name)")
    .eq("user_id", claims.claims.sub)
    .eq("status", "active")
    .order("created_at")
    .limit(1)
    .maybeSingle<{ id: string; role: "qualifier" | "staff"; company_id: string; companies: { name: string } | null }>();
  if (!data) redirect("/onboarding");
  return { supabase, userId: claims.claims.sub as string, memberId: data.id, role: data.role, companyId: data.company_id, companyName: data.companies?.name ?? "" };
}
