// Creates a ready-to-use test account: a confirmed login, a company that has finished onboarding
// (Wake County, fences and sheds), and Contractor Pro switched on so downloads work without Stripe.
// Usage (from web/): node scripts/create-test-account.mjs <email> <password>
// Remove it later with: npm run delete-company -- <email> --yes
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const [email, password] = process.argv.slice(2);
if (!email || !password) {
  console.error("Usage: node scripts/create-test-account.mjs <email> <password>");
  process.exit(1);
}
const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

const { user } = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), "user");
const company = must(
  await admin
    .from("companies")
    .insert({
      name: "Test Fence & Shed Co",
      qualifier_name: "Test Contractor",
      phone: "(919) 555-0100",
      email,
      address_line: "100 Test St",
      city: "Raleigh",
      state: "NC",
      zip: "27601",
      trades: ["Fences", "Sheds and outbuildings"],
      service_counties: ["Wake"],
      onboarded_at: new Date().toISOString(),
      plan: "contractor_pro",
      plan_status: "active",
    })
    .select("id")
    .single(),
  "company",
);
must(await admin.from("members").insert({ company_id: company.id, user_id: user.id, role: "qualifier" }), "member");
console.log(`Created ${email} (company ${company.id})`);
