import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planModel } from "@/domain/nc/drawing";
import { analyzeLot } from "@/domain/nc/lot";
import { planFence } from "@/domain/nc/placement";
import { checkShed, shedPermit } from "@/domain/nc/raleigh";
import type { RequestRow } from "./engine";
import type { PackageInput } from "./package";

export async function loadRequest(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("permit_requests").select("*").eq("id", id).maybeSingle<RequestRow & { created_at: string; updated_at: string }>();
  return data;
}

/** Everything the package PDF needs, recomputed from the saved lot and answers (code, not stored output). */
export async function packageInput(supabase: SupabaseClient, row: RequestRow): Promise<PackageInput | null> {
  if (row.status !== "ready" || !row.lot || !row.parcel) return null;
  const [company, license] = await Promise.all([
    supabase.from("companies").select("name, address_line, city, state, zip, phone, email, qualifier_name").eq("id", row.company_id).single(),
    supabase.from("licenses").select("number").eq("company_id", row.company_id).order("expires_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const c = company.data!;
  const lot = analyzeLot(row.lot);
  const a = row.state.answers;
  const companyInfo = {
    name: c.name,
    address: [c.address_line, [c.city, c.state, c.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null,
    phone: c.phone,
    email: c.email,
    qualifierName: c.qualifier_name,
    license: license.data?.number ?? null,
  };
  if (row.permit_type === "shed" && row.state.rect) {
    const spec = { width: a.width!, depth: a.depth!, height: a.height! };
    const findings = checkShed(lot, row.state.rect, spec, row.parcel.heatedArea);
    return {
      row,
      plan: planModel(lot, { shed: { rect: row.state.rect, ...spec } }),
      findings,
      summary: [shedPermit(spec).message],
      company: companyInfo,
      spec: { type: "shed", ...spec, valueCents: a.valueCents },
    };
  }
  if (row.permit_type === "fence" && row.state.layout) {
    const f = planFence(lot, row.state.layout, { height: a.height!, style: a.style! });
    const styleLabel = a.style === "chain_link" ? "chain-link" : (a.style ?? "");
    return {
      row,
      plan: planModel(lot, { fence: { segments: f.segments, height: a.height!, styleLabel, length: f.length, streetSegments: f.streetSegments } }),
      findings: f.findings,
      summary: [`About ${f.length} ft of fence, measured along the lot lines`, "Raleigh needs a zoning permit for a new fence"],
      company: companyInfo,
      spec: { type: "fence", height: a.height!, style: styleLabel, length: f.length, valueCents: a.valueCents },
    };
  }
  return null;
}
