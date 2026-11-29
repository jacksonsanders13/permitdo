import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface DocumentRow {
  id: string;
  kind: string;
  file_name: string | null;
  byte_size: number | null;
  page_count: number | null;
  sha256: string;
  created_at: string;
}
export interface EngineerItemRow {
  id: string;
  opening_id: string;
  rule_id: string;
  status: "open" | "document_attached" | "resolved";
  document_id: string | null;
  acknowledged_at: string | null;
}
export interface PackageRow {
  id: string;
  version_no: number;
  status: "draft" | "approved" | "voided";
  check_run_id: string;
  facts_hash: string;
  content_sha256: string;
  snapshot: import("@/domain/package/snapshot").PackageSnapshot;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}
export interface PermitRow {
  id: string;
  city_application_no: string | null;
  permit_no: string | null;
  issued_on: string | null;
}
export interface RoundRow {
  id: string;
  round_no: number;
  package_version_id: string;
  submitted_on: string;
  portal_confirmation: string | null;
}
export interface LetterRow {
  id: string;
  review_round_id: string;
  document_id: string | null;
  received_on: string;
}
export interface CommentRow {
  id: string;
  comment_letter_id: string;
  seq: number;
  discipline: string | null;
  body: string;
}
export interface ReplyRow {
  id: string;
  comment_id: string;
  ai_text: string | null;
  body: string;
  status: "drafted" | "edited" | "approved";
  needs_engineer: boolean;
  engineer_document_id: string | null;
  approved_at: string | null;
}
export interface DeadlineRow {
  id: string;
  kind: string;
  due_on: string;
  starts_on: string;
  status: "scheduled" | "reminded" | "met" | "missed" | "cancelled";
}
export interface AuditRow {
  id: number;
  actor_kind: "user" | "system";
  actor_user_id: string | null;
  action: string;
  subject_table: string | null;
  at: string;
  details: Record<string, unknown>;
}
export interface ExtractedFieldRow {
  id: string;
  document_id: string;
  target_table: "product_approvals" | "approval_configs" | "openings" | "jobs";
  target_key: string;
  field: string;
  proposed_value: string | null;
  page: number | null;
  quote: string | null;
  status: "proposed" | "confirmed" | "corrected" | "rejected";
  final_value: string | null;
  model: string;
  prompt_version: string;
}

/** Everything after the checks: documents, engineer items, packages, the city, deadlines and activity. Read AS THE USER. */
export async function loadLifecycle(supabase: SupabaseClient, jobId: string) {
  const [documents, engineer, packages, permit, deadlines, extracted] = await Promise.all([
    supabase.from("documents").select("id, kind, file_name, byte_size, page_count, sha256, created_at").eq("job_id", jobId).order("created_at", { ascending: false }).returns<DocumentRow[]>(),
    supabase.from("engineer_items").select("id, opening_id, rule_id, status, document_id, acknowledged_at").eq("job_id", jobId).returns<EngineerItemRow[]>(),
    supabase.from("package_versions").select("*").eq("job_id", jobId).order("version_no", { ascending: false }).returns<PackageRow[]>(),
    supabase.from("permits").select("id, city_application_no, permit_no, issued_on").eq("job_id", jobId).maybeSingle<PermitRow>(),
    supabase.from("deadlines").select("id, kind, due_on, starts_on, status").eq("job_id", jobId).order("due_on").returns<DeadlineRow[]>(),
    supabase.from("extracted_fields").select("*").eq("job_id", jobId).order("target_key").returns<ExtractedFieldRow[]>(),
  ]);
  for (const r of [documents, engineer, packages, permit, deadlines, extracted]) {
    if (r.error) throw new Error(`Loading job lifecycle failed: ${r.error.message}`);
  }

  let rounds: RoundRow[] = [];
  let letters: LetterRow[] = [];
  let comments: CommentRow[] = [];
  let replies: ReplyRow[] = [];
  if (permit.data) {
    const r = await supabase.from("review_rounds").select("id, round_no, package_version_id, submitted_on, portal_confirmation").eq("permit_id", permit.data.id).order("round_no").returns<RoundRow[]>();
    if (r.error) throw new Error(`Loading review rounds failed: ${r.error.message}`);
    rounds = r.data ?? [];
    if (rounds.length) {
      const l = await supabase.from("comment_letters").select("id, review_round_id, document_id, received_on").in("review_round_id", rounds.map((x) => x.id)).order("received_on").returns<LetterRow[]>();
      if (l.error) throw new Error(`Loading comment letters failed: ${l.error.message}`);
      letters = l.data ?? [];
    }
    if (letters.length) {
      const c = await supabase.from("comments").select("id, comment_letter_id, seq, discipline, body").in("comment_letter_id", letters.map((x) => x.id)).order("seq").returns<CommentRow[]>();
      if (c.error) throw new Error(`Loading comments failed: ${c.error.message}`);
      comments = c.data ?? [];
    }
    if (comments.length) {
      const rp = await supabase.from("replies").select("id, comment_id, ai_text, body, status, needs_engineer, engineer_document_id, approved_at").in("comment_id", comments.map((x) => x.id)).returns<ReplyRow[]>();
      if (rp.error) throw new Error(`Loading replies failed: ${rp.error.message}`);
      replies = rp.data ?? [];
    }
  }

  // Activity: the job's own audit events, newest first (the audit trigger records job_id, migration 1100).
  const audit = await supabase
    .from("audit_events")
    .select("id, actor_kind, actor_user_id, action, subject_table, at, details")
    .eq("details->>job_id", jobId)
    .order("at", { ascending: false })
    .limit(40)
    .returns<AuditRow[]>();

  return {
    documents: documents.data ?? [],
    engineerItems: engineer.data ?? [],
    packages: packages.data ?? [],
    permit: permit.data ?? null,
    rounds,
    letters,
    comments,
    replies,
    deadlines: deadlines.data ?? [],
    extracted: extracted.data ?? [],
    audit: audit.error ? [] : (audit.data ?? []),
  };
}

export type Lifecycle = Awaited<ReturnType<typeof loadLifecycle>>;
