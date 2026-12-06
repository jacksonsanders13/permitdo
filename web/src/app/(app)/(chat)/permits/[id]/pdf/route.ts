import { NextResponse } from "next/server";
import { loadRequest, packageInput } from "@/lib/nc/requests";
import { renderRequestPackage } from "@/lib/nc/package";
import { permitPaid } from "@/lib/permits";
import { supabaseServer } from "@/lib/supabase/server";

/** The finished package, editable form and all. Only once paid for; free to download again after. */
export async function GET(_req: Request, ctx: RouteContext<"/permits/[id]/pdf">) {
  const { id } = await ctx.params;
  const supabase = await supabaseServer();
  const row = await loadRequest(supabase, id);
  if (!row) return new NextResponse("Not found", { status: 404 });
  if (!(await permitPaid(supabase, { type: "request", id }))) return new NextResponse("Unlock this permit first.", { status: 402 });
  const input = await packageInput(supabase, row);
  if (!input) return new NextResponse("Finish the permit first.", { status: 409 });
  const bytes = await renderRequestPackage(input);
  const name = `${row.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "permit"}.pdf`;
  return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" } });
}
