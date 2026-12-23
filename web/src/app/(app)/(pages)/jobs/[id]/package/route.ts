import { NextResponse } from "next/server";
import { requireCompany } from "@/lib/company";
import { renderRequestPackage } from "@/lib/nc/package";
import { packageInput } from "@/lib/nc/requests";
import { loadJob } from "@/lib/service";

/** The plans PermitDo prepared for a job, once it's paid for. Read as the user. */
export async function GET(_req: Request, ctx: RouteContext<"/jobs/[id]/package">) {
  const { id } = await ctx.params;
  const { supabase, companyId } = await requireCompany();
  const found = await loadJob(supabase, companyId, id);
  if (!found?.request) return new NextResponse("Not found", { status: 404 });
  if (!found.paid) return new NextResponse("This opens once the permit is paid for.", { status: 402 });
  const input = await packageInput(supabase, found.request);
  if (!input) return new NextResponse("Not found", { status: 404 });
  const bytes = await renderRequestPackage(input);
  return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="permit-plans.pdf"', "Cache-Control": "private, no-store" } });
}
