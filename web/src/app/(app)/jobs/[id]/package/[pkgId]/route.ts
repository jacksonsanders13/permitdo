import { NextResponse } from "next/server";
import { renderPackagePdf } from "@/domain/package/pdf";
import type { PackageRow } from "@/lib/lifecycle";
import { permitPaid } from "@/lib/permits";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The package as a PDF, rendered from its frozen snapshot. Read AS THE USER: row-level security
 * decides who can see it. Drafts and voided versions print with a clear "do not file" banner.
 */
export async function GET(_req: Request, ctx: RouteContext<"/jobs/[id]/package/[pkgId]">) {
  const { id, pkgId } = await ctx.params;
  const supabase = await supabaseServer();
  const { data: pkg } = await supabase.from("package_versions").select("*").eq("id", pkgId).eq("job_id", id).maybeSingle<PackageRow & { company_id: string }>();
  if (!pkg) return new NextResponse("Not found", { status: 404 });
  // The approved package is the permit: it downloads once paid for. Drafts and voided ones stay free (they say DO NOT FILE).
  if (pkg.status === "approved" && !(await permitPaid(supabase, { type: "job", id }))) return new NextResponse("Unlock this permit on the job page first.", { status: 402 });

  let approvedByName: string | null = null;
  if (pkg.approved_by) {
    const { data: members } = await supabase.rpc("company_members", { p_company: pkg.company_id });
    approvedByName = (members as { user_id: string; email: string }[] | null)?.find((m) => m.user_id === pkg.approved_by)?.email ?? null;
  }
  const bytes = await renderPackagePdf(pkg.snapshot, {
    versionNo: pkg.version_no,
    status: pkg.status,
    approvedAt: pkg.approved_at,
    approvedByName,
    contentSha256: pkg.content_sha256,
  });
  const name = `permit-package-v${pkg.version_no}-${pkg.snapshot.job.address.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`;
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
