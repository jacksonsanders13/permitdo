/**
 * Parsing for floridabuilding.org's product approval search (an ASP.NET WebForms page).
 * Pure functions, so they are tested against saved copies of the site's markup.
 */

export type FbcStatus = "approved" | "revoked" | "suspended" | "denied" | "pending" | "other" | "not_found";

export interface FbcRow {
  application: string; // e.g. "FL27077-R2"
  revisionNo: number; // 2 for "-R2", 0 when there's no revision suffix
  manufacturer: string;
  rawStatus: string;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
const textOf = (html: string) => decode(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")).replace(/[ \t\r]+/g, " ").trim();

/** Every field the search form would post, with its default value (what a browser sends). */
export function formFields(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/<input\b[^>]*>/gi)) {
    const tag = m[0];
    const name = /\bname="([^"]+)"/i.exec(tag)?.[1];
    if (!name) continue;
    const type = (/\btype="([^"]+)"/i.exec(tag)?.[1] ?? "text").toLowerCase();
    if (["submit", "image", "button", "reset", "file"].includes(type)) continue;
    if ((type === "checkbox" || type === "radio") && !/\bchecked\b/i.test(tag)) continue;
    out[name] = decode(/\bvalue="([^"]*)"/i.exec(tag)?.[1] ?? (type === "checkbox" ? "on" : ""));
  }
  for (const m of html.matchAll(/<select\b[^>]*\bname="([^"]+)"[^>]*>([\s\S]*?)<\/select>/gi)) {
    const options = [...m[2].matchAll(/<option\b([^>]*)>/gi)].map((o) => o[1]);
    const chosen = options.find((o) => /\bselected\b/i.test(o)) ?? options[0];
    out[m[1]] = decode(/\bvalue="([^"]*)"/i.exec(chosen ?? "")?.[1] ?? "");
  }
  return out;
}

/** Code versions the search offers (values of the code version list), like ["2020", "2023", "2026"]. */
export function codeVersions(html: string): string[] {
  const sel = /<select\b[^>]*name="lstCodeVersion:drpCustomDropdown"[^>]*>([\s\S]*?)<\/select>/i.exec(html);
  return sel ? [...sel[1].matchAll(/value="([^"]*)"/gi)].map((m) => m[1]) : [];
}

/** Rows of the results grid. An empty list means the search found nothing. */
export function resultRows(html: string): FbcRow[] {
  const grid = /<table\b[^>]*id="grdReport"[^>]*>([\s\S]*?)<\/table>/i.exec(html);
  if (!grid) return [];
  const rows: FbcRow[] = [];
  for (const tr of grid[1].matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
    if (/HeaderRow/i.test(tr[1])) continue;
    const cells = [...tr[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    if (cells.length < 5) continue;
    const application = /FL\s*\d+(?:-R\d+)?/i.exec(textOf(cells[0]))?.[0].replace(/\s+/g, "").toUpperCase();
    if (!application) continue;
    rows.push({
      application,
      revisionNo: Number(/-R(\d+)$/.exec(application)?.[1] ?? 0),
      manufacturer: textOf(cells[2]).split("\n")[0].trim(),
      rawStatus: textOf(cells[4]).replace(/\s+/g, " ").trim(),
    });
  }
  return rows;
}

export function statusOf(raw: string): Exclude<FbcStatus, "not_found"> {
  const s = raw.toLowerCase();
  if (/^approved/.test(s)) return "approved";
  if (/revoked/.test(s)) return "revoked";
  if (/suspend/.test(s)) return "suspended";
  if (/denied|disapproved/.test(s)) return "denied";
  if (/pending|submitted|validated|deferred|review|incomplete/.test(s)) return "pending";
  return "other";
}

/** "R2", "r2", "2" → 2; "" → null (meaning: take the latest revision listed). */
export function revisionNumber(revision: string): number | null {
  const m = /^\s*R?\s*(\d+)\s*$/i.exec(revision);
  return m ? Number(m[1]) : null;
}

/**
 * Pick the row for the approval in hand: the exact revision when the approval has one, otherwise
 * the latest revision listed. A revision that isn't listed is reported as such, never guessed.
 */
export function pickRow(rows: FbcRow[], flNumber: string, revision: string): { status: FbcStatus; row: FbcRow | null; shown: string } {
  const mine = rows.filter((r) => r.application.replace(/-R\d+$/, "") === `FL${flNumber}`);
  if (mine.length === 0) return { status: "not_found", row: null, shown: "not found" };
  const want = revisionNumber(revision);
  const row = want === null ? [...mine].sort((a, b) => b.revisionNo - a.revisionNo)[0] : mine.find((r) => r.revisionNo === want);
  if (!row) return { status: "other", row: null, shown: `revision ${revision} not listed (listed: ${mine.map((r) => r.application).join(", ")})` };
  return { status: statusOf(row.rawStatus), row, shown: row.rawStatus.toLowerCase() };
}
