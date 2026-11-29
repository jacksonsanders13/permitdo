// Permanently deletes a company: its jobs, documents (database rows AND stored files), packages,
// members and the license holder's login. For the demo account before launch, test accounts, and
// customers who close their account and ask for deletion. The audit log keeps its rows.
// Usage (from web/):  npm run delete-company -- someone@example.com            (shows what it would delete)
//                     npm run delete-company -- someone@example.com --yes      (deletes it)
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error("Usage: npm run delete-company -- <license holder's email> [--yes]");
  process.exit(1);
}
const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

let user = null;
for (let page = 1; !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase()) ?? null;
  if (data.users.length < 1000) break;
}
if (!user) {
  console.log(`No account with the email ${email}.`);
  process.exit(0);
}
const { data: memberships } = await db.from("members").select("company_id, role, companies(name)").eq("user_id", user.id);
const owned = (memberships ?? []).filter((m) => m.role === "qualifier");
for (const m of owned) {
  const { count } = await db.from("jobs").select("id", { count: "exact", head: true }).eq("company_id", m.company_id);
  console.log(`Company "${m.companies?.name}" (${m.company_id}): ${count ?? 0} jobs`);
}
console.log(`Login: ${email}${owned.length ? "" : " (not a license holder; only the login and memberships go)"}`);
if (flag !== "--yes") {
  console.log("\nNothing deleted. Run again with --yes to delete all of the above permanently.");
  process.exit(0);
}

async function removeFolder(prefix) {
  // Storage has no recursive delete: list each level and remove files, then recurse into folders.
  const { data, error } = await db.storage.from("job-files").list(prefix, { limit: 1000 });
  if (error) throw error;
  const files = data.filter((x) => x.id).map((x) => `${prefix}/${x.name}`);
  if (files.length) await db.storage.from("job-files").remove(files);
  for (const dir of data.filter((x) => !x.id)) await removeFolder(`${prefix}/${dir.name}`);
}

for (const m of owned) {
  await removeFolder(m.company_id);
  const { error } = await db.rpc("purge_company", { p_company: m.company_id });
  if (error) {
    // purge_company not installed yet (migration 1300): a company with approved packages can't be removed without it.
    const { error: e2 } = await db.from("companies").delete().eq("id", m.company_id);
    if (e2) throw new Error(`Couldn't delete company ${m.company_id}: ${e2.message}. Apply supabase/migrations/20261129001300_purge_company.sql first.`);
  }
  console.log(`Deleted company ${m.company_id}`);
}
await db.auth.admin.deleteUser(user.id);
console.log(`Deleted login ${email}`);
