// PermitDo operator tool: mark a contractor's license as verified after checking it on the
// state's DBPR license search (https://www.myfloridalicense.com). Contractors can't verify
// themselves (the database clears verified_at on any member edit), so this is the only path.
//
// Usage (from web/):  node scripts/verify-license.mjs <license-number>
//          or list:   node scripts/verify-license.mjs --pending
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const arg = process.argv[2];

if (!arg || arg === "--pending") {
  const { data, error } = await admin
    .from("licenses")
    .select("number, license_type, expires_on, verified_at, companies(name)")
    .or(`verified_at.is.null,verified_at.lt.${new Date(Date.now() - 30 * 86400000).toISOString()}`)
    .order("created_at");
  if (error) throw error;
  if (!data.length) console.log("No licenses waiting for verification.");
  for (const l of data) console.log(`${l.license_type} ${l.number}  expires ${l.expires_on}  ${l.companies?.name ?? ""}  ${l.verified_at ? "(stale)" : "(never verified)"}`);
  console.log("\nCheck each on DBPR, then run: node scripts/verify-license.mjs <license-number>");
} else {
  const { data, error } = await admin.from("licenses").update({ verified_at: new Date().toISOString() }).eq("number", arg).select("number, companies(name)");
  if (error) throw error;
  if (!data.length) console.log(`No license with number ${arg}.`);
  for (const l of data) console.log(`Verified ${l.number} for ${l.companies?.name ?? "?"}`);
}
