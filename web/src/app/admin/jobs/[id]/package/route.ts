import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import type { RequestRow } from "@/lib/nc/engine";
import { renderRequestPackage } from "@/lib/nc/package";
import { packageInput } from "@/lib/nc/requests";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * The finished package for the person filing it. The database logs it first and refuses anyone who
 * isn't a verified admin; only then is the server key used, for this one job.
 */
export async function GET(_req: Request, ctx: RouteContext<"/admin/jobs/[id]/package">) {
  const { id } = await ctx.params;
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("admin_record", { p_action: "opened_package", p_job: id });
  if (error) return new NextResponse("Not found", { status: 404 });
  const db = supabaseAdmin();
  const { data: job } = await db.from("service_jobs").select("company_id, request_id").eq("id", id).maybeSingle<{ company_id: string; request_id: string | null }>();
  if (!job?.request_id) return new NextResponse("Not found", { status: 404 });
  const { data: row } = await db.from("permit_requests").select("*").eq("id", job.request_id).eq("company_id", job.company_id).maybeSingle<RequestRow>();
  const input = row ? await packageInput(db, row) : null;
  if (!input) return new NextResponse("It isn't finished yet.", { status: 409 });
  const bytes = await renderRequestPackage(input);
  return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" } });
}
