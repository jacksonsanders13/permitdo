/**
 * Turning typed or confirmed values into fact rows, shared by the manual forms and the AI confirm
 * screen so both paths validate exactly the same way.
 */
type Values = Record<string, unknown>;
export type Parsed = { values?: Values; error?: string };

/** Parse "37 1/2", "37-1/2", "37.5" or "37" into inches. NaN if it can't. */
export function inches(text: string): number {
  const m = text.trim().match(/^(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?$/);
  if (!m) return NaN;
  return Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
}

const s = (v: unknown) => String(v ?? "").trim();
const n = (v: unknown) => (s(v) === "" ? NaN : Number(s(v)));
const yes = (v: unknown) => v === true || v === "on" || v === "true";

export function approvalFields(get: (k: string) => unknown): Parsed {
  const source = s(get("source")) === "fl_pa" ? "fl_pa" : "miami_dade_noa";
  const number = s(get("number"));
  if (!number) return { error: "Enter the approval number." };
  const expires = s(get("expires_on"));
  if (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { error: "Enter the expiration date as a date." };
  // Every Miami-Dade NOA has an expiration date; leaving it blank guarantees a failed check (UTA FRC-003).
  if (source === "miami_dade_noa" && !expires) return { error: "Enter the NOA's expiration date. It's on the first page of the NOA." };
  const edition = n(get("code_edition_year"));
  return {
    values: {
      source,
      number,
      revision: s(get("revision")),
      manufacturer: s(get("manufacturer")) || null,
      product_name: s(get("product_name")) || null,
      expires_on: expires || null,
      hvhz_approved: yes(get("hvhz_approved")),
      code_edition_year: Number.isFinite(edition) ? edition : null,
    },
  };
}

export function configFields(get: (k: string) => unknown): Parsed {
  const values = {
    max_width_in: inches(s(get("max_width_in"))),
    max_height_in: inches(s(get("max_height_in"))),
    rated_pos_psf: n(get("rated_pos_psf")),
    rated_neg_psf: Math.abs(n(get("rated_neg_psf"))),
  };
  if (Object.values(values).some((v) => !Number.isFinite(v))) return { error: "Check the sizes and pressures. Sizes can be like 37 1/2." };
  if (!s(get("label"))) return { error: "Describe the row, like Table 1, laminated glass." };
  return { values: { ...values, label: s(get("label")), mullion_covered: yes(get("mullion_covered")) } };
}

export function openingFields(get: (k: string) => unknown): Parsed {
  const widthText = s(get("width"));
  const heightText = s(get("height"));
  const units = Math.max(1, Math.trunc(n(get("unit_count"))) || 1);
  const sizes = {
    width_in: inches(widthText),
    height_in: inches(heightText),
    required_pos_psf: n(get("required_pos_psf")),
    required_neg_psf: Math.abs(n(get("required_neg_psf"))),
  };
  if (Object.values(sizes).some((v) => !Number.isFinite(v))) return { error: "Check the size and required pressures. Sizes can be like 37 1/2." };
  const mark = s(get("mark")).toUpperCase();
  if (!/^[A-Z]{1,2}[0-9]{1,3}$/.test(mark)) return { error: "Marks look like W1 or D2, as on the plans." };
  if (!s(get("opening_type"))) return { error: "Enter the opening type, like single hung." };
  const zone = n(get("wind_zone"));
  return {
    values: {
      ...sizes,
      mark,
      opening_type: s(get("opening_type")),
      wind_zone: zone === 4 || zone === 5 ? zone : null,
      width_text: widthText,
      height_text: heightText,
      unit_count: units,
      mulled: units > 1,
      approval_config_id: s(get("approval_config_id")) || null,
    },
  };
}
