import { NextResponse } from "next/server";
import { formFor } from "@/domain/forms/application";
import { fillOfficialForm } from "@/lib/forms/fill";
import type { PackageRow } from "@/lib/lifecycle";
import { permitPaid } from "@/lib/permits";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The building department's own application PDF, pre-filled from an APPROVED package's frozen
 * snapshot (read as the user; row-level security decides access). Only approved packages: this is
 * the form that gets signed and filed, so it must match what the license holder approved.
 * Fields stay editable; signatures and notary blocks are left for the people who sign.
 */
export async function GET(_req: Request, ctx: RouteContext<"/jobs/[id]/package/[pkgId]/application">) {
  const { id, pkgId } = await ctx.params;
  const supabase = await supabaseServer();
  const { data: pkg } = await supabase.from("package_versions").select("*").eq("id", pkgId).eq("job_id", id).maybeSingle<PackageRow>();
  if (!pkg) return new NextResponse("Not found", { status: 404 });
  if (pkg.status !== "approved") return new NextResponse("The license holder has to approve this package before its application can be filled in.", { status: 409 });
  if (!(await permitPaid(supabase, { type: "job", id }))) return new NextResponse("Unlock this permit on the job page first.", { status: 402 });
  const data = pkg.snapshot.applicationData;
  if (!data) return new NextResponse("This package was built before PermitDo could fill in applications. Build and approve a new version.", { status: 409 });
  const form = formFor(data.jurisdictionCode);
  if (!form) return new NextResponse("This building department takes applications online only, so there is no form to fill in. Use the application field sheet in the package.", { status: 404 });

  const { bytes, skipped } = await fillOfficialForm(form, data);
  if (skipped.length) console.warn(JSON.stringify({ event: "form_fields_missing", form: form.id, skipped }));
  const name = `${form.id}-${pkg.snapshot.job.address.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`;
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
