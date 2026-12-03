import { NextResponse } from "next/server";
import { fillPdf } from "@/lib/forms/fill";
import { fillPlanOf, loadFill } from "@/lib/fill/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The filled form as a PREVIEW: flattened (no fields to copy out) and stamped "PREVIEW, NOT FOR
 * FILING" on every page. Free, so the contractor can check it before paying. Read as the user.
 */
export async function GET(_req: Request, ctx: RouteContext<"/fill/[id]/preview">) {
  const { id } = await ctx.params;
  const supabase = await supabaseServer();
  const fill = await loadFill(supabase, id);
  if (!fill) return new NextResponse("Not found", { status: 404 });
  const { data: company } = await supabase.from("companies").select("name").eq("id", fill.company_id).single();
  try {
    const { blank, plan } = await fillPlanOf(fill, company?.name ?? "");
    const { bytes } = await fillPdf(blank, plan, { preview: true });
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("fill preview failed", e instanceof Error ? e.message : e);
    return new NextResponse("Couldn't build the preview.", { status: 500 });
  }
}
