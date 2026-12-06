import { NextResponse } from "next/server";
import { loadRequest, packageInput } from "@/lib/nc/requests";
import { renderRequestPackage } from "@/lib/nc/package";
import { supabaseServer } from "@/lib/supabase/server";

/** The finished package as a PREVIEW: every page stamped, the form flattened. Free. Read as the user. */
export async function GET(_req: Request, ctx: RouteContext<"/permits/[id]/preview">) {
  const { id } = await ctx.params;
  const supabase = await supabaseServer();
  const row = await loadRequest(supabase, id);
  if (!row) return new NextResponse("Not found", { status: 404 });
  const input = await packageInput(supabase, row);
  if (!input) return new NextResponse("Finish the permit first.", { status: 409 });
  const bytes = await renderRequestPackage(input, { preview: true });
  return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" } });
}
