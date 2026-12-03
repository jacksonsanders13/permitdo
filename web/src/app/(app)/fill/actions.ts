"use server";

import { revalidatePath } from "next/cache";
import { parseAnswer } from "@/domain/fill/answers";
import { nextQuestion, prefill, type Answers } from "@/domain/fill/questions";
import { OFFICIAL_FORMS } from "@/domain/forms/application";
import { aiErrorMessage } from "@/lib/ai/client";
import { claimAiCall } from "@/lib/ai/usage";
import { requireCompany } from "@/lib/company";
import { knownFacts, loadFill, questionsOf } from "@/lib/fill/server";
import { PREFILL_KEYS, questionsFromForm, readFormFields, type PrefillKey } from "@/lib/fill/upload";
import { unlockPermit } from "@/lib/permits";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

/** Start filling one of the departments' own forms, optionally from a job (its facts are filled in). */
export async function startBuiltinFill(input: { formId: string; jobId?: string | null }): Promise<Result<{ id: string }>> {
  const form = OFFICIAL_FORMS.find((f) => f.id === input.formId);
  if (!form) return { ok: false, message: "Pick a form." };
  const { supabase, companyId, userId } = await requireCompany();
  if (input.jobId) {
    const { data: job } = await supabase.from("jobs").select("id").eq("id", input.jobId).maybeSingle();
    if (!job) return { ok: false, message: "That job wasn't found." };
  }
  const answers = prefill(await knownFacts(supabase, companyId, input.jobId ?? null));
  const { data, error } = await supabaseAdmin()
    .from("form_fills")
    .insert({ company_id: companyId, job_id: input.jobId ?? null, created_by: userId, form_kind: "builtin", form_id: form.id, title: form.title, answers })
    .select("id")
    .single();
  if (error) return { ok: false, message: "Couldn't start the form. Try again." };
  revalidatePath("/fill");
  return { ok: true, id: data.id };
}

/**
 * Start filling an uploaded form. The browser has already put the PDF in storage under the company's
 * folder; here the server reads its fields and writes the questions (with AI when it's set up).
 */
export async function startUploadFill(input: { path: string; fileName: string }): Promise<Result<{ id: string }>> {
  const { supabase, companyId, userId } = await requireCompany();
  if (!input.path.startsWith(`${companyId}/fills/`) || !/\.pdf$/i.test(input.path)) return { ok: false, message: "Upload the form as a PDF." };
  const { data: blob, error: dlErr } = await supabase.storage.from("job-files").download(input.path);
  if (dlErr || !blob) return { ok: false, message: "Couldn't open the upload. Try again." };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return { ok: false, message: "That file isn't a PDF." };

  let fields;
  try {
    fields = await readFormFields(bytes);
  } catch {
    return { ok: false, message: "Couldn't read that PDF. If it's password protected, upload an unlocked copy." };
  }
  if (!fields.length) return { ok: false, message: "This PDF has no fill-in boxes, so it can't be filled in here yet. Ask the department for the fillable version, or use the Miami-Dade or Broward form." };

  let generated;
  try {
    if (!(await claimAiCall(companyId, "read_document"))) return { ok: false, message: "You've reached today's AI limit. It resets at midnight." };
    generated = await questionsFromForm(bytes, fields, input.fileName);
  } catch (e) {
    console.error("form questions failed", e instanceof Error ? e.message : e);
    return { ok: false, message: aiErrorMessage(e) };
  }
  if (!generated.questions.length) return { ok: false, message: "Couldn't find anything to fill in on this form." };

  // Answers the company profile already gives (name, address, license...) are filled in, not asked.
  const known = await knownFacts(supabase, companyId, null);
  const fromProfile: Record<PrefillKey, string | null> = {
    company_name: known.company.name,
    company_street: known.company.address_line,
    company_city: known.company.city,
    company_state: known.company.state,
    company_zip: known.company.zip,
    company_phone: known.company.phone,
    company_email: known.company.email,
    qualifier_name: known.company.qualifier_name,
    license_number: known.licenseNumber,
  };
  const answers: Answers = {};
  for (const q of generated.questions) {
    const v = q.prefill && PREFILL_KEYS.includes(q.prefill) ? fromProfile[q.prefill] : null;
    if (v) answers[q.id] = { value: v, source: "profile" };
  }
  const { data, error } = await supabaseAdmin()
    .from("form_fills")
    .insert({ company_id: companyId, created_by: userId, form_kind: "upload", storage_path: input.path, file_name: input.fileName.slice(0, 200), title: generated.title || input.fileName, questions: generated.questions, answers })
    .select("id")
    .single();
  if (error) return { ok: false, message: "Couldn't start the form. Try again." };
  revalidatePath("/fill");
  return { ok: true, id: data.id };
}

/**
 * Record one answer (new or changed). Code reads the words; if it can't make sense of them it says
 * why and nothing is saved. Returns what it understood, for the read-back, and the next question.
 */
export async function answerQuestion(input: { fillId: string; questionId: string; raw: string; via: "said" | "typed" }): Promise<Result<{ readBack: string | null; next: { id: string; prompt: string } | null }>> {
  const { supabase } = await requireCompany();
  const fill = await loadFill(supabase, input.fillId);
  if (!fill) return { ok: false, message: "That form wasn't found." };
  const qs = questionsOf(fill);
  const q = qs.find((x) => x.id === input.questionId);
  if (!q) return { ok: false, message: "That question isn't on this form." };
  const parsed = parseAnswer(q.kind, input.raw.slice(0, 500), q.optional);
  if (!parsed.ok) return { ok: false, message: parsed.reason };

  const answers: Answers = { ...fill.answers, [q.id]: { value: "skipped" in parsed ? null : parsed.value, source: input.via } };
  // A changed yes/no can switch follow-up questions on or off; drop answers to ones no longer asked.
  for (const x of qs) if (x.askIf && answers[x.askIf.id]?.value !== x.askIf.equals) delete answers[x.id];
  const next = nextQuestion(qs, answers);
  const { error } = await supabaseAdmin()
    .from("form_fills")
    .update({ answers, status: next ? "asking" : "ready", updated_at: new Date().toISOString() })
    .eq("id", fill.id)
    .eq("company_id", fill.company_id);
  if (error) return { ok: false, message: "Couldn't save that. Try again." };
  revalidatePath(`/fill/${fill.id}`);
  return { ok: true, readBack: "skipped" in parsed ? null : parsed.readBack, next: next ? { id: next.id, prompt: next.prompt } : null };
}

/** Unlock the finished PDF: one of Contractor Pro's permits, or a $39 checkout. */
export async function unlockFill(fillId: string): Promise<Result<{ url: string }>> {
  const { supabase, companyId } = await requireCompany();
  const fill = await loadFill(supabase, fillId);
  if (!fill) return { ok: false, message: "That form wasn't found." };
  if (fill.status !== "ready") return { ok: false, message: "Answer the remaining questions first." };
  const { data: me } = await supabase.auth.getUser();
  const r = await unlockPermit({ companyId, subject: { type: "fill", id: fill.id }, returnPath: `/fill/${fill.id}`, email: me.user?.email });
  if (r.kind === "unavailable") return { ok: false, message: r.message };
  revalidatePath(`/fill/${fill.id}`);
  return { ok: true, url: r.kind === "checkout" ? r.url : `/fill/${fill.id}/pdf` };
}
