import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FbcLookup } from "@/domain/rules/types";
import { codeVersions, formFields, pickRow, resultRows, type FbcStatus } from "./fbc-parse";

/**
 * Checks an FL product approval's status on floridabuilding.org (spec 0001 C6, rule FBC_VERIFIED).
 * The site has no API: this loads the public search page, posts the search the way a browser would,
 * and reads the results grid. Results are cached in `fbc_lookups` so each approval is looked up at
 * most once a day (once a week once it shows Approved). If the site can't be reached the rule warns;
 * it never passes on a guess.
 */
const SEARCH_URL = "https://www.floridabuilding.org/pr/pr_app_srch.aspx";
const USER_AGENT = "Mozilla/5.0 (compatible; permit-checker/1.0)";
const TIMEOUT_MS = 12_000;
const FRESH_MS: Record<string, number> = { approved: 7 * 86_400_000 };
const DEFAULT_FRESH_MS = 86_400_000;

export interface FbcResult {
  status: FbcStatus;
  shown: string;
  application: string | null;
  manufacturer: string | null;
  checkedAt: string;
}

const digits = (n: string) => n.replace(/^\s*FL\s*/i, "").replace(/-R\d+$/i, "").trim();

function cookiesFrom(res: Response): string {
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return list.map((c) => c.split(";")[0]).join("; ");
}

async function search(flNumber: string, codeVersion: string | null): Promise<{ html: string; versions: string[] }> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const page = await fetch(SEARCH_URL, { headers: { "User-Agent": USER_AGENT }, signal, cache: "no-store" });
  if (!page.ok) throw new Error(`search page ${page.status}`);
  const html = await page.text();
  const versions = codeVersions(html);
  const form = formFields(html);
  if (!("__VIEWSTATE" in form)) throw new Error("search form changed");
  form["__EVENTTARGET"] = "lnkSearch";
  form["__EVENTARGUMENT"] = "";
  form["txtAppNum:txtTextbox"] = flNumber;
  if (codeVersion && versions.includes(codeVersion)) form["lstCodeVersion:drpCustomDropdown"] = codeVersion;
  const res = await fetch(SEARCH_URL, {
    method: "POST",
    headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded", Cookie: cookiesFrom(page), Referer: SEARCH_URL },
    body: new URLSearchParams(form).toString(),
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`search ${res.status}`);
  const out = await res.text();
  if (/System Error/i.test(out) && !/grdReport/i.test(out)) throw new Error("site error");
  return { html: out, versions };
}

/** Look one approval up on the site (no cache). Throws if the site can't be reached or read. */
export async function fetchFbcStatus(number: string, revision: string, codeEditionYear: number | null): Promise<FbcResult> {
  const fl = digits(number);
  // The search filters by code version; try the approval's own edition first, then the current one.
  const tries = [...new Set([codeEditionYear ? String(codeEditionYear) : null, "2023", "2026"].filter((v): v is string => !!v))];
  let last: ReturnType<typeof pickRow> = { status: "not_found", row: null, shown: "not found" };
  for (const v of tries) {
    const { html, versions } = await search(fl, v);
    if (!versions.includes(v)) continue;
    last = pickRow(resultRows(html), fl, revision);
    if (last.status !== "not_found") break;
  }
  return { status: last.status, shown: last.shown, application: last.row?.application ?? null, manufacturer: last.row?.manufacturer ?? null, checkedAt: new Date().toISOString() };
}

/** Cached lookup. Returns "unreachable" when the site can't be read and nothing usable is cached. */
export async function lookupFbc(admin: SupabaseClient, a: { number: string; revision: string; codeEditionYear: number | null }): Promise<FbcLookup> {
  const fl = digits(a.number);
  if (!/^\d{3,6}$/.test(fl)) return { status: "other", shown: "not a valid FL number" };
  const revision = a.revision.trim().toUpperCase();
  const { data: cached } = await admin.from("fbc_lookups").select("status, raw_status, checked_at").eq("fl_number", fl).eq("revision", revision).maybeSingle();
  if (cached && Date.now() - Date.parse(cached.checked_at) < (FRESH_MS[cached.status] ?? DEFAULT_FRESH_MS)) return toLookup(cached.status, cached.raw_status);
  try {
    const r = await fetchFbcStatus(fl, revision, a.codeEditionYear);
    await admin.from("fbc_lookups").upsert({ fl_number: fl, revision, status: r.status, raw_status: r.shown, matched_application: r.application, manufacturer: r.manufacturer, checked_at: r.checkedAt });
    return toLookup(r.status, r.shown);
  } catch (e) {
    console.warn(`floridabuilding.org lookup failed for FL${fl}: ${e instanceof Error ? e.message : e}`);
    // A stale "revoked" is still worth failing on; a stale "approved" is not worth passing on.
    if (cached && cached.status !== "approved") return toLookup(cached.status, cached.raw_status);
    return "unreachable";
  }
}

function toLookup(status: string, shown: string | null): FbcLookup {
  if (status === "not_found") return { status: "other", shown: "not found on floridabuilding.org" };
  return { status: status as Exclude<FbcStatus, "not_found">, shown: shown ?? status };
}
