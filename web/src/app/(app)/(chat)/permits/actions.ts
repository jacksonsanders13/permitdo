"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { requireCompany } from "@/lib/company";
import { z } from "zod";
import { step, type RequestRow } from "@/lib/nc/engine";
import { companyGaps, fillByHand } from "@/lib/nc/package";
import { loadCompanyInfo, loadRequest } from "@/lib/nc/requests";
import { unlockPermit } from "@/lib/permits";
import { companyHasPaid, FREE_OPEN_PERMITS } from "@/lib/plan";
import { allowedAll } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** "a, b and c" */
const listWords = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

/**
 * One chat message. With no `requestId` it starts a new permit request. The request is read AS THE
 * USER (row-level security proves it's theirs); the server writes the result.
 */
// Server action arguments arrive from the network, whatever the TypeScript types say.
const MessageInput = z.object({
  requestId: z.string().uuid().nullish(),
  text: z.string().max(5000),
  via: z.enum(["said", "typed"]),
});

/** A long conversation is a sign of a script, not a contractor; one permit never needs this many. */
const MAX_MESSAGES = 300;

export async function sendPermitMessage(raw: { requestId?: string | null; text: string; via: "said" | "typed" }): Promise<Result<{ id: string }>> {
  const parsed = MessageInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "That message couldn't be sent. Try again." };
  const input = parsed.data;
  const text = input.text.trim().slice(0, 1000);
  if (!text) return { ok: false, message: "Type or say something first." };
  const { supabase, companyId, userId } = await requireCompany();
  // Each message can look up an address in the county's maps and read it with AI: a person types
  // a few a minute; a script would hammer both.
  if (!(await allowedAll([[`chat:user:${userId}`, 60, 20], [`chat:company:${companyId}`, 86400, 600]]))) {
    return { ok: false, message: "That's a lot of messages at once. Wait a minute, then try again." };
  }
  const admin = supabaseAdmin();

  let row: RequestRow;
  if (input.requestId) {
    const existing = await loadRequest(supabase, input.requestId);
    if (!existing) return { ok: false, message: "That permit wasn't found." };
    if (existing.messages.length >= MAX_MESSAGES) return { ok: false, message: "This chat is full. Start a new permit from Permits in the menu." };
    row = existing;
  } else {
    // Before a company has paid for anything, only a few permits can be going at once. The database
    // counts and starts the permit in one step, so simultaneous clicks can't get past the limit.
    const freeLimit = (await companyHasPaid(supabase, companyId)) ? null : FREE_OPEN_PERMITS;
    const { data: id, error: startError } = await admin.rpc("start_permit_request", { p_company: companyId, p_user: userId, p_free_limit: freeLimit });
    if (startError) return { ok: false, message: "Couldn't start a new permit. Try again." };
    if (!id) return { ok: false, message: `You have ${FREE_OPEN_PERMITS} permits going. Download one of them, or switch to Contractor Pro under Billing, to start more.` };
    const { data, error } = await admin.from("permit_requests").select("*").eq("id", id).eq("company_id", companyId).single<RequestRow>();
    if (error || !data) return { ok: false, message: "Couldn't start a new permit. Try again." };
    row = data;
    // the landing page's prompt has now been used
    (await cookies()).delete(FIRST_PROMPT_COOKIE);
  }

  let next: RequestRow;
  try {
    next = await step(row, text, input.via);
  } catch (e) {
    console.error("permit chat step failed", e instanceof Error ? e.message : e);
    return { ok: false, message: "Something went wrong reading that. Try saying it another way." };
  }
  // Just finished: say what's left for the contractor, so nothing about the paperwork is a surprise.
  // Anything missing from Settings first (the PDF is built at download, so it fills in once added),
  // then what only they can add.
  if (next.status === "ready" && row.status !== "ready" && (next.permit_type === "shed" || next.permit_type === "fence")) {
    const gaps = companyGaps(await loadCompanyInfo(supabase, companyId));
    const settings = gaps.length
      ? `The package needs your ${listWords(gaps)}. Add ${gaps.length > 1 ? "them" : "it"} in Settings (Company and Contractor license) before you download, and ${gaps.length > 1 ? "they're" : "it's"} filled in.\n\n`
      : "";
    const steps = fillByHand(next.permit_type, next.jurisdiction).map((s) => `- ${s}`).join("\n");
    next.messages = [
      ...next.messages,
      { id: randomUUID(), role: "assistant", at: new Date().toISOString(), text: `${settings}Before you file, you'll add a few things PermitDo can't know:\n${steps}` },
    ];
  }
  const { error } = await admin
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
    .eq("company_id", companyId);
  if (error) return { ok: false, message: "Couldn't save that. Try again." };
  revalidatePath("/permits");
  revalidatePath(`/permits/${row.id}`);
  return { ok: true, id: row.id };
}

/**
 * Delete a chat from history. Bought permits are records of what was filed, so they stay; anything
 * else can go (which also frees a slot under the free plan's limit on permits going at once).
 */
export async function deleteChat(id: string): Promise<Result> {
  const { supabase, companyId } = await requireCompany();
  const row = await loadRequest(supabase, id);
  if (!row) return { ok: false, message: "That chat wasn't found." };
  const { count } = await supabase.from("permit_charges").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("subject_type", "request").eq("subject_id", id);
  if (count) return { ok: false, message: "Bought permits stay, as a record of what was filed." };
  const { error } = await supabaseAdmin().from("permit_requests").delete().eq("id", id).eq("company_id", companyId);
  if (error) return { ok: false, message: "Couldn't delete that chat. Try again." };
  revalidatePath("/chats");
  revalidatePath("/plans");
  revalidatePath("/permits");
  return { ok: true };
}

/** Unlock the finished package: one of Contractor Pro's permits, or a $39 checkout. */
export async function unlockRequest(id: string): Promise<Result<{ url: string }>> {
  const { supabase, companyId } = await requireCompany();
  const row = await loadRequest(supabase, id);
  if (!row) return { ok: false, message: "That permit wasn't found." };
  if (row.status !== "ready") return { ok: false, message: "Finish the permit first." };
  const { data: me } = await supabase.auth.getUser();
  const r = await unlockPermit({ companyId, subject: { type: "request", id }, returnPath: `/plans/${id}`, email: me.user?.email });
  if (r.kind === "unavailable") return { ok: false, message: r.message };
  revalidatePath(`/plans/${id}`);
  revalidatePath("/plans");
  return { ok: true, url: r.kind === "checkout" ? r.url : `/permits/${id}/pdf` };
}
