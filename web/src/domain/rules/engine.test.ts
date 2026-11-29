import { describe, expect, it } from "vitest";
import { blockers, evaluate, openingOutcomes, RULE_SET_VERSION } from "./engine";
import type { Finding, JobFacts, OpeningFacts } from "./types";

const NOA = "miami_dade_noa:24-0312.05:";

function job(overrides: Partial<JobFacts> = {}): JobFacts {
  return {
    checkDate: "2026-11-28",
    jurisdiction: { hvhz: true, currentCodeEditionYear: 2023 },
    company: {
      licenseExpiresOn: "2027-08-31",
      licenseVerifiedOn: "2026-11-20",
      insurance: [{ kind: "general_liability", expiresOn: "2027-03-01" }],
    },
    contractSignedConfirmed: true,
    approvals: [
      { key: NOA, source: "miami_dade_noa", number: "24-0312.05", revision: "", expiresOn: "2029-04-10", hvhzApproved: true, codeEditionYear: 2023 },
    ],
    configs: [
      { id: "cfgA", approvalKey: NOA, label: "Table 1 row 1", maxWidthIn: 53, maxHeightIn: 74, ratedPosPsf: 70, ratedNegPsf: 70, mullionCovered: false },
    ],
    openings: [opening({ mark: "W1" })],
    fbcLookups: {},
    ...overrides,
  };
}

function opening(o: Partial<OpeningFacts> = {}): OpeningFacts {
  return { mark: "W1", widthIn: 37, heightIn: 63, unitCount: 1, mulled: false, requiredPosPsf: 45, requiredNegPsf: 55, configId: "cfgA", ...o };
}

const find = (fs: Finding[], rule: string, mark?: string) =>
  fs.filter((f) => f.ruleId === rule && (mark === undefined || (f.subject.kind === "opening" && f.subject.mark === mark)));

describe("rule set", () => {
  it("has a version", () => expect(RULE_SET_VERSION).toBe("fl-hvhz-openings-1.0.0"));

  it("a clean job has no blockers", () => {
    const fs = evaluate(job());
    expect(blockers(fs)).toEqual([]);
    expect(openingOutcomes(job(), fs)).toEqual({ W1: "pass" });
  });

  it("is deterministic and order-independent", () => {
    const a = job({ openings: [opening({ mark: "W2" }), opening({ mark: "W1" })] });
    const b = job({ openings: [opening({ mark: "W1" }), opening({ mark: "W2" })] });
    expect(evaluate(a)).toEqual(evaluate(b));
    expect(evaluate(a)).toEqual(evaluate(a));
  });
});

describe("design pressure", () => {
  it("passes when rated exactly equals required", () => {
    const fs = evaluate(job({ openings: [opening({ requiredPosPsf: 70, requiredNegPsf: 70 })] }));
    expect(find(fs, "DP_POSITIVE")[0].outcome).toBe("pass");
    expect(find(fs, "DP_NEGATIVE")[0].outcome).toBe("pass");
  });

  it("fails when required is 0.1 psf above rated", () => {
    const fs = evaluate(job({ openings: [opening({ requiredNegPsf: 70.1 })] }));
    const f = find(fs, "DP_NEGATIVE")[0];
    expect(f.outcome).toBe("fail");
    expect(f.messageCode).toBe("DP_NEGATIVE_INSUFFICIENT");
    expect(f.params).toEqual({ rated: 70, required: 70.1 });
  });

  it("is not fooled by floating-point noise", () => {
    const fs = evaluate(job({ openings: [opening({ requiredPosPsf: 0.1 + 0.2 })], configs: [{ ...job().configs[0], ratedPosPsf: 0.3 }] }));
    expect(find(fs, "DP_POSITIVE")[0].outcome).toBe("pass");
  });

  it("checks positive and negative independently", () => {
    const fs = evaluate(job({ openings: [opening({ requiredPosPsf: 75, requiredNegPsf: 50 })] }));
    expect(find(fs, "DP_POSITIVE")[0].outcome).toBe("fail");
    expect(find(fs, "DP_NEGATIVE")[0].outcome).toBe("pass");
  });
});

describe("approval expiry, HVHZ, code edition", () => {
  it("an approval expiring ON the check date is still valid", () => {
    const fs = evaluate(job({ approvals: [{ ...job().approvals[0], expiresOn: "2026-11-28" }] }));
    expect(find(fs, "PA_EXPIRED")[0].outcome).toBe("pass");
  });

  it("an approval that expired the day before fails", () => {
    const fs = evaluate(job({ approvals: [{ ...job().approvals[0], expiresOn: "2026-11-27" }] }));
    const f = find(fs, "PA_EXPIRED")[0];
    expect(f.outcome).toBe("fail");
    expect(f.messageCode).toBe("APPROVAL_EXPIRED");
  });

  it("a Miami-Dade NOA with no expiry fails; an FL approval with none passes", () => {
    const noa = evaluate(job({ approvals: [{ ...job().approvals[0], expiresOn: null }] }));
    expect(find(noa, "PA_EXPIRED")[0].messageCode).toBe("NOA_EXPIRY_MISSING");
    const flKey = "fl_pa:FL12345:R3";
    const fl = evaluate(
      job({
        approvals: [{ key: flKey, source: "fl_pa", number: "FL12345", revision: "R3", expiresOn: null, hvhzApproved: true, codeEditionYear: 2023 }],
        configs: [{ ...job().configs[0], approvalKey: flKey }],
        fbcLookups: { [flKey]: { status: "approved" } },
      }),
    );
    expect(find(fl, "PA_EXPIRED")[0].outcome).toBe("pass");
  });

  it("not HVHZ-approved fails in an HVHZ jurisdiction, and is not checked outside one", () => {
    const a = { ...job().approvals[0], hvhzApproved: false };
    expect(find(evaluate(job({ approvals: [a] })), "PA_HVHZ")[0].outcome).toBe("fail");
    expect(find(evaluate(job({ approvals: [a], jurisdiction: { hvhz: false, currentCodeEditionYear: 2023 } })), "PA_HVHZ")).toEqual([]);
  });

  it("an older code edition only warns (pending reviewer confirmation)", () => {
    const fs = evaluate(job({ approvals: [{ ...job().approvals[0], codeEditionYear: 2020 }] }));
    expect(find(fs, "PA_CODE_EDITION")[0].outcome).toBe("warn");
    expect(blockers(fs)).toEqual([]);
  });

  it("approval findings roll up to every opening using that approval", () => {
    const facts = job({
      approvals: [{ ...job().approvals[0], expiresOn: "2026-09-30" }],
      openings: [opening({ mark: "W1" }), opening({ mark: "W2" })],
    });
    expect(openingOutcomes(facts, evaluate(facts))).toEqual({ W1: "fail", W2: "fail" });
  });

  it("unused approvals are not checked", () => {
    const fs = evaluate(job({ approvals: [...job().approvals, { ...job().approvals[0], key: "miami_dade_noa:OLD:", expiresOn: "2020-01-01" }] }));
    expect(blockers(fs)).toEqual([]);
  });
});

describe("Florida Product Approval lookup", () => {
  const flKey = "fl_pa:FL12345:R3";
  const fl = (lookup: JobFacts["fbcLookups"]) =>
    evaluate(
      job({
        approvals: [{ key: flKey, source: "fl_pa", number: "FL12345", revision: "R3", expiresOn: null, hvhzApproved: true, codeEditionYear: 2023 }],
        configs: [{ ...job().configs[0], approvalKey: flKey }],
        fbcLookups: lookup,
      }),
    );
  it("approved passes", () => expect(find(fl({ [flKey]: { status: "approved" } }), "FBC_VERIFIED")[0].outcome).toBe("pass"));
  it("revoked fails", () => expect(find(fl({ [flKey]: { status: "revoked" } }), "FBC_VERIFIED")[0].outcome).toBe("fail"));
  it("site unreachable warns, never silently passes", () => {
    expect(find(fl({ [flKey]: "unreachable" }), "FBC_VERIFIED")[0].outcome).toBe("warn");
    expect(find(fl({}), "FBC_VERIFIED")[0].outcome).toBe("warn");
  });
});

describe("size and mullions", () => {
  it("passes at exactly the max size", () => {
    expect(find(evaluate(job({ openings: [opening({ widthIn: 53, heightIn: 74 })] })), "SIZE_WITHIN")[0].outcome).toBe("pass");
  });
  it("fails 1/8 inch over", () => {
    const f = find(evaluate(job({ openings: [opening({ widthIn: 53.125 })] })), "SIZE_WITHIN")[0];
    expect(f.outcome).toBe("fail");
    expect(f.messageCode).toBe("SIZE_EXCEEDS_APPROVAL");
  });
  it("checks a mulled pair per unit", () => {
    const fs = evaluate(job({ openings: [opening({ mark: "W4", widthIn: 74, unitCount: 2, mulled: true })] }));
    expect(find(fs, "SIZE_WITHIN")[0].outcome).toBe("pass");
    expect(find(fs, "SIZE_WITHIN")[0].params.unitWidthIn).toBe(37);
  });
  it("a mullion not covered by the approval goes to an engineer, not a fail", () => {
    const fs = evaluate(job({ openings: [opening({ mark: "W4", widthIn: 74, unitCount: 2, mulled: true })] }));
    const f = find(fs, "MULLION_COVERED")[0];
    expect(f.outcome).toBe("engineer");
    expect(blockers(fs)).toContain(f);
  });
  it("a covered mullion passes", () => {
    const fs = evaluate(job({ configs: [{ ...job().configs[0], mullionCovered: true }], openings: [opening({ widthIn: 74, unitCount: 2, mulled: true })] }));
    expect(find(fs, "MULLION_COVERED")[0].outcome).toBe("pass");
  });
});

describe("package-level checks", () => {
  it("an opening without an approval fails and skips its other checks", () => {
    const fs = evaluate(job({ openings: [opening({ configId: null })] }));
    expect(find(fs, "PA_PRESENT", "W1")[0].outcome).toBe("fail");
    expect(find(fs, "DP_POSITIVE")).toEqual([]);
  });
  it("no openings at all fails", () => {
    expect(find(evaluate(job({ openings: [] })), "PA_PRESENT")[0].messageCode).toBe("NO_OPENINGS");
  });
  it("license expired, never verified, or verified over 30 days ago all fail", () => {
    const lic = (licenseExpiresOn: string | null, licenseVerifiedOn: string | null) =>
      find(evaluate(job({ company: { ...job().company, licenseExpiresOn, licenseVerifiedOn } })), "LICENSE_ACTIVE")[0];
    expect(lic("2026-11-27", "2026-11-20").messageCode).toBe("LICENSE_EXPIRED");
    expect(lic("2027-08-31", null).messageCode).toBe("LICENSE_NOT_VERIFIED");
    expect(lic("2027-08-31", "2026-10-29").outcome).toBe("pass"); // exactly 30 days
    expect(lic("2027-08-31", "2026-10-28").messageCode).toBe("LICENSE_VERIFICATION_STALE"); // 31 days
  });
  it("missing or expired liability insurance fails", () => {
    const ins = (insurance: JobFacts["company"]["insurance"]) =>
      find(evaluate(job({ company: { ...job().company, insurance } })), "INSURANCE_ACTIVE")[0];
    expect(ins([]).messageCode).toBe("INSURANCE_MISSING");
    expect(ins([{ kind: "general_liability", expiresOn: "2026-11-01" }]).messageCode).toBe("INSURANCE_EXPIRED");
    expect(ins([{ kind: "workers_comp", expiresOn: "2030-01-01" }]).messageCode).toBe("INSURANCE_MISSING");
  });
  it("unsigned contract fails", () => {
    expect(find(evaluate(job({ contractSignedConfirmed: false })), "CONTRACT_SIGNED")[0].outcome).toBe("fail");
  });
});

describe("golden case: the prototype's sample job", () => {
  const A = "miami_dade_noa:24-0312.05:";
  const B = "miami_dade_noa:21-0817.11:";
  const C = "miami_dade_noa:23-1104.08:";
  const facts = job({
    approvals: [
      { key: A, source: "miami_dade_noa", number: "24-0312.05", revision: "", expiresOn: "2029-04-10", hvhzApproved: true, codeEditionYear: 2023 },
      { key: B, source: "miami_dade_noa", number: "21-0817.11", revision: "", expiresOn: "2026-09-30", hvhzApproved: true, codeEditionYear: 2020 },
      { key: C, source: "miami_dade_noa", number: "23-1104.08", revision: "", expiresOn: "2028-12-31", hvhzApproved: true, codeEditionYear: 2023 },
    ],
    configs: [
      { id: "a", approvalKey: A, label: "CS-400", maxWidthIn: 53, maxHeightIn: 74, ratedPosPsf: 70, ratedNegPsf: 70, mullionCovered: false },
      { id: "b", approvalKey: B, label: "CS-700", maxWidthIn: 74, maxHeightIn: 62, ratedPosPsf: 60, ratedNegPsf: 60, mullionCovered: false },
      { id: "c", approvalKey: C, label: "BD-9", maxWidthIn: 72, maxHeightIn: 96, ratedPosPsf: 65, ratedNegPsf: 65, mullionCovered: false },
    ],
    openings: [
      opening({ mark: "W1", widthIn: 37, heightIn: 63, requiredPosPsf: 45, requiredNegPsf: 55, configId: "a" }),
      opening({ mark: "W2", widthIn: 37, heightIn: 63, requiredPosPsf: 45, requiredNegPsf: 72, configId: "a" }),
      opening({ mark: "W3", widthIn: 72, heightIn: 50, requiredPosPsf: 48, requiredNegPsf: 58, configId: "b" }),
      opening({ mark: "W4", widthIn: 74, heightIn: 63, unitCount: 2, mulled: true, requiredPosPsf: 45, requiredNegPsf: 55, configId: "a" }),
      opening({ mark: "W5", widthIn: 53, heightIn: 62, requiredPosPsf: 47, requiredNegPsf: 57, configId: "a" }),
      opening({ mark: "D1", widthIn: 72, heightIn: 80, requiredPosPsf: 50, requiredNegPsf: 60, configId: "c" }),
    ],
  });

  it("matches the expected verdict per opening", () => {
    expect(openingOutcomes(facts, evaluate(facts))).toEqual({
      W1: "pass",
      W2: "fail", // −72 required vs −70 rated
      W3: "fail", // NOA expired Sep 30, 2026
      W4: "engineer", // mullion not in approval
      W5: "pass",
      D1: "pass",
    });
  });
});
