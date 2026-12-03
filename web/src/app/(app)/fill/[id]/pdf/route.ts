import { NextResponse } from "next/server";
import { fillPdf } from "@/lib/forms/fill";
import { fillPlanOf, loadFill } from "@/lib/fill/server";
import { permitPaid } from "@/lib/permits";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The finished, editable PDF. Only once this permit is paid for (a Contractor Pro permit or a $39
 * checkout); after that it can be downloaded again any time for free. Read as the user.
 */
export async function GET(_req: Request, ctx: RouteContext<"/fill/[id]/pdf">) {
  const { id } = await ctx.params;
  const supabase = await supabaseServer();
  const fill = await loadFill(supabase, id);
  if (!fill) return new NextResponse("Not found", { status: 404 });
  if (fill.status !== "ready") return new NextResponse("Answer the remaining questions first.", { status: 409 });
  if (!(await permitPaid(supabase, { type: "fill", id: fill.id }))) return new NextResponse("Unlock this permit first.", { status: 402 });
  const { data: company } = await supabase.from("companies").select("name").eq("id", fill.company_id).single();
  const { blank, plan } = await fillPlanOf(fill, company?.name ?? "");
  const { bytes, skipped } = await fillPdf(blank, plan);
  if (skipped.length) console.warn(JSON.stringify({ event: "fill_fields_missing", fill: fill.id, skipped }));
  const name = `${fill.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "permit"}.pdf`;
  return new NextResponse(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" },
  });
}
