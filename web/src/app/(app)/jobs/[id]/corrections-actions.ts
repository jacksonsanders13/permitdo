"use server";

import { revalidatePath } from "next/cache";
import { done, failed, type ActionState } from "@/lib/action-state";
import { aiConfigured, aiErrorMessage, AI_MODEL } from "@/lib/ai/client";
import { draftReply, REPLY_PROMPT_VERSION, splitCommentLetter } from "@/lib/ai/replies";
import { requireCompany } from "@/lib/company";
import { todayInFlorida } from "@/lib/dates";
import { loadJob } from "@/lib/job";
import { describeError, describeFinding, errorCode } from "@/lib/messages";
import { companyEntitlements } from "@/lib/plan";
import { claimAiCall } from "@/lib/ai/usage";
import { openingResults } from "@/lib/results";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Prev = ActionState;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const fail = (err: { message?: string; code?: string } | null, fallback: string) => failed(describeError(errorCode(err)) ?? fallback);
const refresh = (jobId: string) => revalidatePath(`/jobs/${jobId}`);
const isoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/**
 * Record the city's comment letter for the latest filing (spec C11). The response deadline comes from
 * the letter itself (typed by the person); PermitDo never computes statutory clocks (R3).
 * With AI on, the letter is split into comments and each gets a draft reply to edit and approve.
 */
export async function recordCommentLetter(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const receivedOn = str(f, "received_on") || todayInFlorida();
  const dueOn = str(f, "due_on");
  const documentId = str(f, "document_id") || null;
  if (!isoDate(receivedOn) || receivedOn > todayInFlorida()) return failed("Enter the date the letter came in. It can't be in the future.");
  if (dueOn && (!isoDate(dueOn) || dueOn < receivedOn)) return failed("The response due date has to be on or after the date the letter came in.");
  const { supabase, companyId } = await requireCompany();

  const { data: permit } = await supabase.from("permits").select("id").eq("job_id", jobId).maybeSingle();
  if (!permit) return failed(describeError("JOB_NOT_FILED")!);
  const { data: round } = await supabase.from("review_rounds").select("id").eq("permit_id", permit.id).order("round_no", { ascending: false }).limit(1).maybeSingle();
  if (!round) return failed(describeError("JOB_NOT_FILED")!);

  const { data: letter, error } = await supabase.from("comment_letters").insert({ company_id: companyId, review_round_id: round.id, document_id: documentId, received_on: receivedOn }).select("id").single();
  if (error) return fail(error, "Couldn't record the letter. Try again.");

  // Deadlines are written by the server only. The insert above (as the user) proved membership.
  if (dueOn) {
    const { error: dErr } = await supabaseAdmin()
      .from("deadlines")
      .upsert({ company_id: companyId, job_id: jobId, kind: "comment_response", rule_ref: "comment_letter", starts_on: receivedOn, due_on: dueOn }, { onConflict: "job_id,kind,starts_on" });
    if (dErr) return failed("The letter is recorded, but the deadline didn't save. Add it again.");
  }

  let note = "";
  if (documentId && aiConfigured() && (await companyEntitlements(supabase, companyId)).ai) {
    const r = await splitAndDraft(jobId, letter.id, documentId);
    note = r ? ` ${r}` : "";
  }
  refresh(jobId);
  return done(`Comment letter recorded.${dueOn ? " You'll get reminders before it's due." : ""}${note}`);
}

/** Split the letter with AI and draft a reply per comment. Returns a short note for the toast. */
async function splitAndDraft(jobId: string, letterId: string, documentId: string): Promise<string> {
  const { supabase, companyId } = await requireCompany();
  const { data: doc } = await supabase.from("documents").select("storage_path").eq("id", documentId).maybeSingle();
  if (!doc) return "";
  const { data: blob } = await supabase.storage.from("job-files").download(doc.storage_path);
  if (!blob) return "";
  const ext = doc.storage_path.split(".").pop();
  const mime = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg";
  if (!(await claimAiCall(companyId, "draft_reply"))) return `${describeError("AI_DAILY_LIMIT")} Add the comments by hand.`;
  try {
    const split = await splitCommentLetter({ bytes: new Uint8Array(await blob.arrayBuffer()), mime });
    if (!split.comments.length) return "No comments were found in the letter. Add them by hand.";
    const { error } = await supabase
      .from("comments")
      .insert(split.comments.map((c, i) => ({ company_id: companyId, comment_letter_id: letterId, seq: i + 1, discipline: c.discipline, body: c.body })));
    if (error) return "Couldn't save the comments. Add them by hand.";
    const { drafted, capped } = await draftMissingReplies(jobId, letterId);
    return `Found ${split.comments.length} comment${split.comments.length === 1 ? "" : "s"} and drafted ${drafted} repl${drafted === 1 ? "y" : "ies"} for you to review.${capped ? ` ${describeError("AI_DAILY_LIMIT")}` : ""}`;
  } catch (e) {
    return `The AI couldn't split the letter (${aiErrorMessage(e)}) Add the comments by hand.`;
  }
}

/** The facts an AI reply may cite: confirmed job facts only, one per line. */
async function factLines(jobId: string): Promise<string> {
  const { supabase } = await requireCompany();
  const d = await loadJob(supabase, jobId);
  if (!d) return "";
  const results = openingResults(d);
  const approvalById = new Map(d.approvals.map((a) => [a.id, a]));
  const lines: string[] = [`Job: ${d.job.address_line}, ${d.job.city} FL ${d.job.zip}, ${d.job.jurisdictions?.name ?? ""}`];
  for (const a of d.approvals) {
    lines.push(`Approval ${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}: ${[a.manufacturer, a.product_name].filter(Boolean).join(", ")}; expires ${a.expires_on ?? "not entered"}; HVHZ ${a.hvhz_approved ? "yes" : "no"}; ${a.code_edition_year ? `${a.code_edition_year} FBC` : "code edition not entered"}`);
  }
  for (const c of d.configs) {
    const a = approvalById.get(c.product_approval_id);
    lines.push(`Rating row "${c.label}" of ${a?.number ?? "?"}: up to ${Number(c.max_width_in)} x ${Number(c.max_height_in)} in, rated +${Number(c.rated_pos_psf)}/-${Number(c.rated_neg_psf)} psf, mullions ${c.mullion_covered ? "covered" : "not covered"}`);
  }
  for (const o of d.openings) {
    const c = d.configs.find((x) => x.id === o.approval_config_id);
    lines.push(`Opening ${o.mark}: ${o.opening_type}, ${o.width_text ?? Number(o.width_in)} x ${o.height_text ?? Number(o.height_in)} in, ${o.unit_count} unit(s), required +${Number(o.required_pos_psf)}/-${Number(o.required_neg_psf)} psf, row ${c ? `"${c.label}"` : "none"}, last check ${results[o.id] ?? "not run"}`);
  }
  for (const f of d.findings.filter((x) => x.outcome !== "pass")) lines.push(`Check finding (${f.outcome}): ${describeFinding(f.message_code, f.params)}`);
  const { data: docs } = await supabase.from("documents").select("kind, file_name").eq("job_id", jobId);
  for (const x of docs ?? []) lines.push(`Document on file: ${x.kind}, "${x.file_name ?? "document"}"`);
  return lines.join("\n");
}

async function draftMissingReplies(jobId: string, letterId: string): Promise<{ drafted: number; capped: boolean }> {
  const { supabase, companyId } = await requireCompany();
  const { data: comments } = await supabase.from("comments").select("id, discipline, body").eq("comment_letter_id", letterId).order("seq");
  if (!comments?.length) return { drafted: 0, capped: false };
  const { data: existing } = await supabase.from("replies").select("comment_id").in("comment_id", comments.map((c) => c.id));
  const done = new Set((existing ?? []).map((r) => r.comment_id));
  const facts = await factLines(jobId);
  let n = 0;
  for (const c of comments.filter((x) => !done.has(x.id))) {
    if (!(await claimAiCall(companyId, "draft_reply"))) return { drafted: n, capped: true };
    try {
      const d = await draftReply({ comment: c.body, discipline: c.discipline, facts });
      const body = d.needs_your_input && !/\[/.test(d.reply) ? `${d.reply}\n\n[Add what the reviewer asked for]` : d.reply;
      // Replies are inserted by the server (members edit and approve them, never create AI rows).
      const { error } = await supabaseAdmin()
        .from("replies")
        .insert({ company_id: companyId, comment_id: c.id, ai_text: d.reply, body, needs_engineer: d.needs_engineer, model: AI_MODEL, prompt_version: REPLY_PROMPT_VERSION });
      if (!error) n++;
    } catch (e) {
      console.error("reply draft failed", { commentId: c.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { drafted: n, capped: false };
}

export async function draftReplies(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase, companyId } = await requireCompany();
  if (!aiConfigured()) return failed(describeError("AI_NOT_CONFIGURED")!);
  if (!(await companyEntitlements(supabase, companyId)).ai) return failed(describeError("PLAN_FEATURE")!);
  const { drafted: n, capped } = await draftMissingReplies(jobId, str(f, "letter_id"));
  refresh(jobId);
  if (capped && !n) return failed(describeError("AI_DAILY_LIMIT")!);
  return n ? done(`Drafted ${n} repl${n === 1 ? "y" : "ies"}. Review and edit each one.${capped ? ` ${describeError("AI_DAILY_LIMIT")}` : ""}`) : failed("Nothing new to draft. Every comment already has a reply.");
}

export async function addComment(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const letterId = str(f, "letter_id");
  const body = str(f, "body");
  if (!body) return failed("Type or paste the comment.");
  const { supabase, companyId } = await requireCompany();
  const { data: last } = await supabase.from("comments").select("seq").eq("comment_letter_id", letterId).order("seq", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("comments").insert({ company_id: companyId, comment_letter_id: letterId, seq: (last?.seq ?? 0) + 1, discipline: str(f, "discipline") || null, body });
  if (error) return fail(error, "Couldn't add the comment.");
  refresh(jobId);
  return done("Comment added");
}

/** Save a reply's text. Editing an approved reply sends it back for approval (database trigger). */
export async function saveReply(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const commentId = str(f, "comment_id");
  const body = str(f, "body");
  if (!body) return failed("Write the reply first.");
  const { supabase, companyId } = await requireCompany();
  const { data: existing } = await supabase.from("replies").select("id").eq("comment_id", commentId).maybeSingle();
  if (existing) {
    const { error } = await supabase.from("replies").update({ body }).eq("id", existing.id);
    if (error) return fail(error, "Couldn't save the reply.");
  } else {
    // First reply to a comment: the server creates the row after confirming the comment is visible.
    const { data: c } = await supabase.from("comments").select("id").eq("id", commentId).maybeSingle();
    if (!c) return failed(describeError("NOT_FOUND")!);
    const { error } = await supabaseAdmin().from("replies").insert({ company_id: companyId, comment_id: commentId, body, needs_engineer: f.get("needs_engineer") === "on" });
    if (error) return failed("Couldn't save the reply.");
  }
  refresh(jobId);
  return done("Reply saved");
}

export async function approveReply(_: Prev, f: FormData): Promise<ActionState> {
  const jobId = str(f, "job_id");
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("approve_reply", { p_id: str(f, "reply_id") });
  if (error) return fail(error, "Couldn't approve the reply.");
  refresh(jobId);
  return done("Reply approved");
}

export async function attachReplyEngineerLetter(input: { jobId: string; replyId: string; documentId: string }): Promise<ActionState> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.from("replies").update({ engineer_document_id: input.documentId }).eq("id", input.replyId);
  if (error) return fail(error, "Couldn't attach the letter.");
  refresh(input.jobId);
  return done("Engineer's letter attached");
}
