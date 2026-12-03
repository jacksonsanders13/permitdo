import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OFFICIAL_FORMS, type FormFill } from "@/domain/forms/application";
import { openingTotals } from "@/domain/package/snapshot";
import { applicationDataFrom, BUILTIN_SCRIPT, uploadFillPlan, type Answers, type FillQuestion, type KnownFacts } from "@/domain/fill/questions";
import { loadBlankForm } from "@/lib/forms/fill";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readFormFields } from "./upload";

export interface FillRow {
  id: string;
  company_id: string;
  job_id: string | null;
  form_kind: "builtin" | "upload";
  form_id: string | null;
  storage_path: string | null;
  file_name: string | null;
  title: string;
  questions: FillQuestion[];
  answers: Answers;
  status: "asking" | "ready";
  created_at: string;
  updated_at: string;
}

/** A fill, read AS THE USER (row-level security decides). */
export async function loadFill(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("form_fills").select("*").eq("id", id).maybeSingle<FillRow>();
  return data;
}

/** The questions a fill asks: the written script for built-in forms, the generated ones for uploads. */
export const questionsOf = (f: Pick<FillRow, "form_kind" | "questions">) => (f.form_kind === "builtin" ? BUILTIN_SCRIPT : f.questions);

/** What PermitDo already knows: the company's details and license, and the linked job's facts. */
export async function knownFacts(supabase: SupabaseClient, companyId: string, jobId: string | null): Promise<KnownFacts> {
  const [company, license] = await Promise.all([
    supabase.from("companies").select("name, address_line, city, state, zip, phone, email, qualifier_name").eq("id", companyId).single(),
    supabase.from("licenses").select("number").eq("company_id", companyId).order("expires_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const known: KnownFacts = { company: company.data!, licenseNumber: license.data?.number ?? null };
  if (!jobId) return known;
  const [job, openings, approvals] = await Promise.all([
    supabase.from("jobs").select("address_line, city, zip, folio, owner_name, owner_phone, owner_email, owner_mailing_address, owner_mailing_city, owner_mailing_state, owner_mailing_zip, contract_value_cents").eq("id", jobId).maybeSingle(),
    supabase.from("openings").select("mark, opening_type, width_in, height_in").eq("job_id", jobId),
    supabase.from("product_approvals").select("source, number, revision").eq("job_id", jobId),
  ]);
  if (!job.data) return known;
  const t = openingTotals((openings.data ?? []).map((o) => ({ ...o, id: "", width_text: null, height_text: null, unit_count: 1, required_pos_psf: 0, required_neg_psf: 0, approval_config_id: null })));
  return {
    ...known,
    job: {
      ...job.data,
      windows: t.windows,
      doors: t.doors,
      totalSqft: t.totalSqft,
      approvals: (approvals.data ?? []).map((a) => `${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}`).sort(),
    },
  };
}

/** The blank form and what goes in it, from the fill's answers. */
export async function fillPlanOf(f: FillRow, companyName: string): Promise<{ blank: Uint8Array; plan: FormFill; formTitle: string }> {
  if (f.form_kind === "builtin") {
    const form = OFFICIAL_FORMS.find((x) => x.id === f.form_id);
    if (!form) throw new Error("FORM_GONE");
    const data = applicationDataFrom(f.answers, form.jurisdictions[0], companyName);
    return { blank: await loadBlankForm(form), plan: form.fill(data), formTitle: form.title };
  }
  const { data: blob, error } = await supabaseAdmin().storage.from("job-files").download(f.storage_path!);
  if (error || !blob) throw new Error("FORM_GONE");
  const blank = new Uint8Array(await blob.arrayBuffer());
  const options = Object.fromEntries((await readFormFields(blank)).filter((x) => x.type === "choice").map((x) => [x.name, x.options ?? []]));
  return { blank, plan: uploadFillPlan(f.questions, f.answers, options), formTitle: f.title };
}
