/**
 * Filling the building departments' own permit application PDFs (their fillable fields).
 * Pure: which value goes in which field, decided from the package snapshot. PermitDo never signs,
 * notarizes or files: signature, notary and office-use fields are always left empty, and anything
 * PermitDo doesn't know is listed under `byHand` for the contractor to complete.
 */

export interface ApplicationData {
  jurisdictionCode: string;
  job: { street: string; city: string; zip: string; folio: string | null };
  owner: { name: string | null; phone: string | null; email: string | null; street: string | null; city: string | null; state: string | null; zip: string | null };
  contractor: { company: string; street: string | null; city: string | null; state: string | null; zip: string | null; phone: string | null; email: string | null; qualifierName: string | null; licenseNumber: string | null };
  work: { description: string; valueCents: number | null; totalSqft: number; windows: number; doors: number; approvals?: string[] };
}

export interface FormFill {
  text: Record<string, string>;
  /** option-list / dropdown field → option value */
  select: Record<string, string>;
  check: string[];
  /** What the contractor still fills in by hand, in the form's own words. */
  byHand: string[];
}

export interface OfficialForm {
  id: string;
  title: string;
  /** Jurisdiction codes this form is used for. */
  jurisdictions: string[];
  /** File under web/forms. */
  file: string;
  /** As printed on the form. */
  revision: string;
  /** Where the blank form came from, so the owner can check for a newer revision. */
  source: string;
  fill(d: ApplicationData): FormFill;
}

const money = (cents: number | null) => (cents == null ? "" : `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const v = (s: string | null | undefined) => (s ?? "").trim();
/** Splits text into lines of at most `max` characters at word breaks. */
export function splitLines(s: string, max: number, lines: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > max && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  if (out.length > lines) return [...out.slice(0, lines - 1), out.slice(lines - 1).join(" ")];
  return out;
}
/** Only non-empty values, so a blank never overwrites what the contractor typed into a saved copy. */
const only = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, x]) => x.trim() !== ""));
const missing = (pairs: [string, string | null | undefined][]) => pairs.filter(([, x]) => !v(x)).map(([label]) => label);

/** Owner mailing address: as entered, or the job address when none was entered. */
function ownerMail(d: ApplicationData) {
  return d.owner.street
    ? { street: v(d.owner.street), city: v(d.owner.city), state: v(d.owner.state) || "FL", zip: v(d.owner.zip) }
    : { street: d.job.street, city: d.job.city, state: "FL", zip: d.job.zip };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/**
 * Miami-Dade's two description lines are short (about 30 and 50 characters at a readable size),
 * so the description is written for them: counts first, then area and approval numbers.
 */
export function miamiDadeWorkLines(d: ApplicationData): [string, string] {
  const { windows, doors, totalSqft } = d.work;
  const what = [windows ? plural(windows, "window") : "", doors ? plural(doors, "door") : ""].filter(Boolean).join(" and ");
  const line1 = what ? `Replace ${what}` : "Window and door replacement";
  const approvals = d.work.approvals ?? [];
  const withNumbers = `${totalSqft} sq ft per ${approvals.join(", ")}`;
  const line2 = approvals.length && withNumbers.length <= 52 ? withNumbers : `${totalSqft} sq ft per attached product approvals`;
  return [line1, line2];
}

export const MIAMI_DADE_BUILDING_PERMIT: OfficialForm = {
  id: "miami-dade-building-permit",
  title: "Miami-Dade County Permit Application (123_01-52)",
  jurisdictions: ["miami-dade-unincorporated"],
  file: "miami-dade-building-permit-123_01-52-rev-2025-09.pdf",
  revision: "123_01-52, revised 9/25",
  source: "https://www.miamidade.gov/resources/economy/permits/documents/building-permit.pdf",
  fill(d) {
    const m = ownerMail(d);
    const [w1, w2] = miamiDadeWorkLines(d);
    const state = (s: string | null) => (s && /^[A-Z]{2}$/.test(s) ? s : "");
    return {
      text: only({
        "Job Address": `${d.job.street}, ${d.job.city} FL ${d.job.zip}`,
        Folio: v(d.job.folio),
        "Contractor Name": d.contractor.company,
        "Qualifier Name": v(d.contractor.qualifierName),
        "Address: Contractor Information": v(d.contractor.street),
        "City: Contractor Information": v(d.contractor.city),
        "Zip: Contractor Information": v(d.contractor.zip),
        "Description of Work, line 1": w1,
        "Description of Work, line 2": w2,
        "Sq. Ft": d.work.totalSqft ? String(d.work.totalSqft) : "",
        "Value of Works": money(d.work.valueCents),
        // Category 82: WINDOWS (residential or commercial), per the category list on the form's back page.
        "Building Category Text Field": "82",
        Owner: v(d.owner.name),
        "Address: Property Owner's Information": m.street,
        "City: Property Owner's Information": m.city,
        "Zip: Property Owner's Information": m.zip,
        "Phone: Property Owner's Information": v(d.owner.phone),
        "Print: Signature of Qualifier": v(d.contractor.qualifierName),
      }),
      select: only({ "State: Contractor Information": state(d.contractor.state), "State: Property Owner's Information": state(m.state) }),
      check: ["Building Category"],
      byHand: [
        ...missing([
          ["Folio", d.job.folio],
          ["Owner", d.owner.name],
          ["Owner's phone", d.owner.phone],
          ["Qualifier name", d.contractor.qualifierName],
          ["Contractor address", d.contractor.street],
          ["Value of work", d.work.valueCents == null ? null : "x"],
        ]),
        "Contractor No. and the last four digits of the Qualifier No.",
        "Lot, Block, Subdivision and PB-pg (or metes and bounds), from the Property Appraiser",
        "Current use of property",
        "Type of improvement box, if the department asks for one on a window permit",
        "Master permit number, if this is a subsidiary permit",
        "Signatures of the owner (or agent) and the qualifier, each notarized",
        "Page 2 (fee payer) and, for jobs over $2,500, the Notice of Commencement pages",
      ],
    };
  },
};

export const BROWARD_UNIFORM_APPLICATION: OfficialForm = {
  id: "broward-uniform-building-permit",
  title: "Broward County Uniform Building Permit Application",
  jurisdictions: ["broward-unincorporated"],
  file: "broward-uniform-building-permit-rev-2026-01-08.pdf",
  revision: "revised 01-08-2026, effective 03-09-2026",
  source: "Broward County Board of Rules and Appeals countywide form (copy published by the City of Pompano Beach)",
  fill(d) {
    const m = ownerMail(d);
    return {
      text: only({
        // The job address row repeats on page 2; both pages share these fields.
        "9-74": d.job.street,
        "11-76": d.job.city,
        "12": v(d.job.folio),
        "16": money(d.work.valueCents),
        "22": d.work.description,
        "33": v(d.owner.name),
        "34": v(d.owner.phone),
        "35": v(d.owner.email),
        "36": m.street,
        "37": m.city,
        "38": m.state,
        "39": m.zip,
        "40": d.contractor.company,
        "41": v(d.contractor.phone),
        "42": v(d.contractor.email),
        "43": v(d.contractor.street),
        "44": v(d.contractor.city),
        "45": v(d.contractor.state),
        "46": v(d.contractor.zip),
        "47": v(d.contractor.qualifierName),
        "49": v(d.contractor.licenseNumber),
        "97": v(d.contractor.qualifierName),
      }),
      select: {},
      check: ["1"], // Select One Trade: Building
      byHand: [
        ...missing([
          ["Tax Folio No.", d.job.folio],
          ["Property Owner", d.owner.name],
          ["Owner's phone", d.owner.phone],
          ["Qualifier's Name", d.contractor.qualifierName],
          ["Company Address", d.contractor.street],
          ["Job Value", d.work.valueCents == null ? null : "x"],
        ]),
        "Application Date, and Unit if the job has one",
        "Private Provider questions (YES or NO, both)",
        "Flood Zone, BFE and Floor Area, if the department asks for them on a window permit",
        "Building Use, Construction Type, Occupancy Group, Present Use and Proposed Use",
        "Type of work box (New, Alteration, Repair, ...)",
        "Legal Description",
        "Fee simple titleholder and mortgage lender, if any",
        "Signatures of the owner (or agent) and the qualifier, each notarized",
      ],
    };
  },
};

export const OFFICIAL_FORMS: OfficialForm[] = [MIAMI_DADE_BUILDING_PERMIT, BROWARD_UNIFORM_APPLICATION];
export const formFor = (jurisdictionCode: string) => OFFICIAL_FORMS.find((f) => f.jurisdictions.includes(jurisdictionCode)) ?? null;
