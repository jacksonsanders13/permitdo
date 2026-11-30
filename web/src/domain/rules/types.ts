// Inputs and outputs of the PermitDo rules engine (spec 0001 §3.3, 0002 §3).
// The engine only ever sees CONFIRMED facts. AI output never reaches it directly.

export type Outcome = "pass" | "fail" | "engineer" | "warn";

/** Calendar date in Florida local time, `YYYY-MM-DD`. */
export type IsoDate = string;

export interface JurisdictionFacts {
  hvhz: boolean;
  currentCodeEditionYear: number;
}

export interface CompanyFacts {
  licenseExpiresOn: IsoDate | null;
  /** Date of the last DBPR check, null if never verified. */
  licenseVerifiedOn: IsoDate | null;
  insurance: { kind: "general_liability" | "workers_comp" | "workers_comp_exemption"; expiresOn: IsoDate }[];
}

export interface ApprovalFacts {
  /** Stable key, e.g. "miami_dade_noa:24-0312.05:" — source:number:revision. */
  key: string;
  source: "miami_dade_noa" | "fl_pa";
  number: string;
  revision: string;
  expiresOn: IsoDate | null;
  hvhzApproved: boolean;
  codeEditionYear: number | null;
}

export interface ConfigFacts {
  id: string;
  approvalKey: string;
  label: string;
  maxWidthIn: number;
  maxHeightIn: number;
  ratedPosPsf: number;
  ratedNegPsf: number; // magnitude
  mullionCovered: boolean;
}

export interface OpeningFacts {
  mark: string;
  widthIn: number;
  heightIn: number;
  unitCount: number;
  mulled: boolean;
  requiredPosPsf: number;
  requiredNegPsf: number; // magnitude
  configId: string | null;
}

/** Result of a floridabuilding.org lookup for an FL approval, keyed by approval key. */
export type FbcLookup = { status: "approved" | "revoked" | "suspended" | "denied" | "pending" | "other"; shown?: string } | "unreachable";

export interface JobFacts {
  checkDate: IsoDate;
  jurisdiction: JurisdictionFacts;
  company: CompanyFacts;
  contractSignedConfirmed: boolean;
  approvals: ApprovalFacts[];
  configs: ConfigFacts[];
  openings: OpeningFacts[];
  fbcLookups: Record<string, FbcLookup>;
}

export type Subject =
  | { kind: "package" }
  | { kind: "approval"; approvalKey: string }
  | { kind: "opening"; mark: string };

export type ParamValue = string | number | boolean | null;

export interface Finding {
  ruleId: RuleId;
  outcome: Outcome;
  messageCode: string;
  subject: Subject;
  params: Record<string, ParamValue>;
}

export type RuleId =
  | "PA_PRESENT"
  | "PA_EXPIRED"
  | "PA_HVHZ"
  | "PA_CODE_EDITION"
  | "DP_POSITIVE"
  | "DP_NEGATIVE"
  | "SIZE_WITHIN"
  | "MULLION_COVERED"
  | "FBC_VERIFIED"
  | "LICENSE_ACTIVE"
  | "INSURANCE_ACTIVE"
  | "CONTRACT_SIGNED";
