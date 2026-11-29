// Creates (or resets) a demo contractor account with realistic sample data, so the whole flow can
// be tried without typing everything. All names, numbers and NOAs are made up.
// Usage (from web/): npm run seed-demo
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const EMAIL = "demo@permitdo.test";
const PASSWORD = "PermitDo-Demo-2026";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

// ---------------------------------------------------------------- reset
const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
const old = list.users.find((u) => u.email === EMAIL);
if (old) {
  const { data: m } = await db.from("members").select("company_id").eq("user_id", old.id);
  for (const row of m ?? []) {
    // jobs with approved packages can't be deleted (by design); a fresh demo never has those
    await db.from("companies").delete().eq("id", row.company_id);
  }
  await db.auth.admin.deleteUser(old.id);
}

// ---------------------------------------------------------------- account + company
const user = must(await db.auth.admin.createUser({ email: EMAIL, password: PASSWORD, email_confirm: true }), "create user").user;
const company = must(await db.from("companies").insert({ name: "Bayline Glass & Doors (demo)" }).select("id").single(), "company");
const member = must(await db.from("members").insert({ company_id: company.id, user_id: user.id, role: "qualifier" }).select("id").single(), "member");
must(await db.from("licenses").insert({ company_id: company.id, member_id: member.id, number: "CGC1529999", license_type: "CGC", expires_on: "2028-08-31", verified_at: new Date().toISOString() }), "license");
must(await db.from("insurance_certs").insert({ company_id: company.id, kind: "general_liability", expires_on: "2027-12-31" }), "insurance");

// ---------------------------------------------------------------- jurisdictions
const jur = async (code) => {
  const j = must(await db.from("jurisdictions").select("id").eq("code", code).single(), `jurisdiction ${code}`);
  const p = must(await db.from("jurisdiction_profiles").select("id").eq("jurisdiction_id", j.id).order("version", { ascending: false }).limit(1).single(), "profile");
  return { jurisdiction_id: j.id, jurisdiction_profile_id: p.id };
};

// ---------------------------------------------------------------- job 1: fully entered, not yet checked
const job1 = must(
  await db.from("jobs").insert({ company_id: company.id, ...(await jur("city-of-miami")), address_line: "1420 SW 12th Ave", city: "Miami", zip: "33135", folio: "01-4110-022-0450", contract_value_cents: 1845000 }).select("id").single(),
  "job 1",
);
const approval = async (a) => must(await db.from("product_approvals").insert({ company_id: company.id, job_id: job1.id, source: "miami_dade_noa", hvhz_approved: true, ...a }).select("id").single(), `approval ${a.number}`);
const row = async (approvalId, r) => must(await db.from("approval_configs").insert({ company_id: company.id, job_id: job1.id, product_approval_id: approvalId, ...r }).select("id").single(), `row ${r.label}`);

const cs400 = await approval({ number: "24-0312.05", manufacturer: "Coastline Windows", product_name: "CS-400 single hung", expires_on: "2029-04-10", code_edition_year: 2023 });
const cs700 = await approval({ number: "21-0817.11", manufacturer: "Coastline Windows", product_name: "CS-700 horizontal roller", expires_on: "2026-09-30", code_edition_year: 2020 });
const bd9 = await approval({ number: "23-1104.08", manufacturer: "Bayfront Doors", product_name: "BD-9 French door", expires_on: "2028-12-31", code_edition_year: 2023 });

const rowA = await row(cs400.id, { label: "Table 1, laminated glass", max_width_in: 53, max_height_in: 74, rated_pos_psf: 70, rated_neg_psf: 70 });
const rowA2 = await row(cs400.id, { label: "Table 2, laminated glass, higher rating", max_width_in: 48, max_height_in: 72, rated_pos_psf: 80, rated_neg_psf: 80 });
const rowB = await row(cs700.id, { label: "Table 2, laminated glass", max_width_in: 74, max_height_in: 62, rated_pos_psf: 60, rated_neg_psf: 60 });
const rowC = await row(bd9.id, { label: "Table 1, impact pair", max_width_in: 72, max_height_in: 96, rated_pos_psf: 65, rated_neg_psf: 65 });
void rowA2; // a better row exists for W2: picking it is one way to fix W2's failure

const opening = async (o) => must(await db.from("openings").insert({ company_id: company.id, job_id: job1.id, unit_count: 1, mulled: false, ...o }), `opening ${o.mark}`);
await opening({ mark: "W1", opening_type: "Single hung", width_in: 37, height_in: 63, width_text: "37", height_text: "63", required_pos_psf: 45, required_neg_psf: 55, wind_zone: 4, approval_config_id: rowA.id });
await opening({ mark: "W2", opening_type: "Single hung", width_in: 37.5, height_in: 63, width_text: "37 1/2", height_text: "63", required_pos_psf: 45, required_neg_psf: 72, wind_zone: 5, approval_config_id: rowA.id });
await opening({ mark: "W3", opening_type: "Horizontal roller", width_in: 72, height_in: 50, width_text: "72", height_text: "50", required_pos_psf: 48, required_neg_psf: 58, wind_zone: 4, approval_config_id: rowB.id });
await opening({ mark: "W4", opening_type: "Single hung", width_in: 74, height_in: 63, width_text: "74", height_text: "63", unit_count: 2, mulled: true, required_pos_psf: 45, required_neg_psf: 55, wind_zone: 4, approval_config_id: rowA.id });
await opening({ mark: "D1", opening_type: "French door", width_in: 72, height_in: 80, width_text: "72", height_text: "80", required_pos_psf: 50, required_neg_psf: 60, wind_zone: 4, approval_config_id: rowC.id });

// ---------------------------------------------------------------- job 2: empty, to try the guided setup
must(await db.from("jobs").insert({ company_id: company.id, ...(await jur("miami-dade-unincorporated")), address_line: "8840 NW 7th Ct", city: "Miami", zip: "33150", contract_value_cents: 9600000 / 10 }), "job 2");

console.log(`Demo ready.\n  Email:    ${EMAIL}\n  Password: ${PASSWORD}\n  Jobs:     1420 SW 12th Ave (filled in, not checked yet), 8840 NW 7th Ct (empty)`);
