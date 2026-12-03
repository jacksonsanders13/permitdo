import { describe, expect, it } from "vitest";
import { parseAnswer, spokenDigits, spokenNumber } from "./answers";
import { activeQuestions, applicationDataFrom, BUILTIN_SCRIPT, nextQuestion, prefill, progress, uploadFillPlan, type Answers, type FillQuestion } from "./questions";

describe("understanding answers", () => {
  it("reads spoken digits", () => {
    expect(spokenDigits("three oh five five five five oh one two three")).toBe("3055550123");
    expect(spokenDigits("305-555-0123")).toBe("3055550123");
  });
  it("reads small spoken numbers", () => {
    expect(spokenNumber("twenty three")).toBe(23);
    expect(spokenNumber("about 125.5 square feet")).toBe(125.5);
    expect(spokenNumber("four")).toBe(4);
  });
  it.each([
    ["phone", "three oh five 555 0123", "(305) 555-0123"],
    ["phone", "1-305-555-0123", "(305) 555-0123"],
    ["zip", "three three one three five", "33135"],
    ["state", "florida", "FL"],
    ["state", "fl", "FL"],
    ["money", "$18,450", "18,450.00"],
    ["money", "18 thousand", "18,000.00"],
    ["count", "four", "4"],
    ["yesno", "yeah it is", "yes"],
    ["yesno", "nope", "no"],
    ["email", "maria at example dot com", "maria@example.com"],
  ] as const)("%s: %s → %s", (kind, raw, want) => {
    const r = parseAnswer(kind, raw);
    expect(r.ok && "value" in r ? r.value : null).toBe(want);
  });
  it("reads phone numbers back digit by digit", () => {
    const r = parseAnswer("phone", "3055550123");
    expect(r.ok && "readBack" in r ? r.readBack : "").toBe("3 0 5 5 5 5 0 1 2 3");
  });
  it("rejects what it can't use, and lets you skip", () => {
    expect(parseAnswer("phone", "555 0123").ok).toBe(false);
    expect(parseAnswer("zip", "three three").ok).toBe(false);
    expect(parseAnswer("yesno", "maybe").ok).toBe(false);
    expect(parseAnswer("text", "I don't know")).toEqual({ ok: true, skipped: true });
    expect(parseAnswer("text", "", true)).toEqual({ ok: true, skipped: true });
    expect(parseAnswer("text", "").ok).toBe(false);
  });
});

describe("the built-in script", () => {
  const company = { name: "Audit Glass", address_line: "200 NW 1st St", city: "Miami", state: "FL", zip: "33128", phone: "(305) 555-0199", email: null, qualifier_name: "Ana Ruiz" };

  it("never asks what the company profile already says", () => {
    const a = prefill({ company, licenseNumber: "CGC1599999" });
    const asked = activeQuestions(BUILTIN_SCRIPT, a).filter((x) => !(x.id in a)).map((x) => x.id);
    expect(asked.some((id) => id.startsWith("contractor.") && id !== "contractor.email")).toBe(false);
    expect(asked[0]).toBe("job.street");
  });

  it("asks only a handful of questions when started from a job", () => {
    const a = prefill({
      company,
      licenseNumber: "CGC1599999",
      job: { address_line: "1420 SW 12th Ave", city: "Miami", zip: "33135", folio: "01-4139", owner_name: "Maria Perez", owner_phone: null, owner_email: null, owner_mailing_address: null, owner_mailing_city: null, owner_mailing_state: null, owner_mailing_zip: null, contract_value_cents: 1845000, windows: 4, doors: 1, totalSqft: 125.2, approvals: ["NOA 24-0312.05"] },
    });
    const left = activeQuestions(BUILTIN_SCRIPT, a).filter((x) => !(x.id in a)).map((x) => x.id);
    expect(left).toEqual(["owner.phone", "owner.email", "contractor.email"]);
  });

  it("only asks for a mailing address when it's different", () => {
    const same: Answers = { "owner.sameAddress": { value: "yes", source: "said" } };
    expect(activeQuestions(BUILTIN_SCRIPT, same).some((x) => x.id === "owner.street")).toBe(false);
    const diff: Answers = { "owner.sameAddress": { value: "no", source: "said" } };
    expect(activeQuestions(BUILTIN_SCRIPT, diff).some((x) => x.id === "owner.street")).toBe(true);
  });

  it("walks the questions in order and counts progress", () => {
    const a: Answers = { "job.street": { value: "1 Main St", source: "said" } };
    expect(nextQuestion(BUILTIN_SCRIPT, a)?.id).toBe("job.city");
    expect(progress(BUILTIN_SCRIPT, a).done).toBe(1);
  });

  it("turns answers into the department form's data", () => {
    const a: Answers = {
      ...prefill({ company, licenseNumber: "CGC1599999" }),
      "job.street": { value: "1420 SW 12th Ave", source: "said" },
      "job.city": { value: "Miami", source: "said" },
      "job.zip": { value: "33135", source: "said" },
      "job.folio": { value: null, source: "said" },
      "owner.name": { value: "Maria Perez", source: "said" },
      "owner.sameAddress": { value: "yes", source: "said" },
      "work.windows": { value: "4", source: "said" },
      "work.doors": { value: "1", source: "said" },
      "work.totalSqft": { value: "125.2", source: "said" },
      "work.value": { value: "18,450.00", source: "said" },
      "work.approvals": { value: "NOA 24-0312.05 and NOA 23-1104.08", source: "said" },
    };
    const d = applicationDataFrom(a, "miami-dade-unincorporated", "Audit Glass");
    expect(d.work.valueCents).toBe(1845000);
    expect(d.work.approvals).toEqual(["NOA 24-0312.05", "NOA 23-1104.08"]);
    expect(d.work.description).toBe("Replace 4 windows and 1 door (125.2 sq ft), per product approvals NOA 24-0312.05, NOA 23-1104.08");
    expect(d.job.folio).toBeNull();
    expect(d.owner.street).toBeNull();
    expect(d.contractor.qualifierName).toBe("Ana Ruiz");
  });
});

describe("uploaded forms", () => {
  const qs: FillQuestion[] = [
    { id: "owner", prompt: "Who owns the property?", kind: "text", fields: [{ name: "Owner Name", type: "text" }] },
    { id: "impact", prompt: "Are all products impact rated?", kind: "yesno", fields: [{ name: "Impact", type: "check" }] },
    { id: "use", prompt: "What is the building used for?", kind: "text", fields: [{ name: "Use", type: "choice" }] },
    { id: "lot", prompt: "What's the lot number? Say skip if unsure.", kind: "text", optional: true, fields: [{ name: "Lot", type: "text" }] },
  ];
  it("maps answers onto the form's fields", () => {
    const a: Answers = { owner: { value: "Maria Perez", source: "said" }, impact: { value: "yes", source: "said" }, use: { value: "single family", source: "said" }, lot: { value: null, source: "said" } };
    const plan = uploadFillPlan(qs, a, { Use: ["Single Family Residence", "Commercial"] });
    expect(plan.text).toEqual({ "Owner Name": "Maria Perez" });
    expect(plan.check).toEqual(["Impact"]);
    expect(plan.select).toEqual({ Use: "Single Family Residence" });
    expect(plan.byHand).toEqual(["What's the lot number?"]);
  });
});
