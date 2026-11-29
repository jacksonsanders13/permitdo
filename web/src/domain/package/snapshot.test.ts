import { describe, expect, it } from "vitest";
import { buildSnapshot, canonicalJson, type SnapshotInput } from "./snapshot";

const input = (): SnapshotInput => ({
  job: { address_line: "1420 SW 12th Ave", city: "Miami", zip: "33135", folio: null, contract_value_cents: 1845000, contract_signed_confirmed: true, jurisdictionName: "City of Miami" },
  companyName: "Audit Glass",
  license: { number: "CGC1234567", license_type: "CGC", expires_on: "2028-08-31" },
  insurance: [{ kind: "general_liability", expires_on: "2027-12-31" }],
  ruleSetVersion: "fl-hvhz-openings-1.0.0",
  checkRun: { id: "run-1", ran_at: "2026-11-29T20:00:00Z", facts_hash: "abc" },
  approvals: [{ id: "a1", source: "miami_dade_noa", number: "24-0312.05", revision: "", manufacturer: "Coastline", product_name: "CS-400 single hung", expires_on: "2029-04-10", hvhz_approved: true, code_edition_year: 2023 }],
  configs: [{ id: "c1", product_approval_id: "a1", label: "Table 1, laminated glass", max_width_in: 53, max_height_in: 74, rated_pos_psf: 70, rated_neg_psf: 70 }],
  openings: [
    { id: "o2", mark: "W10", opening_type: "Single hung", width_in: 37, height_in: 63, width_text: "37", height_text: "63", unit_count: 1, required_pos_psf: 45, required_neg_psf: 55, approval_config_id: "c1" },
    { id: "o1", mark: "W2", opening_type: "Single hung", width_in: 37.5, height_in: 63, width_text: "37 1/2", height_text: "63", unit_count: 1, required_pos_psf: 45, required_neg_psf: 60, approval_config_id: "c1" },
  ],
  openingResults: { o1: "pass", o2: "pass" },
  engineerItems: [],
  documents: [{ id: "d1", kind: "noa", file_name: "NOA.pdf", page_count: 12, sha256: "f".repeat(64) }],
  reviewNotes: [],
});

describe("buildSnapshot", () => {
  it("records each opening with its row, ratings and result, sorted by mark naturally", () => {
    const s = buildSnapshot(input());
    expect(s.openings.map((o) => o.mark)).toEqual(["W2", "W10"]);
    expect(s.openings[0]).toMatchObject({ width: "37 1/2", approval: "NOA 24-0312.05", row: "Table 1, laminated glass", ratedNeg: 70, requiredNeg: 60, result: "pass" });
  });

  it("ticks only the checklist items the job actually has", () => {
    const s = buildSnapshot(input());
    const item = (t: string) => s.checklist.find((c) => c.item.startsWith(t))!;
    expect(item("Product approval").done).toBe(true);
    expect(item("Wind load calculation").done).toBe(false);
    expect(item("Signed contract").done).toBe(true);
    expect(item("Building permit application").done).toBe(false);
  });

  it("adds an engineer's-letter item only when an opening needs one", () => {
    expect(buildSnapshot(input()).checklist.some((c) => c.item.includes("Engineer"))).toBe(false);
    const i = input();
    i.engineerItems = [{ opening_id: "o1", rule_id: "MULLION_COVERED", document_id: null, acknowledged_at: null }];
    expect(buildSnapshot(i).checklist.find((c) => c.item.includes("Engineer"))?.done).toBe(false);
  });
});

describe("canonicalJson", () => {
  it("gives the same bytes regardless of key order or input order", () => {
    const a = input();
    const b = input();
    b.openings.reverse();
    b.insurance = [...b.insurance];
    expect(canonicalJson(buildSnapshot(a))).toBe(canonicalJson(buildSnapshot(b)));
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
  });
});
