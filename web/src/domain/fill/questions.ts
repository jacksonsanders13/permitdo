/**
 * Quick fill's questions and how answers become a filled form. Pure code.
 * - Built-in forms (Miami-Dade, Broward) have a written script whose answers build ApplicationData,
 *   so they work with no AI at all.
 * - Uploaded forms get questions generated once from their fields; each answer maps straight to fields.
 * Answers PermitDo already knows (the company's details, a linked job) are filled in up front and
 * never asked, but stay editable.
 */
import { formFor, OFFICIAL_FORMS, type ApplicationData, type FormFill } from "../forms/application";
import type { AnswerKind } from "./answers";

export interface FillQuestion {
  id: string;
  prompt: string;
  kind: AnswerKind;
  optional?: boolean;
  /** Only ask when another answer equals this value. */
  askIf?: { id: string; equals: string };
  /** Uploaded forms: the PDF fields this answer fills. `onValue` sets a checkbox when the answer matches. */
  fields?: { name: string; type: "text" | "check" | "choice"; onValue?: string }[];
}

export interface Answer {
  value: string | null; // null = skipped (left blank on purpose)
  source: "said" | "typed" | "profile" | "job";
}
export type Answers = Record<string, Answer>;

// ---------------------------------------------------------------- built-in script

const q = (id: string, prompt: string, kind: AnswerKind, extra: Partial<FillQuestion> = {}): FillQuestion => ({ id, prompt, kind, ...extra });

/** The questions behind the Miami-Dade and Broward applications (see domain/forms/application.ts). */
export const BUILTIN_SCRIPT: FillQuestion[] = [
  q("job.street", "What's the job address? Just the street.", "text"),
  q("job.city", "What city is it in?", "text"),
  q("job.zip", "And the ZIP code?", "zip"),
  q("job.folio", "What's the folio number from the tax bill? Say skip if you don't have it.", "text", { optional: true }),
  q("owner.name", "Who owns the property?", "text"),
  q("owner.phone", "What's the owner's phone number?", "phone", { optional: true }),
  q("owner.email", "The owner's email? Say skip if you don't have it.", "email", { optional: true }),
  q("owner.sameAddress", "Does the owner get mail at the job address?", "yesno"),
  q("owner.street", "What's the owner's mailing street address?", "text", { askIf: { id: "owner.sameAddress", equals: "no" } }),
  q("owner.city", "Mailing city?", "text", { askIf: { id: "owner.sameAddress", equals: "no" } }),
  q("owner.state", "Mailing state?", "state", { askIf: { id: "owner.sameAddress", equals: "no" } }),
  q("owner.zip", "Mailing ZIP code?", "zip", { askIf: { id: "owner.sameAddress", equals: "no" } }),
  q("work.windows", "How many windows are you replacing?", "count"),
  q("work.doors", "How many doors?", "count"),
  q("work.totalSqft", "What's the total square footage of all the windows and doors?", "number"),
  q("work.value", "What's the job worth, from the contract?", "money"),
  q("work.approvals", "Which product approval numbers are you using? Like NOA 24-0312.05.", "list"),
  q("contractor.qualifierName", "What's the license holder's full name, as on the license?", "text"),
  q("contractor.licenseNumber", "What's the contractor license number?", "text"),
  q("contractor.street", "What's your company's street address?", "text"),
  q("contractor.city", "Company city?", "text"),
  q("contractor.state", "Company state?", "state"),
  q("contractor.zip", "Company ZIP code?", "zip"),
  q("contractor.phone", "Your office phone number?", "phone"),
  q("contractor.email", "Your office email? Say skip to leave it off.", "email", { optional: true }),
];

/** What PermitDo already knows, as answers keyed like the script. */
export interface KnownFacts {
  company: { name: string; address_line: string | null; city: string | null; state: string | null; zip: string | null; phone: string | null; email: string | null; qualifier_name: string | null };
  licenseNumber: string | null;
  job?: {
    address_line: string; city: string; zip: string; folio: string | null; owner_name: string | null; owner_phone: string | null; owner_email: string | null;
    owner_mailing_address: string | null; owner_mailing_city: string | null; owner_mailing_state: string | null; owner_mailing_zip: string | null;
    contract_value_cents: number | null; windows: number; doors: number; totalSqft: number; approvals: string[];
  };
}

export function prefill(known: KnownFacts): Answers {
  const a: Answers = {};
  const set = (id: string, v: string | number | null | undefined, source: Answer["source"]) => {
    if (v !== null && v !== undefined && String(v).trim() !== "") a[id] = { value: String(v), source };
  };
  const c = known.company;
  set("contractor.qualifierName", c.qualifier_name, "profile");
  set("contractor.licenseNumber", known.licenseNumber, "profile");
  set("contractor.street", c.address_line, "profile");
  set("contractor.city", c.city, "profile");
  set("contractor.state", c.state, "profile");
  set("contractor.zip", c.zip, "profile");
  set("contractor.phone", c.phone, "profile");
  if (c.email) set("contractor.email", c.email, "profile");
  const j = known.job;
  if (j) {
    set("job.street", j.address_line, "job");
    set("job.city", j.city, "job");
    set("job.zip", j.zip, "job");
    set("job.folio", j.folio, "job");
    set("owner.name", j.owner_name, "job");
    set("owner.phone", j.owner_phone, "job");
    set("owner.email", j.owner_email, "job");
    if (j.owner_name) a["owner.sameAddress"] = { value: j.owner_mailing_address ? "no" : "yes", source: "job" };
    set("owner.street", j.owner_mailing_address, "job");
    set("owner.city", j.owner_mailing_city, "job");
    set("owner.state", j.owner_mailing_state, "job");
    set("owner.zip", j.owner_mailing_zip, "job");
    if (j.windows + j.doors > 0) {
      set("work.windows", j.windows, "job");
      set("work.doors", j.doors, "job");
      set("work.totalSqft", j.totalSqft, "job");
    }
    if (j.contract_value_cents !== null) set("work.value", (j.contract_value_cents / 100).toFixed(2), "job");
    if (j.approvals.length) set("work.approvals", j.approvals.join(", "), "job");
  }
  return a;
}

// ---------------------------------------------------------------- the conversation

/** Questions that apply given the answers so far (follow-ups only when their condition holds). */
export const activeQuestions = (qs: FillQuestion[], a: Answers) => qs.filter((x) => !x.askIf || a[x.askIf.id]?.value === x.askIf.equals);

/** The next question nobody has answered or skipped yet, or null when the form is done. */
export function nextQuestion(qs: FillQuestion[], a: Answers): FillQuestion | null {
  return activeQuestions(qs, a).find((x) => !(x.id in a)) ?? null;
}

export function progress(qs: FillQuestion[], a: Answers) {
  const active = activeQuestions(qs, a);
  return { done: active.filter((x) => x.id in a).length, total: active.length };
}

// ---------------------------------------------------------------- answers → filled form

const val = (a: Answers, id: string) => a[id]?.value ?? null;
const num = (a: Answers, id: string) => {
  const v = val(a, id);
  return v === null ? 0 : Number(v.replace(/,/g, "")) || 0;
};

/** Built-in script answers as the structured data the department form mappings take. */
export function applicationDataFrom(a: Answers, jurisdictionCode: string, companyName: string): ApplicationData {
  const windows = num(a, "work.windows");
  const doors = num(a, "work.doors");
  const totalSqft = num(a, "work.totalSqft");
  const approvals = (val(a, "work.approvals") ?? "").split(/\s*(?:,|;| and )\s*/i).map((s) => s.trim()).filter(Boolean);
  const what = [windows ? `${windows} window${windows === 1 ? "" : "s"}` : "", doors ? `${doors} door${doors === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
  const money = val(a, "work.value");
  const same = val(a, "owner.sameAddress") !== "no";
  return {
    jurisdictionCode,
    job: { street: val(a, "job.street") ?? "", city: val(a, "job.city") ?? "", zip: val(a, "job.zip") ?? "", folio: val(a, "job.folio") },
    owner: {
      name: val(a, "owner.name"),
      phone: val(a, "owner.phone"),
      email: val(a, "owner.email"),
      street: same ? null : val(a, "owner.street"),
      city: same ? null : val(a, "owner.city"),
      state: same ? null : val(a, "owner.state"),
      zip: same ? null : val(a, "owner.zip"),
    },
    contractor: {
      company: companyName,
      street: val(a, "contractor.street"),
      city: val(a, "contractor.city"),
      state: val(a, "contractor.state"),
      zip: val(a, "contractor.zip"),
      phone: val(a, "contractor.phone"),
      email: val(a, "contractor.email"),
      qualifierName: val(a, "contractor.qualifierName"),
      licenseNumber: val(a, "contractor.licenseNumber"),
    },
    work: {
      description: `${what ? `Replace ${what}` : "Window and door replacement"}${totalSqft ? ` (${totalSqft} sq ft)` : ""}${approvals.length ? `, per product approvals ${approvals.join(", ")}` : ""}`,
      valueCents: money === null ? null : Math.round(Number(money.replace(/,/g, "")) * 100),
      totalSqft,
      windows,
      doors,
      approvals,
    },
  };
}

/** Uploaded forms: each answer goes into the PDF fields its question names. */
export function uploadFillPlan(qs: FillQuestion[], a: Answers, choiceOptions: Record<string, string[]>): FormFill {
  const plan: FormFill = { text: {}, select: {}, check: [], byHand: [] };
  for (const x of activeQuestions(qs, a)) {
    const v = val(a, x.id);
    if (v === null) {
      plan.byHand.push(x.prompt.replace(/\?.*$/, "?"));
      continue;
    }
    for (const f of x.fields ?? []) {
      if (f.type === "text") plan.text[f.name] = v;
      else if (f.type === "check") {
        const want = (f.onValue ?? "yes").toLowerCase();
        if (v.toLowerCase() === want) plan.check.push(f.name);
      } else {
        const opts = choiceOptions[f.name] ?? [];
        const match = opts.find((o) => o.toLowerCase() === v.toLowerCase()) ?? opts.find((o) => o.toLowerCase().includes(v.toLowerCase()) || v.toLowerCase().includes(o.toLowerCase()));
        if (match) plan.select[f.name] = match;
      }
    }
  }
  return plan;
}

export const builtinForms = () => OFFICIAL_FORMS.map((f) => ({ id: f.id, title: f.title, jurisdictions: f.jurisdictions }));
export { formFor };
