// Tenancy and authorization test (spec 0001 §6, S0 "done when"): two throwaway companies. Signed in
// as company A, try to read, write, delete and command company B's data on every table, in file
// storage and through every RPC, and check that office staff can't approve. Cleans up after itself.
// Usage (from web/): npm run test:tenancy
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(URL_, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const failures = [];
const pass = [];
const expect = (ok, what) => (ok ? pass : failures).push(what);
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};
const stamp = Date.now();
const PASSWORD = `Tenancy-${stamp}-x!`;
const created = { users: [], companies: [] };

async function makeCompany(tag) {
  const email = `tenancy-${tag}-${stamp}@test.invalid`;
  const user = must(await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true }), `user ${tag}`).user;
  created.users.push(user.id);
  const company = must(await admin.from("companies").insert({ name: `Tenancy ${tag}` }).select("id").single(), `company ${tag}`);
  created.companies.push(company.id);
  const member = must(await admin.from("members").insert({ company_id: company.id, user_id: user.id, role: "qualifier" }).select("id").single(), "member");
  const { data: jur } = await admin.from("jurisdiction_profiles").select("id, jurisdiction_id").limit(1).single();
  const job = must(await admin.from("jobs").insert({ company_id: company.id, jurisdiction_id: jur.jurisdiction_id, jurisdiction_profile_id: jur.id, address_line: `${tag} St`, city: "Miami", zip: "33135" }).select("id").single(), "job");
  const approval = must(await admin.from("product_approvals").insert({ company_id: company.id, job_id: job.id, source: "miami_dade_noa", number: `99-${tag}`, expires_on: "2030-01-01", hvhz_approved: true }).select("id").single(), "approval");
  const config = must(await admin.from("approval_configs").insert({ company_id: company.id, job_id: job.id, product_approval_id: approval.id, label: "T1", max_width_in: 50, max_height_in: 70, rated_pos_psf: 70, rated_neg_psf: 70 }).select("id").single(), "config");
  const opening = must(await admin.from("openings").insert({ company_id: company.id, job_id: job.id, mark: "W1", opening_type: "Single hung", width_in: 30, height_in: 40, required_pos_psf: 40, required_neg_psf: 40, approval_config_id: config.id }).select("id").single(), "opening");
  const path = `${company.id}/${job.id}/${"a".repeat(64)}.pdf`;
  must(await admin.storage.from("job-files").upload(path, new Blob(["%PDF-1.4 tenancy"], { type: "application/pdf" }), { upsert: true }), "file");
  const doc = must(await admin.from("documents").insert({ company_id: company.id, job_id: job.id, kind: "noa", storage_path: path, sha256: "a".repeat(64), page_count: 1 }).select("id").single(), "document");
  const { data: rs } = await admin.from("rule_sets").select("id").limit(1).single();
  const run = must(await admin.from("check_runs").insert({ company_id: company.id, job_id: job.id, rule_set_id: rs.id, jurisdiction_profile_id: jur.id, facts_hash: "x", job_version: 1 }).select("id").single(), "check run");
  const pkg = must(await admin.from("package_versions").insert({ company_id: company.id, job_id: job.id, version_no: 1, check_run_id: run.id, facts_hash: "x", snapshot: {}, content_sha256: "x" }).select("id").single(), "package");
  const engineer = must(await admin.from("engineer_items").insert({ company_id: company.id, job_id: job.id, opening_id: opening.id, rule_id: "MULLION_COVERED" }).select("id").single(), "engineer item");
  const request = must(await admin.from("permit_requests").insert({ company_id: company.id, created_by: user.id, permit_type: "fence", address: `${tag} Fayetteville St` }).select("id").single(), "permit request");
  const client = createClient(URL_, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  must(await client.auth.signInWithPassword({ email, password: PASSWORD }), `sign in ${tag}`);
  return { client, user, company: company.id, member: member.id, job: job.id, approval: approval.id, config: config.id, opening: opening.id, doc: doc.id, path, pkg: pkg.id, engineer: engineer.id, request: request.id, email };
}

try {
  const A = await makeCompany("a");
  const B = await makeCompany("b");
  const a = A.client;

  // ---------------------------------------------------------------- reads: A sees nothing of B
  const byCompany = ["jobs", "documents", "product_approvals", "approval_configs", "openings", "check_runs", "engineer_items", "package_versions", "members", "licenses", "insurance_certs", "extracted_fields", "findings", "permits", "review_rounds", "comment_letters", "comments", "replies", "deadlines", "audit_events", "member_invites", "form_fills", "permit_charges", "permit_requests"];
  for (const t of byCompany) {
    const { data, error } = await a.from(t).select("*").eq("company_id", B.company);
    expect(!error ? data.length === 0 : true, `read ${t}: A sees none of B's rows`);
  }
  const { data: cb } = await a.from("companies").select("id").eq("id", B.company);
  expect((cb ?? []).length === 0, "read companies: A can't see B");
  const { data: ownJobs } = await a.from("jobs").select("id").eq("company_id", A.company);
  expect((ownJobs ?? []).length === 1, "control: A sees its own job");
  for (const t of ["email_sends", "outbox_events"]) {
    const { data, error } = await a.from(t).select("*").limit(1);
    expect(!!error || (data ?? []).length === 0, `read ${t}: server-only table not readable`);
  }

  // ---------------------------------------------------------------- writes into B
  const inserts = {
    jobs: { company_id: B.company, jurisdiction_id: (await admin.from("jobs").select("jurisdiction_id, jurisdiction_profile_id").eq("id", B.job).single()).data.jurisdiction_id, jurisdiction_profile_id: (await admin.from("jobs").select("jurisdiction_profile_id").eq("id", B.job).single()).data.jurisdiction_profile_id, address_line: "x", city: "x", zip: "33135" },
    product_approvals: { company_id: B.company, job_id: B.job, source: "miami_dade_noa", number: "1-1", hvhz_approved: true },
    openings: { company_id: B.company, job_id: B.job, mark: "W9", opening_type: "x", width_in: 1, height_in: 1, required_pos_psf: 1, required_neg_psf: 1 },
    documents: { company_id: B.company, job_id: B.job, kind: "other", storage_path: "x", sha256: "b".repeat(64) },
    // A's company id pointing at B's job: the composite foreign keys must refuse it
    openings_cross: { company_id: A.company, job_id: B.job, mark: "W8", opening_type: "x", width_in: 1, height_in: 1, required_pos_psf: 1, required_neg_psf: 1 },
  };
  for (const [name, row] of Object.entries(inserts)) {
    const { error } = await a.from(name.replace("_cross", "")).insert(row);
    expect(!!error, `insert ${name}: refused`);
  }
  for (const [t, id, patch] of [["openings", B.opening, { width_in: 99 }], ["jobs", B.job, { city: "hacked" }], ["product_approvals", B.approval, { number: "hacked" }], ["engineer_items", B.engineer, { document_id: B.doc }]]) {
    const { data } = await a.from(t).update(patch).eq("id", id).select("id");
    expect((data ?? []).length === 0, `update ${t}: no B rows changed`);
  }
  for (const [t, id] of [["openings", B.opening], ["approval_configs", B.config]]) {
    const { data } = await a.from(t).delete().eq("id", id).select("id");
    expect((data ?? []).length === 0, `delete ${t}: no B rows deleted`);
  }
  const { data: still } = await admin.from("openings").select("width_in").eq("id", B.opening).single();
  expect(Number(still.width_in) === 30, "B's opening is unchanged");
  // server-only writes
  for (const t of ["check_runs", "findings", "package_versions", "deadlines", "extracted_fields", "replies", "email_sends"]) {
    const { error } = await a.from(t).insert({ company_id: A.company });
    expect(!!error, `insert ${t}: members can't write verdict/server tables`);
  }

  // ---------------------------------------------------------------- storage
  const dl = await a.storage.from("job-files").download(B.path);
  expect(!!dl.error, "storage: A can't download B's file");
  const up = await a.storage.from("job-files").upload(`${B.company}/${B.job}/${"c".repeat(64)}.pdf`, new Blob(["x"], { type: "application/pdf" }));
  expect(!!up.error, "storage: A can't upload into B's folder");
  const ownDl = await a.storage.from("job-files").download(A.path);
  expect(!ownDl.error, "control: A can download its own file");
  const signed = await a.storage.from("job-files").createSignedUrl(B.path, 60);
  expect(!!signed.error, "storage: A can't sign a link to B's file");

  // ---------------------------------------------------------------- commands
  const rpcRefused = async (fn, args, what) => {
    const { error } = await a.rpc(fn, args);
    expect(!!error, what);
  };
  await rpcRefused("approve_package", { p_package_version_id: B.pkg, p_expected_job_version: 1 }, "rpc approve_package on B: refused");
  await rpcRefused("record_submission", { p_package_version_id: B.pkg, p_submitted_on: "2026-11-29", p_portal_confirmation: null }, "rpc record_submission on B: refused");
  await rpcRefused("acknowledge_engineer_item", { p_id: B.engineer }, "rpc acknowledge_engineer_item on B: refused");
  await rpcRefused("mark_permit_issued", { p_job: B.job, p_permit_no: "X", p_issued_on: "2026-11-29" }, "rpc mark_permit_issued on B: refused");
  await rpcRefused("remove_member", { p_member: B.member }, "rpc remove_member on B: refused");
  await rpcRefused("record_check_run", { p_job: B.job, p_expected_job_version: 1, p_rule_set_version: "fl-hvhz-openings-1.0.0", p_findings: [] }, "rpc record_check_run: server only");
  await rpcRefused("create_package_draft", { p_job: A.job, p_user: A.user.id, p_expected_job_version: 1, p_snapshot: {}, p_content_sha256: "x" }, "rpc create_package_draft: server only");
  const { data: members } = await a.rpc("company_members", { p_company: B.company });
  expect((members ?? []).length === 0, "rpc company_members(B): returns nothing");

  // ---------------------------------------------------------------- permits and Quick fill (migration 1700): server only
  await rpcRefused("claim_permit", { p_company: A.company, p_subject_type: "job", p_subject_id: A.job, p_monthly_limit: 100 }, "rpc claim_permit: server only");
  await rpcRefused("record_permit_payment", { p_company: A.company, p_subject_type: "job", p_subject_id: A.job, p_session: "cs_fake" }, "rpc record_permit_payment: server only");
  const { error: chargeIns } = await a.from("permit_charges").insert({ company_id: A.company, subject_type: "job", subject_id: A.job, paid_via: "payment" });
  expect(!!chargeIns, "insert permit_charges directly (free permit): refused");
  const { error: fillIns } = await a.from("form_fills").insert({ company_id: A.company, form_kind: "builtin", form_id: "x", title: "x" });
  expect(!!fillIns, "insert form_fills directly: refused");
  // the server can't be tricked into charging one company's permit to another
  const { error: crossClaim } = await admin.rpc("claim_permit", { p_company: A.company, p_subject_type: "job", p_subject_id: B.job, p_monthly_limit: 100 });
  expect(crossClaim?.message === "NOT_FOUND", `claim_permit for B's job under A: NOT_FOUND (got ${crossClaim?.message})`);
  const { data: planB } = await a.from("companies").update({ plan: "contractor_pro" }).eq("id", A.company).select("id");
  expect((planB ?? []).length === 0, "member can't give itself Contractor Pro");

  // ---------------------------------------------------------------- NC permit chats and onboarding (migration 1800)
  const { data: ownReq } = await a.from("permit_requests").select("id").eq("company_id", A.company);
  expect((ownReq ?? []).length === 1, "control: A sees its own permit request");
  const { error: reqIns } = await a.from("permit_requests").insert({ company_id: A.company, permit_type: "fence" });
  expect(!!reqIns, "insert permit_requests directly: refused (server writes only)");
  for (const id of [A.request, B.request]) {
    const { data } = await a.from("permit_requests").update({ status: "ready" }).eq("id", id).select("id");
    expect((data ?? []).length === 0, `update permit_requests ${id === A.request ? "own" : "B's"}: refused`);
  }
  const { data: reqDel } = await a.from("permit_requests").delete().eq("id", B.request).select("id");
  expect((reqDel ?? []).length === 0, "delete B's permit request: refused");
  const { error: crossReq } = await admin.rpc("claim_permit", { p_company: A.company, p_subject_type: "request", p_subject_id: B.request, p_monthly_limit: 100 });
  expect(crossReq?.message === "NOT_FOUND", `claim_permit for B's request under A: NOT_FOUND (got ${crossReq?.message})`);
  await rpcRefused("save_company_onboarding", { p_company: B.company, p_trades: ["Fences"], p_counties: ["Wake"] }, "rpc save_company_onboarding on B: refused");
  const { error: ownOnb } = await a.rpc("save_company_onboarding", { p_company: A.company, p_trades: ["Fences"], p_counties: ["Wake"] });
  expect(!ownOnb, `control: A's license holder saves onboarding (${ownOnb?.message ?? "ok"})`);

  // ---------------------------------------------------------------- text reminders and FBC cache (migration 1400)
  await rpcRefused("set_my_sms", { p_company: B.company, p_phone: "+13055550123", p_opt_in: true }, "rpc set_my_sms in B: refused");
  const { data: bSms } = await a.rpc("my_sms", { p_company: B.company });
  expect((bSms ?? []).length === 0, "rpc my_sms(B): returns nothing");
  await rpcRefused("set_my_sms", { p_company: A.company, p_phone: "555-0123", p_opt_in: true }, "rpc set_my_sms: bad phone refused");
  await rpcRefused("set_my_sms", { p_company: A.company, p_phone: null, p_opt_in: true }, "rpc set_my_sms: opt-in needs a phone");
  const { error: smsErr } = await a.rpc("set_my_sms", { p_company: A.company, p_phone: "+13055550123", p_opt_in: true });
  const { data: mine } = await a.rpc("my_sms", { p_company: A.company });
  expect(!smsErr && mine?.[0]?.sms_opt_in === true && !!mine[0].sms_opt_in_at, "control: A opts in on its own row");
  const { data: m2 } = await a.from("members").update({ sms_opt_in: true }).eq("id", B.member).select("id");
  expect((m2 ?? []).length === 0, "update members.sms_opt_in directly: refused");
  const { data: fbc, error: fbcErr } = await a.from("fbc_lookups").select("*").limit(1);
  expect(!!fbcErr || (fbc ?? []).length === 0, "read fbc_lookups: server-only");
  const { error: fbcIns } = await a.from("fbc_lookups").insert({ fl_number: "12345", status: "approved" });
  expect(!!fbcIns, "insert fbc_lookups: refused");

  // ---------------------------------------------------------------- staff can't approve (I2)
  const staffEmail = `tenancy-staff-${stamp}@test.invalid`;
  const staff = must(await admin.auth.admin.createUser({ email: staffEmail, password: PASSWORD, email_confirm: true }), "staff").user;
  created.users.push(staff.id);
  must(await admin.from("members").insert({ company_id: A.company, user_id: staff.id, role: "staff" }), "staff member");
  const s = createClient(URL_, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  must(await s.auth.signInWithPassword({ email: staffEmail, password: PASSWORD }), "staff sign in");
  const { error: stErr } = await s.rpc("approve_package", { p_package_version_id: A.pkg, p_expected_job_version: 1 });
  expect(stErr?.message === "NOT_QUALIFIER", `staff approve_package: NOT_QUALIFIER (got ${stErr?.message})`);
  // company details on permit applications (migration 1600): license holder only, own company only
  const details = { p_address_line: "1 Hack St", p_city: "X", p_state: "FL", p_zip: "33101", p_phone: "1", p_email: "x@x.x", p_qualifier_name: "Hacker" };
  const { error: stCo } = await s.rpc("update_company_profile", { p_company: A.company, ...details });
  expect(stCo?.message === "NOT_QUALIFIER", `staff update_company_profile: NOT_QUALIFIER (got ${stCo?.message})`);
  const { error: crossCo } = await a.rpc("update_company_profile", { p_company: B.company, ...details });
  expect(!!crossCo, "rpc update_company_profile on B: refused");
  const { data: bCo } = await admin.from("companies").select("qualifier_name").eq("id", B.company).single();
  expect(bCo.qualifier_name === null, "B's company details unchanged");
  const { error: ownCo } = await a.rpc("update_company_profile", { p_company: A.company, ...details, p_qualifier_name: "Ana Ruiz" });
  expect(!ownCo, "control: A's license holder saves A's company details");
  const { error: stOnb } = await s.rpc("save_company_onboarding", { p_company: A.company, p_trades: ["Sheds"], p_counties: ["Wake"] });
  expect(stOnb?.message === "NOT_QUALIFIER", `staff save_company_onboarding: NOT_QUALIFIER (got ${stOnb?.message})`);
  const { data: coUpd } = await a.from("companies").update({ name: "renamed" }).eq("id", A.company).select("id");
  expect((coUpd ?? []).length === 0, "direct company update: refused");
  const { data: ownerB } = await a.from("jobs").update({ owner_phone: "1" }).eq("id", B.job).select("id");
  expect((ownerB ?? []).length === 0, "update B's job owner phone: refused");
  const { error: licErr } = await s.from("licenses").insert({ company_id: A.company, member_id: A.member, number: "X", license_type: "CGC", expires_on: "2030-01-01" });
  expect(!!licErr, "staff can't add a license");
  // qualifier without a verified license can't approve (G1)
  const { error: qErr } = await a.rpc("approve_package", { p_package_version_id: A.pkg, p_expected_job_version: 1 });
  expect(qErr?.message === "CREDENTIALS_INACTIVE", `qualifier with no verified license: CREDENTIALS_INACTIVE (got ${qErr?.message})`);
} catch (e) {
  failures.push(`TEST STOPPED: ${e.message}`);
} finally {
  for (const c of created.companies) {
    await admin.from("engineer_items").delete().eq("company_id", c);
    await admin.from("package_versions").delete().eq("company_id", c); // drafts only, so deletable
    const { data: files } = await admin.storage.from("job-files").list(c);
    for (const dir of files ?? []) {
      const { data: inner } = await admin.storage.from("job-files").list(`${c}/${dir.name}`);
      if (inner?.length) await admin.storage.from("job-files").remove(inner.map((f) => `${c}/${dir.name}/${f.name}`));
    }
    await admin.from("companies").delete().eq("id", c);
  }
  for (const u of created.users) await admin.auth.admin.deleteUser(u);
  console.log(`${pass.length} checks passed`);
  console.log(failures.length ? `\nFAILED (${failures.length}):\n- ${failures.join("\n- ")}` : "All tenancy and authorization checks passed.");
  process.exitCode = failures.length ? 1 : 0;
}
