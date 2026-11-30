import { describe, expect, it, vi } from "vitest";
import { PDFDocument, PDFTextField } from "pdf-lib";
import { BROWARD_UNIFORM_APPLICATION, MIAMI_DADE_BUILDING_PERMIT, type ApplicationData } from "../../domain/forms/application";

vi.mock("server-only", () => ({}));

const data: ApplicationData = {
  jurisdictionCode: "miami-dade-unincorporated",
  job: { street: "1420 SW 12th Ave", city: "Miami", zip: "33135", folio: "01-4139-001-0010" },
  owner: { name: "María Nguyễn", phone: "(305) 555-0123", email: "maria@example.com", street: "9 Elm St", city: "Doral", state: "FL", zip: "33172" },
  contractor: { company: "Audit Glass", street: "200 NW 1st St", city: "Miami", state: "FL", zip: "33128", phone: "(305) 555-0199", email: "office@example.com", qualifierName: "Ana Ruiz", licenseNumber: "CGC1599999" },
  work: { description: "Replace 4 windows (85.2 sq ft) and 1 door (40 sq ft) with products listed in the attached product approvals: NOA 24-0312.05, FL 27077-R2", valueCents: 1845000, totalSqft: 125.2, windows: 4, doors: 1 },
};

describe("fillOfficialForm", () => {
  it.each([MIAMI_DADE_BUILDING_PERMIT, BROWARD_UNIFORM_APPLICATION])("$id: fills every mapped field and keeps the form editable", async (form) => {
    const { fillOfficialForm } = await import("./fill");
    const { bytes, skipped } = await fillOfficialForm(form, data);
    expect(skipped).toEqual([]);
    const pdf = (await PDFDocument.load(bytes)).getForm();
    const plan = form.fill(data);
    for (const [name] of Object.entries(plan.text)) expect((pdf.getField(name) as PDFTextField).getText()?.length, name).toBeGreaterThan(0);
    // non-Latin-1 letters are made safe instead of crashing the fill
    const owner = form.id.startsWith("miami") ? "Owner" : "33";
    expect((pdf.getField(owner) as PDFTextField).getText()).toBe("María Nguyen");
  });
});
