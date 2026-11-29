/** The address typed on the landing page, carried to the first New job form. */
export const FIRST_ADDRESS_COOKIE = "pd_first_address";

/** Split "1420 SW 12th Ave, Miami, FL 33135" into form fields, best effort. */
export function splitAddress(text: string): { line: string; city: string; zip: string } {
  const zip = text.match(/\b\d{5}(?:-\d{4})?\b/)?.[0] ?? "";
  const parts = text.replace(zip, "").split(",").map((p) => p.trim()).filter(Boolean);
  const city = (parts[1] ?? "").replace(/\bFL\b\.?/i, "").trim();
  return { line: parts[0] ?? "", city, zip };
}
