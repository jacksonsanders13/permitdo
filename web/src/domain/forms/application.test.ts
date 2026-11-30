import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PDFCheckBox, PDFDocument, PDFOptionList, PDFTextField } from "pdf-lib";
import { BROWARD_UNIFORM_APPLICATION, formFor, MIAMI_DADE_BUILDING_PERMIT, miamiDadeWorkLines, OFFICIAL_FORMS, splitLines, type ApplicationData } from "./application";

const data = (over: Partial<ApplicationData> = {}): ApplicationData => ({
  jurisdictionCode: "miami-dade-unincorporated",
  job: { street: "1420 SW 12th Ave", city: "Miami", zip: "33135", folio: "01-4139-001-0010" },
  owner: { name: "Maria Perez", phone: "(305) 555-0123", email: null, street: null, city: null, state: null, zip: null },
  contractor: { company: "Audit Glass", street: "200 NW 1st St", city: "Miami", state: "FL", zip: "33128", phone: "(305) 555-0199", email: "office@example.com", qualifierName: "Ana Ruiz", licenseNumber: "CGC1599999" },
  work: { description: "Replace 4 windows (85.2 sq ft) and 1 door (40 sq ft) with products listed in the attached product approvals: NOA 24-0312.05", valueCents: 1845000, totalSqft: 125.2, windows: 4, doors: 1 },
  ...over,
});

describe("form mappings against the real blank forms", () => {
  // Every field a mapping writes must exist in the department's PDF with the right type. A newer
  // revision of a form that renames fields fails here instead of silently leaving blanks.
  it.each(OFFICIAL_FORMS.map((f) => [f.id, f] as const))("%s: every mapped field exists", async (_id, form) => {
    const doc = await PDFDocument.load(readFileSync(join(process.cwd(), "forms", form.file)));
    const pdf = doc.getForm();
    const plan = form.fill(data());
    for (const name of Object.keys(plan.text)) expect(pdf.getFieldMaybe(name), name).toBeInstanceOf(PDFTextField);
    for (const name of Object.keys(plan.select)) expect(pdf.getFieldMaybe(name), name).toBeInstanceOf(PDFOptionList);
    for (const name of plan.check) expect(pdf.getFieldMaybe(name), name).toBeInstanceOf(PDFCheckBox);
  });
});

describe("Miami-Dade", () => {
  it("marks category 82, uses the job address for the owner when no mailing address is given", () => {
    const p = MIAMI_DADE_BUILDING_PERMIT.fill(data());
    expect(p.check).toContain("Building Category");
    expect(p.text["Building Category Text Field"]).toBe("82");
    expect(p.text["Address: Property Owner's Information"]).toBe("1420 SW 12th Ave");
    expect(p.select["State: Property Owner's Information"]).toBe("FL");
    expect(p.text["Value of Works"]).toBe("$18,450.00");
    expect(p.text["Sq. Ft"]).toBe("125.2");
  });
  it("never fills signatures, and lists what's missing", () => {
    const p = MIAMI_DADE_BUILDING_PERMIT.fill(data({ owner: { name: null, phone: null, email: null, street: null, city: null, state: null, zip: null } }));
    expect(Object.keys(p.text).some((k) => /^Signature/.test(k))).toBe(false);
    expect(p.text.Owner).toBeUndefined();
    expect(p.byHand).toContain("Owner");
    expect(p.byHand.some((x) => x.includes("notarized"))).toBe(true);
  });
});

describe("Miami-Dade description lines", () => {
  it("fits counts on line 1 and area plus approval numbers on line 2", () => {
    expect(miamiDadeWorkLines(data({ work: { ...data().work, approvals: ["NOA 23-1104.08", "NOA 24-0312.05"] } }))).toEqual(["Replace 4 windows and 1 door", "125.2 sq ft per NOA 23-1104.08, NOA 24-0312.05"]);
  });
  it("falls back to 'attached approvals' when the numbers don't fit", () => {
    const many = ["NOA 23-1104.08", "NOA 24-0312.05", "FL 27077-R2", "FL 1234-R9"];
    expect(miamiDadeWorkLines(data({ work: { ...data().work, approvals: many } }))[1]).toBe("125.2 sq ft per attached product approvals");
  });
});

describe("Broward", () => {
  it("fills contractor, owner and work, ticks Building", () => {
    const p = BROWARD_UNIFORM_APPLICATION.fill(data({ jurisdictionCode: "broward-unincorporated" }));
    expect(p.check).toEqual(["1"]);
    expect(p.text["40"]).toBe("Audit Glass");
    expect(p.text["49"]).toBe("CGC1599999");
    expect(p.text["33"]).toBe("Maria Perez");
    expect(p.text["16"]).toBe("$18,450.00");
  });
});

describe("helpers", () => {
  it("picks the form by department; City of Miami has none (online only)", () => {
    expect(formFor("broward-unincorporated")?.id).toBe("broward-uniform-building-permit");
    expect(formFor("city-of-miami")).toBeNull();
  });
  it("splits long text into the form's lines", () => {
    expect(splitLines("one two three four five", 9, 2)).toEqual(["one two", "three four five"]);
  });
});
