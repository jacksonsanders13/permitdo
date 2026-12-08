import { describe, expect, it } from "vitest";
import { knownFacts } from "./facts";
import { shedTable } from "./raleigh";

describe("facts for side questions", () => {
  it("states the same setbacks and caps the rule code uses", () => {
    const facts = knownFacts({ type: "shed" }).join("\n");
    const small = shedTable(8_000);
    expect(facts).toContain(`4,000 to 9,999 sq ft: ${small.side} ft from side and rear lot lines, ${small.sideStreet} ft from a side street`);
    const mid = shedTable(20_000);
    expect(facts).toContain(`10,000 to 40,000 sq ft: ${mid.side} ft side and rear, ${mid.sideStreet} ft side street`);
    const big = shedTable(50_000);
    expect(facts).toContain(`Over 40,000 sq ft: ${big.side} ft side and rear, ${big.sideStreet} ft side street`);
    expect(facts).toContain("6 ft to the house");
    expect(facts).toContain("26 ft tall");
    expect(facts).toContain("12 ft or less in every direction");
    expect(facts).not.toContain("Fences (Raleigh");
  });
  it("covers fences for a fence job, and both when the job isn't known yet", () => {
    expect(knownFacts({ type: "fence" }).join("\n")).toContain("up to 8 ft tall in side and rear setbacks");
    const both = knownFacts({}).join("\n");
    expect(both).toContain("Fences (Raleigh");
    expect(both).toContain("Sheds (Raleigh");
  });
  it("includes this job's size and the checks on the plan shown last", () => {
    const facts = knownFacts({
      type: "shed",
      answers: { width: 8, depth: 10, height: 8 },
      findings: [{ ok: false, level: "fail", message: "3.2 ft from the side lot line; needs at least 5 ft", cite: "Raleigh UDO Sec. 6.7.2, Table F" }],
    }).join("\n");
    expect(facts).toContain("FAILS: 3.2 ft from the side lot line; needs at least 5 ft");
  });
});
