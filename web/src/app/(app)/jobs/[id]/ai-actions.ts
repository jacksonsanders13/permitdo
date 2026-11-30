"use server";

import { revalidatePath } from "next/cache";
import { done, failed, type ActionState } from "@/lib/action-state";
import { aiConfigured, aiErrorMessage, AI_MODEL } from "@/lib/ai/client";
import { extractDocument, PROMPT_VERSION, type Extraction } from "@/lib/ai/extract";
import { requireCompany } from "@/lib/company";
import { approvalFields, configFields, openingFields } from "@/lib/fact-input";
import { describeError, errorCode } from "@/lib/messages";
import { companyEntitlements } from "@/lib/plan";
import { claimAiCall } from "@/lib/ai/usage";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Prev = ActionState;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const val = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** One proposed fact (an approval, a rating row or an opening) and the fields that make it. */
function proposals(x: Extraction) {
  const out: { table: "product_approvals" | "approval_configs" | "openings"; key: string; page: number | null; quote: string | null; fields: Record<string, string | null> }[] = [];
  for (const a of x.approvals) {
    out.push({
      table: "product_approvals",
      key: `approval:${a.source}:${a.number}`,
      page: a.page,
      quote: a.quote,
      fields: { source: a.source, number: a.number, revision: val(a.revision), manufacturer: val(a.manufacturer), product_name: val(a.product_name), expires_on: val(a.expires_on), hvhz_approved: val(a.hvhz_approved), code_edition_year: val(a.code_edition_year) },
    });
  }
  for (const r of x.rows) {
    out.push({
      table: "approval_configs",
      key: `row:${r.approval_number}:${r.label}`.slice(0, 300),
      page: r.page,
      quote: r.quote,
      fields: { approval_number: r.approval_number, label: r.label, max_width_in: val(r.max_width_in), max_height_in: val(r.max_height_in), rated_pos_psf: val(r.rated_pos_psf), rated_neg_psf: val(r.rated_neg_psf), mullion_covered: val(r.mullion_covered) },
    });
  }
  for (const o of x.openings) {
    out.push({
      table: "openings",
      key: `opening:${o.mark.toUpperCase()}`,
      page: o.page,
      quote: o.quote,
      fields: { mark: o.mark.toUpperCase(), opening_type: val(o.opening_type), width: val(o.width_text), height: val(o.height_text), unit_count: val(o.unit_count), required_pos_psf: val(o.required_pos_psf), required_neg_psf: val(o.required_neg_psf) },
    });
  }
  return out;
}

/**
 * AI reads one uploaded document and proposes facts (spec C3). Nothing becomes a fact here: proposals
 * are stored as extracted fields, and a person confirms or corrects each one on the job page (C4).
 */
export async function readDocument(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const documentId = str(f, "document_id");
  const { supabase, companyId } = await requireCompany();
  if (!aiConfigured()) return failed(describeError("AI_NOT_CONFIGURED")!);
  if (!(await companyEntitlements(supabase, companyId)).ai) return failed(describeError("PLAN_FEATURE")!);

  const { data: doc } = await supabase.from("documents").select("id, kind, storage_path, file_name").eq("id", documentId).eq("job_id", jobId).maybeSingle();
  if (!doc) return failed(describeError("NOT_FOUND")!);
  const { data: blob, error: dlErr } = await supabase.storage.from("job-files").download(doc.storage_path);
  if (dlErr || !blob) return failed("Couldn't open the document. Try again.");
  const ext = doc.storage_path.split(".").pop();
  const mime = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : ext === "jpg" ? "image/jpeg" : null;
  if (!mime) return failed("AI reading works on PDFs, JPGs and PNGs. Enter this one by hand.");
  if (!(await claimAiCall(companyId, "read_document"))) return failed(describeError("AI_DAILY_LIMIT")!);

  let extraction: Extraction;
  try {
    // One retry if the answer doesn't fit the schema (spec §3.4), then hand it to a person.
    try {
      extraction = await extractDocument({ bytes: new Uint8Array(await blob.arrayBuffer()), mime, kind: doc.kind, fileName: doc.file_name ?? "document" });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== "AI_UNPARSEABLE") throw e;
      extraction = await extractDocument({ bytes: new Uint8Array(await blob.arrayBuffer()), mime, kind: doc.kind, fileName: doc.file_name ?? "document" });
    }
  } catch (e) {
    console.error("extraction failed", { documentId, error: e instanceof Error ? e.message : String(e) });
    return failed(aiErrorMessage(e));
  }
  const items = proposals(extraction);
  if (!items.length) return failed(extraction.unreadable_reason ? `The AI couldn't read it: ${extraction.unreadable_reason}` : "The AI didn't find any approvals, rating rows or openings in that file.");

  const rows = items.flatMap((it) =>
    Object.entries(it.fields).map(([field, value]) => ({
      company_id: companyId,
      job_id: jobId,
      document_id: documentId,
      target_table: it.table,
      target_key: it.key,
      field,
      proposed_value: value,
      page: it.page,
      quote: it.quote?.slice(0, 500) ?? null,
      model: AI_MODEL,
      prompt_version: PROMPT_VERSION,
    })),
  );
  // AI proposals are written by the server only (members can decide on them, never create them).
  const { error } = await supabaseAdmin().from("extracted_fields").upsert(rows, { onConflict: "document_id,prompt_version,target_key,field", ignoreDuplicates: true });
  if (error) return failed("Couldn't save what the AI read. Try again.");
  revalidatePath(`/jobs/${jobId}`);
  const counts = [
    extraction.approvals.length && `${extraction.approvals.length} approval${extraction.approvals.length === 1 ? "" : "s"}`,
    extraction.rows.length && `${extraction.rows.length} rating row${extraction.rows.length === 1 ? "" : "s"}`,
    extraction.openings.length && `${extraction.openings.length} opening${extraction.openings.length === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return done(`Read ${counts.join(", ")}. Check each one against the document, then add it to the job.`);
}

/**
 * A person confirms one proposed item, correcting any field first. Each field is recorded as
 * confirmed or corrected (with who and when), then the fact is created AS THE USER, through the
 * same validation as manual entry. Only now does it count.
 */
export async function confirmProposal(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const documentId = str(f, "document_id");
  const key = str(f, "target_key");
  const { supabase, companyId } = await requireCompany();
  const { data: fields } = await supabase
    .from("extracted_fields")
    .select("id, target_table, field, proposed_value, status")
    .eq("job_id", jobId)
    .eq("document_id", documentId)
    .eq("target_key", key)
    .eq("status", "proposed");
  if (!fields?.length) return failed("That was already decided. Refresh the page.");
  const table = fields[0].target_table as "product_approvals" | "approval_configs" | "openings";

  // Final values: what the person submitted (prefilled with the proposal).
  const finals = Object.fromEntries(fields.map((x) => [x.field, f.has(x.field) ? str(f, x.field) : (x.proposed_value ?? "")]));
  const get = (k: string) => finals[k];
  let values: Record<string, unknown>;
  if (table === "product_approvals") {
    const p = approvalFields(get);
    if (p.error) return failed(p.error);
    values = p.values!;
  } else if (table === "approval_configs") {
    const p = configFields(get);
    if (p.error) return failed(p.error);
    const { data: approval } = await supabase.from("product_approvals").select("id").eq("job_id", jobId).eq("number", finals.approval_number).limit(1).maybeSingle();
    if (!approval) return failed(`Add approval ${finals.approval_number} to the job first, then add its rows.`);
    values = { ...p.values!, product_approval_id: approval.id };
  } else {
    const p = openingFields(get);
    if (p.error) return failed(p.error);
    values = p.values!;
  }

  const { error: insErr } = await supabase.from(table).insert({ company_id: companyId, job_id: jobId, ...values });
  if (insErr) return failed(insErr.code === "23505" ? "That's already on the job." : (describeError(errorCode(insErr)) ?? "Couldn't add it to the job."));

  for (const x of fields) {
    const final = finals[x.field] ?? "";
    const same = (x.proposed_value ?? "") === final;
    await supabase.from("extracted_fields").update(same ? { status: "confirmed" } : { status: "corrected", final_value: final }).eq("id", x.id);
  }
  revalidatePath(`/jobs/${jobId}`);
  return done("Added to the job");
}

export async function rejectProposal(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase
    .from("extracted_fields")
    .update({ status: "rejected" })
    .eq("job_id", jobId)
    .eq("document_id", str(f, "document_id"))
    .eq("target_key", str(f, "target_key"))
    .eq("status", "proposed");
  if (error) return failed("Couldn't dismiss it. Try again.");
  revalidatePath(`/jobs/${jobId}`);
  return done("Dismissed");
}
