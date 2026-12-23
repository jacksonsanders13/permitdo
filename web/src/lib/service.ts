import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanModel } from "@/domain/nc/drawing";
import type { JobStatus } from "@/domain/service";
import type { ChatMessage, RequestRow } from "@/lib/nc/engine";

export interface ServiceJob {
  id: string;
  company_id: string;
  created_by: string | null;
  kind: string;
  address: string;
  description: string;
  status: JobStatus;
  jurisdiction: string | null;
  permit_number: string | null;
  town_fee_cents: number | null;
  inspection_on: string | null;
  filed_at: string | null;
  approved_at: string | null;
  request_id: string | null;
  created_at: string;
  updated_at: string;
}
export interface ServiceMessage { id: number; author: "contractor" | "permitdo"; body: string; created_at: string }
export interface ServiceEvent { id: number; status: JobStatus; created_at: string }

/** The company's jobs, newest activity first. Read AS THE USER. */
export async function loadJobs(supabase: SupabaseClient, companyId: string) {
  const { data, error } = await supabase.from("service_jobs").select("*").eq("company_id", companyId).order("updated_at", { ascending: false }).limit(300);
  if (error) throw new Error(`Loading jobs failed: ${error.message}`);
  return data as ServiceJob[];
}

/** One job with its messages, history and prep. Read AS THE USER; null when it isn't theirs. */
export async function loadJob(supabase: SupabaseClient, companyId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: job } = await supabase.from("service_jobs").select("*").eq("company_id", companyId).eq("id", id).maybeSingle<ServiceJob>();
  if (!job) return null;
  const [messages, events, request, charge] = await Promise.all([
    supabase.from("service_messages").select("id, author, body, created_at").eq("job_id", id).order("id"),
    supabase.from("service_events").select("id, status, created_at").eq("job_id", id).order("id"),
    job.request_id ? supabase.from("permit_requests").select("*").eq("id", job.request_id).maybeSingle<RequestRow>() : Promise.resolve({ data: null }),
    supabase.from("permit_charges").select("id").eq("subject_type", "service").eq("subject_id", id).maybeSingle(),
  ]);
  return { job, messages: (messages.data ?? []) as ServiceMessage[], events: (events.data ?? []) as ServiceEvent[], request: request.data, paid: !!charge.data };
}

/** Jobs already paid for, by id. */
export async function paidJobs(supabase: SupabaseClient, companyId: string): Promise<Set<string>> {
  const { data } = await supabase.from("permit_charges").select("subject_id").eq("company_id", companyId).eq("subject_type", "service");
  return new Set((data ?? []).map((r) => r.subject_id as string));
}

export interface Authorization { signed_name: string; signed_at: string; statement: string }
/** The permission to file that's in force, if any. */
export async function liveAuthorization(supabase: SupabaseClient, companyId: string): Promise<Authorization | null> {
  const { data } = await supabase.from("filing_authorizations").select("signed_name, signed_at, statement").eq("company_id", companyId).is("revoked_at", null).maybeSingle<Authorization>();
  return data;
}

/** The plan drawn last in the prep, with what was checked on it. */
export function latestPlan(request: Pick<RequestRow, "messages"> | null) {
  const card = [...(request?.messages ?? [])].reverse().find((m: ChatMessage) => m.card?.kind === "plan")?.card;
  if (!card || card.kind !== "plan") return null;
  return { model: card.model as PlanModel, findings: card.findings };
}
