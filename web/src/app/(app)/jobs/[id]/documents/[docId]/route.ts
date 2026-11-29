import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Opens a job document through a 60-second signed link. The document row is read AS THE USER, so
 * row-level security decides access; the link itself is short-lived and never stored.
 * ?download=1 saves the file under its original name instead of opening it.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/jobs/[id]/documents/[docId]">) {
  const { id, docId } = await ctx.params;
  const supabase = await supabaseServer();
  const { data: doc } = await supabase.from("documents").select("storage_path, file_name").eq("id", docId).eq("job_id", id).maybeSingle();
  if (!doc) return new NextResponse("Not found", { status: 404 });
  const download = req.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage
    .from("job-files")
    .createSignedUrl(doc.storage_path, 60, download ? { download: doc.file_name ?? true } : undefined);
  if (error || !data) return new NextResponse("Couldn't open the document", { status: 502 });
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
