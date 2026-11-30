import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildSnapshot } from "./snapshot";

vi.mock("server-only", () => ({}));

const base = {
  job: { address_line: "1420 SW 12th Ave", city: "Miami", zip: "33135", folio: "01-4139-001-0010", contract_value_cents: 1845000, contract_signed_confirmed: true, jurisdictionName: "Miami-Dade County (unincorporated)", owner_name: "María Pérez", owner_mailing_address: null },
  companyName: "Audit Glass",
  license: { number: "CGC1234567", license_type: "CGC", expires_on: "2028-08-31" },
  insurance: [{ kind: "general_liability", expires_on: "2027-12-31" }],
  ruleSetVersion: "fl-hvhz-openings-1.0.0",
  checkRun: { id: "run-1", ran_at: "2026-11-29T20:00:00Z", facts_hash: "abc" },
  approvals: [{ id: "a1", source: "miami_dade_noa" as const, number: "24-0312.05", revision: "", manufacturer: "Coastline", product_name: "CS-400", expires_on: "2029-04-10", hvhz_approved: true, code_edition_year: 2023 }],
  configs: [{ id: "c1", product_approval_id: "a1", label: "Table 1", max_width_in: 53, max_height_in: 74, rated_pos_psf: 70, rated_neg_psf: 70 }],
  openings: [{ id: "o1", mark: "W1", opening_type: "Single hung", width_in: 37, height_in: 63, width_text: "37", height_text: "63", unit_count: 1, required_pos_psf: 45, required_neg_psf: 55, approval_config_id: "c1" }],
  openingResults: { o1: "pass" as const },
  engineerItems: [],
  documents: [],
  reviewNotes: [],
  profile: { application: { form: "Building Permit Application", verified: true, notes: ["State total sq ft"] }, checklist: [{ key: "survey", item: "Survey", verified: false }] },
};

describe("renderPackagePdf", () => {
  it("renders the field sheet on its own page, with non-Latin-1 text made safe", async () => {
    const { renderPackagePdf } = await import("./pdf");
    const bytes = await renderPackagePdf(buildSnapshot(base), { versionNo: 1, status: "draft", approvedAt: null, approvedByName: null, contentSha256: "f".repeat(64) });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
  });
  it("still renders a schema 1 package (no field sheet)", async () => {
    const { renderPackagePdf } = await import("./pdf");
    const { application: _omit, ...old } = buildSnapshot(base);
    void _omit;
    const bytes = await renderPackagePdf({ ...old, schema: 1 }, { versionNo: 1, status: "approved", approvedAt: "2026-11-29T20:00:00Z", approvedByName: "Q", contentSha256: "f".repeat(64) });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
  });
});
