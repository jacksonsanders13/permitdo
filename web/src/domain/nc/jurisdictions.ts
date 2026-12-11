/**
 * The towns PermitDo covers, by Wake County planning jurisdiction code (PLANNING_JURISDICTION on the
 * county's parcel map). Adding a town = one rules file plus a line here.
 */
import { APEX } from "./apex";
import { CARY } from "./cary";
import { FUQUAY } from "./fuquay";
import { GARNER } from "./garner";
import { HOLLY_SPRINGS } from "./hollysprings";
import type { Rules } from "./jurisdiction";
import { RALEIGH } from "./raleigh";
import { WAKE_COUNTY } from "./wakecounty";

export const RULES: Record<string, Rules> = { RA: RALEIGH, CA: CARY, AP: APEX, HS: HOLLY_SPRINGS, GA: GARNER, FV: FUQUAY, WC: WAKE_COUNTY };

/** Every Wake jurisdiction's name, covered or not, so the chat can say which town a lot is in. */
export const WAKE_JURISDICTIONS: Record<string, string> = {
  RA: "Raleigh", CA: "Cary", AP: "Apex", FV: "Fuquay-Varina", GA: "Garner", WF: "Wake Forest", HS: "Holly Springs", KN: "Knightdale",
  WE: "Wendell", MO: "Morrisville", RO: "Rolesville", ZB: "Zebulon", AN: "Angier", DU: "Durham", CL: "Clayton", WC: "Wake County",
};

export const rulesFor = (code: string | null | undefined): Rules | null => (code ? (RULES[code] ?? null) : null);

/** "Raleigh and Garner" */
export const coveredTowns = () => {
  const names = Object.values(RULES).map((r) => r.name);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
};
