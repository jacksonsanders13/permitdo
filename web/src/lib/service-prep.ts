import "server-only";
import { canCancel, canPrep, kindLabel } from "@/domain/service";
import { step, type ChatMessage, type RequestRow } from "@/lib/nc/engine";
import type { ServiceJob } from "@/lib/service";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * PermitDo's own work on a fence or shed job: find the lot, check the town's rules, draw the plan. It
 * runs on what the contractor wrote, and when something's missing it asks them, in the job's messages.
 * Everything else (and any lot it can't handle) simply waits for a person.
 *
 * The caller has already proved the job belongs to `companyId`. Never throws: a job that couldn't be
 * prepared is still a job, and someone picks it up from the queue.
 */
export async function prepareJob(input: { companyId: string; userId: string; jobId: string; said?: string }): Promise<void> {
  try {
    // The second try is for two messages arriving together: the loser reads the winner's result first.
    for (let attempt = 0; attempt < 2; attempt++) if (await tryPrepare(input)) return;
  } catch (e) {
    console.error("job prep failed", input.jobId, e instanceof Error ? e.message : e);
  }
}

async function tryPrepare({ companyId, userId, jobId, said }: { companyId: string; userId: string; jobId: string; said?: string }): Promise<boolean> {
  const db = supabaseAdmin();
  const { data: job } = await db.from("service_jobs").select("*").eq("id", jobId).eq("company_id", companyId).maybeSingle<ServiceJob>();
  // Once it's with the town, messages are for a person, never a change to the plan.
  if (!job || !canPrep(job.kind) || !canCancel(job.status)) return true;

  let requestId = job.request_id;
  let text = said ?? "";
  if (!requestId) {
    const { data: id, error } = await db.rpc("start_permit_request", { p_company: companyId, p_user: userId, p_free_limit: null });
    if (error || !id) throw new Error(error?.message ?? "no request");
    requestId = String(id);
    text = [`${kindLabel(job.kind)} at ${job.address}.`, job.description, said].filter(Boolean).join(" ");
  }
  const { data: row } = await db.from("permit_requests").select("*").eq("id", requestId).eq("company_id", companyId).single<RequestRow & { updated_at: string }>();
  if (!row || !text) return true;
  // It's finished, or it gave up on this lot: a person has it now, and answers are to their questions.
  if (row.state.step === "stopped" || row.state.step === "done") return true;

  const before = row.messages.length;
  const next = await step(row, text.slice(0, 1000), "typed");
  const { data: saved, error } = await db
    .from("permit_requests")
    .update({
      title: next.title,
      permit_type: next.permit_type,
      address: next.address,
      jurisdiction: next.jurisdiction,
      parcel: next.parcel,
      lot: next.lot,
      state: next.state,
      messages: next.messages,
      status: next.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("company_id", companyId)
    .eq("updated_at", row.updated_at)
    .select("id");
  if (error) throw new Error(error.message);
  if (!saved?.length) return false;

  const outcome = whatToSay(next, before);
  const { error: linkError } = await db.rpc("save_service_prep", { p_company: companyId, p_job: jobId, p_request: row.id, p_message: outcome.message, p_status: outcome.status });
  if (linkError) throw new Error(linkError.message);
  return true;
}

/** What the contractor hears after a step, and whose move it is. */
export function whatToSay(next: Pick<RequestRow, "state" | "messages">, before: number): { message: string | null; status: "needs_info" | "preparing" } {
  // A lot or town the rules don't cover isn't the contractor's problem: a person takes over.
  if (next.state.step === "stopped") return { message: null, status: "preparing" };
  if (next.state.step === "done") return { message: "Thanks, that's everything we need. We'll check it over and file it.", status: "preparing" };
  const said = next.messages.slice(before).filter((m) => m.role === "assistant").map(spoken).join("\n\n");
  return { message: said || null, status: "needs_info" };
}

/** A message as plain words: choices the old chat showed as buttons are listed. */
const spoken = (m: ChatMessage) => (m.card?.kind === "choices" ? `${m.text}\n${m.card.options.map((o, i) => `${i + 1}. ${o}`).join("\n")}` : m.text);
