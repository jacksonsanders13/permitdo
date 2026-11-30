// PermitDo rules engine, rule set fl-hvhz-openings-1.0.0.
//
// A pure function: the same facts always give the same findings, in the same order.
// No network, no clock (the check date is an input), no AI. Every pass/fail in the
// product comes from here.
//
// Numbers are compared as integers (psf in tenths, inches in thousandths) so that
// 70.0 >= 70.0 never fails on floating-point noise.

import type {
  ApprovalFacts,
  ConfigFacts,
  Finding,
  IsoDate,
  JobFacts,
  OpeningFacts,
  Outcome,
} from "./types";

export const RULE_SET_VERSION = "fl-hvhz-openings-1.0.0";

/** A license is only trusted if checked against DBPR within this many days (spec 0002 A1). */
export const LICENSE_VERIFICATION_MAX_AGE_DAYS = 30;

const tenths = (psf: number) => Math.round(psf * 10);
const thousandths = (inches: number) => Math.round(inches * 1000);

function daysBetween(from: IsoDate, to: IsoDate): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

const byString = <T>(key: (t: T) => string) => (a: T, b: T) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

export function evaluate(facts: JobFacts): Finding[] {
  const findings: Finding[] = [];
  const configs = new Map(facts.configs.map((c) => [c.id, c]));
  const approvals = new Map(facts.approvals.map((a) => [a.key, a]));

  // ------------------------------------------------------------ package level
  findings.push(licenseFinding(facts));
  findings.push(insuranceFinding(facts));
  findings.push({
    ruleId: "CONTRACT_SIGNED",
    outcome: facts.contractSignedConfirmed ? "pass" : "fail",
    messageCode: facts.contractSignedConfirmed ? "CONTRACT_SIGNED" : "CONTRACT_NOT_SIGNED",
    subject: { kind: "package" },
    params: {},
  });
  if (facts.openings.length === 0) {
    findings.push({
      ruleId: "PA_PRESENT",
      outcome: "fail",
      messageCode: "NO_OPENINGS",
      subject: { kind: "package" },
      params: {},
    });
  }

  // ------------------------------------------------------------ approval level (only approvals in use)
  const usedKeys = new Set(
    facts.openings
      .map((o) => (o.configId ? configs.get(o.configId)?.approvalKey : undefined))
      .filter((k): k is string => !!k),
  );
  const used = [...usedKeys].map((k) => approvals.get(k)).filter((a): a is ApprovalFacts => !!a);
  for (const a of used.sort(byString((x) => x.key))) {
    findings.push(...approvalFindings(a, facts));
  }

  // ------------------------------------------------------------ opening level
  for (const o of [...facts.openings].sort(byString((x) => x.mark))) {
    findings.push(...openingFindings(o, o.configId ? configs.get(o.configId) : undefined, approvals));
  }

  return findings;
}

function licenseFinding(facts: JobFacts): Finding {
  const { licenseExpiresOn: exp, licenseVerifiedOn: ver } = facts.company;
  const base = { ruleId: "LICENSE_ACTIVE" as const, subject: { kind: "package" as const } };
  if (!exp) return { ...base, outcome: "fail", messageCode: "LICENSE_MISSING", params: {} };
  if (exp < facts.checkDate) return { ...base, outcome: "fail", messageCode: "LICENSE_EXPIRED", params: { expiresOn: exp } };
  if (!ver) return { ...base, outcome: "fail", messageCode: "LICENSE_NOT_VERIFIED", params: {} };
  const age = daysBetween(ver, facts.checkDate);
  if (age > LICENSE_VERIFICATION_MAX_AGE_DAYS) {
    return { ...base, outcome: "fail", messageCode: "LICENSE_VERIFICATION_STALE", params: { verifiedOn: ver, ageDays: age } };
  }
  return { ...base, outcome: "pass", messageCode: "LICENSE_ACTIVE", params: { expiresOn: exp } };
}

function insuranceFinding(facts: JobFacts): Finding {
  const gl = facts.company.insurance
    .filter((i) => i.kind === "general_liability")
    .sort(byString((i) => i.expiresOn))
    .at(-1);
  const base = { ruleId: "INSURANCE_ACTIVE" as const, subject: { kind: "package" as const } };
  if (!gl) return { ...base, outcome: "fail", messageCode: "INSURANCE_MISSING", params: { kind: "general_liability" } };
  if (gl.expiresOn < facts.checkDate) {
    return { ...base, outcome: "fail", messageCode: "INSURANCE_EXPIRED", params: { kind: "general_liability", expiresOn: gl.expiresOn } };
  }
  return { ...base, outcome: "pass", messageCode: "INSURANCE_ACTIVE", params: { kind: "general_liability", expiresOn: gl.expiresOn } };
}

function approvalFindings(a: ApprovalFacts, facts: JobFacts): Finding[] {
  const subject = { kind: "approval" as const, approvalKey: a.key };
  const out: Finding[] = [];

  // Expiry. Miami-Dade NOAs always carry one; FL approvals may not (they follow the code edition).
  if (a.expiresOn === null) {
    out.push(
      a.source === "miami_dade_noa"
        ? { ruleId: "PA_EXPIRED", outcome: "fail", messageCode: "NOA_EXPIRY_MISSING", subject, params: {} }
        : { ruleId: "PA_EXPIRED", outcome: "pass", messageCode: "APPROVAL_NO_EXPIRY", subject, params: {} },
    );
  } else if (a.expiresOn < facts.checkDate) {
    out.push({ ruleId: "PA_EXPIRED", outcome: "fail", messageCode: "APPROVAL_EXPIRED", subject, params: { expiresOn: a.expiresOn } });
  } else {
    out.push({ ruleId: "PA_EXPIRED", outcome: "pass", messageCode: "APPROVAL_CURRENT", subject, params: { expiresOn: a.expiresOn } });
  }

  if (facts.jurisdiction.hvhz) {
    out.push(
      a.hvhzApproved
        ? { ruleId: "PA_HVHZ", outcome: "pass", messageCode: "HVHZ_APPROVED", subject, params: {} }
        : { ruleId: "PA_HVHZ", outcome: "fail", messageCode: "NOT_HVHZ_APPROVED", subject, params: {} },
    );
  }

  // Code edition: warn only until confirmed with plans reviewers (spec 0001 R4).
  if (a.codeEditionYear === null) {
    out.push({ ruleId: "PA_CODE_EDITION", outcome: "warn", messageCode: "CODE_EDITION_UNKNOWN", subject, params: {} });
  } else if (a.codeEditionYear < facts.jurisdiction.currentCodeEditionYear) {
    out.push({
      ruleId: "PA_CODE_EDITION",
      outcome: "warn",
      messageCode: "CODE_EDITION_OUTDATED",
      subject,
      params: { approvalEdition: a.codeEditionYear, currentEdition: facts.jurisdiction.currentCodeEditionYear },
    });
  } else {
    out.push({ ruleId: "PA_CODE_EDITION", outcome: "pass", messageCode: "CODE_EDITION_CURRENT", subject, params: { approvalEdition: a.codeEditionYear } });
  }

  if (a.source === "fl_pa") {
    const look = facts.fbcLookups[a.key];
    if (!look || look === "unreachable") {
      out.push({ ruleId: "FBC_VERIFIED", outcome: "warn", messageCode: "FBC_NOT_VERIFIED", subject, params: {} });
    } else if (look.status === "approved") {
      out.push({ ruleId: "FBC_VERIFIED", outcome: "pass", messageCode: "FBC_APPROVED", subject, params: {} });
    } else if (look.status === "revoked" || look.status === "suspended" || look.status === "denied") {
      out.push({ ruleId: "FBC_VERIFIED", outcome: "fail", messageCode: "FBC_STATUS_INVALID", subject, params: { status: look.shown ?? look.status } });
    } else {
      out.push({ ruleId: "FBC_VERIFIED", outcome: "warn", messageCode: "FBC_STATUS_UNCLEAR", subject, params: { status: look.shown ?? look.status } });
    }
  }
  return out;
}

function openingFindings(o: OpeningFacts, c: ConfigFacts | undefined, approvals: Map<string, ApprovalFacts>): Finding[] {
  const subject = { kind: "opening" as const, mark: o.mark };
  if (!c || !approvals.has(c.approvalKey)) {
    return [{ ruleId: "PA_PRESENT", outcome: "fail", messageCode: "OPENING_NO_APPROVAL", subject, params: {} }];
  }
  const out: Finding[] = [
    { ruleId: "PA_PRESENT", outcome: "pass", messageCode: "OPENING_HAS_APPROVAL", subject, params: { approvalKey: c.approvalKey, config: c.label } },
  ];

  const dp = (rule: "DP_POSITIVE" | "DP_NEGATIVE", rated: number, required: number, code: string): Finding => ({
    ruleId: rule,
    outcome: tenths(rated) >= tenths(required) ? "pass" : "fail",
    messageCode: tenths(rated) >= tenths(required) ? `${code}_OK` : `${code}_INSUFFICIENT`,
    subject,
    params: { rated, required },
  });
  out.push(dp("DP_POSITIVE", c.ratedPosPsf, o.requiredPosPsf, "DP_POSITIVE"));
  out.push(dp("DP_NEGATIVE", c.ratedNegPsf, o.requiredNegPsf, "DP_NEGATIVE"));

  // Size is checked per unit. A mulled opening is assumed to split its width equally between
  // units; unequal splits must be entered as separate openings (spec 0002 Q-list).
  const unitWidthFits = thousandths(o.widthIn) <= thousandths(c.maxWidthIn) * o.unitCount;
  const heightFits = thousandths(o.heightIn) <= thousandths(c.maxHeightIn);
  out.push({
    ruleId: "SIZE_WITHIN",
    outcome: unitWidthFits && heightFits ? "pass" : "fail",
    messageCode: unitWidthFits && heightFits ? "SIZE_OK" : "SIZE_EXCEEDS_APPROVAL",
    subject,
    params: {
      unitWidthIn: Math.round((o.widthIn / o.unitCount) * 1000) / 1000,
      heightIn: o.heightIn,
      maxWidthIn: c.maxWidthIn,
      maxHeightIn: c.maxHeightIn,
    },
  });

  if (o.mulled) {
    out.push(
      c.mullionCovered
        ? { ruleId: "MULLION_COVERED", outcome: "pass", messageCode: "MULLION_IN_APPROVAL", subject, params: {} }
        : { ruleId: "MULLION_COVERED", outcome: "engineer", messageCode: "MULLION_NOT_IN_APPROVAL", subject, params: {} },
    );
  }
  return out;
}

// ------------------------------------------------------------ summaries for the UI and approval gate

const severity: Record<Outcome, number> = { pass: 0, warn: 1, engineer: 2, fail: 3 };
const worst = (outcomes: Outcome[]): Outcome =>
  outcomes.reduce<Outcome>((w, o) => (severity[o] > severity[w] ? o : w), "pass");

/** Overall outcome per opening, including the findings of the approval it uses. */
export function openingOutcomes(facts: JobFacts, findings: Finding[]): Record<string, Outcome> {
  const configs = new Map(facts.configs.map((c) => [c.id, c]));
  const result: Record<string, Outcome> = {};
  for (const o of facts.openings) {
    const key = o.configId ? configs.get(o.configId)?.approvalKey : undefined;
    result[o.mark] = worst(
      findings
        .filter(
          (f) =>
            (f.subject.kind === "opening" && f.subject.mark === o.mark) ||
            (f.subject.kind === "approval" && key !== undefined && f.subject.approvalKey === key),
        )
        .map((f) => f.outcome),
    );
  }
  return result;
}

/** What blocks approval: any fail, or any engineer item (until resolved outside the engine). */
export function blockers(findings: Finding[]): Finding[] {
  return findings.filter((f) => f.outcome === "fail" || f.outcome === "engineer");
}
