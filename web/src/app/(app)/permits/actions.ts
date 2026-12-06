"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { requireCompany } from "@/lib/company";
import { newRequest, step, type RequestRow } from "@/lib/nc/engine";
import { loadRequest } from "@/lib/nc/requests";
import { unlockPermit } from "@/lib/permits";
import { companyHasPaid, FREE_OPEN_PERMITS } from "@/lib/plan";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

/**
 * One chat message. With no `requestId` it starts a new permit request. The request is read AS THE
 * USER (row-level security proves it's theirs); the server writes the result.
 */
export async function sendPermitMessage(input: { requestId?: string | null; text: string; via: "said" | "typed" }): Promise<Result<{ id: string }>> {
  const text = input.text.trim().slice(0, 1000);
  if (!text) return { ok: false, message: "Type or say something first." };
  const { supabase, companyId, userId } = await requireCompany();
  const admin = supabaseAdmin();

  let row: RequestRow;
  if (input.requestId) {
    const existing = await loadRequest(supabase, input.requestId);
    if (!existing) return { ok: false, message: "That permit wasn't found." };
    row = existing;
  } else {
    // Before a company has paid for anything, only a few permits can be going at once.
    if (!(await companyHasPaid(supabase, companyId))) {
      const { count } = await supabase.from("permit_requests").select("id", { count: "exact", head: true }).eq("company_id", companyId).neq("status", "closed");
      if ((count ?? 0) >= FREE_OPEN_PERMITS) {
        return { ok: false, message: `You have ${FREE_OPEN_PERMITS} permits going. Download one of them, or switch to Contractor Pro under Billing, to start more.` };
      }
    }
    const { data, error } = await admin.from("permit_requests").insert({ ...newRequest(companyId), created_by: userId }).select("*").single<RequestRow>();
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
