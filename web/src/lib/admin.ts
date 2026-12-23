import "server-only";
import { notFound, redirect } from "next/navigation";
import type { JobStatus } from "@/domain/service";
import type { RequestRow } from "@/lib/nc/engine";
import type { Authorization, ServiceEvent, ServiceJob, ServiceMessage } from "@/lib/service";
import { supabaseServer } from "@/lib/supabase/server";

/*
 * The PermitDo side. Every admin read and write goes through a database function that checks, itself,
 * that this login is on the admin list and passed a second factor in the last 12 hours, so a mistake on
 * a page here can't show anyone else's data. These helpers only decide which page to show.
 *
 * To everyone who isn't on the list, /admin doesn't exist (a plain "not found").
 */

/** On the admin list, second step or not. For the page that does the second step. */
export async function requireListedAdmin() {
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login?next=/admin");
  const { data, error } = await supabase.rpc("admin_access");
  const access = data as { listed: boolean; verified: boolean } | null;
  if (error || !access?.listed) notFound();
  return { supabase, userId: claims.claims.sub as string, verified: access.verified === true };
}

/** On the list and through the second step. */
export async function requireAdmin() {
  const s = await requireListedAdmin();
  if (!s.verified) redirect("/admin/verify");
  return s;
}

export interface AdminJobRow {
  id: string;
  kind: string;
  address: string;
  status: JobStatus;
  jurisdiction: string | null;
  permit_number: string | null;
  inspection_on: string | null;
  created_at: string;
  updated_at: string;
  company_id: string;
  company_name: string;
  authorized: boolean;
  paid: boolean;
  last_author: "contractor" | "permitdo" | null;
}

export interface AdminJob {
  job: ServiceJob;
  company: { id: string; name: string; address_line: string | null; city: string | null; state: string | null; zip: string | null; phone: string | null; email: string | null; qualifier_name: string | null };
  license: { number: string; license_type: string; expires_on: string } | null;
  authorization: Authorization | null;
  paid: boolean;
  messages: ServiceMessage[];
  notes: { id: number; body: string; created_at: string }[];
  events: ServiceEvent[];
  request: RequestRow | null;
}

export interface AdminCustomer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  qualifier_name: string | null;
  trades: string[];
  created_at: string;
  authorized_at: string | null;
  has_license: boolean;
  open_jobs: number;
  all_jobs: number;
  paid_jobs: number;
}

export interface AdminLogRow {
  id: number;
  action: string;
  detail: { from?: Record<string, unknown>; to?: Record<string, unknown> };
  created_at: string;
  job_id: string | null;
  admin_email: string | null;
  company_name: string | null;
  address: string | null;
}
