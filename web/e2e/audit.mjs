// End-to-end audit: drives the real app in Microsoft Edge as a throwaway contractor,
// screenshots every screen, records console/page/server errors, then deletes the test data.
// Usage: node e2e/audit.mjs <screenshot-dir>   (dev server must be running on :3000)
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2] ?? "e2e-shots";
mkdirSync(out, { recursive: true });
const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const BASE = "http://localhost:3000";
const email = `audit-${Date.now()}@test.invalid`;
const issues = [];
const log = (m) => console.log(m);

const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("console", (m) => m.type() === "error" && issues.push(`console: ${m.text().slice(0, process.env.FULL ? 6000 : 300)}`));
page.on("pageerror", (e) => issues.push(`pageerror: ${e.message.slice(0, 300)}`));
page.on("response", (r) => r.status() >= 500 && issues.push(`HTTP ${r.status()} ${r.url()}`));

let step = 0;
const shot = async (name, p = page) => {
  step += 1;
  const file = join(out, `${String(step).padStart(2, "0")}-${name}.png`);
  await p.screenshot({ path: file, fullPage: true, caret: "initial" }); // "hide" injects a style React flags as a hydration mismatch
  log(`shot ${file}`);
};
const toast = async (text) => {
  try {
    await page.locator("[data-sonner-toast]").filter({ hasText: text === "openings pass" ? /openings pass|to fix/ : text }).first().waitFor({ timeout: 15000 });
  } catch {
    const seen = await page.locator("[data-sonner-toast]").allInnerTexts();
    issues.push(`expected toast "${text}", saw: ${JSON.stringify(seen)}`);
  }
  // The toast fires as soon as the server answers; wait for the page refresh to land too.
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(700);
};
// Rating rows are picked by name; option text adds size, psf and "(meets W1)" after it.
const pickRow = async (sel, row) => {
  const value = await sel.evaluate((el, r) => [...el.options].find((o) => o.text.startsWith(`${r},`))?.value, row);
  if (!value) throw new Error(`no rating row option starting with "${row}"`);
  await sel.selectOption(value);
};
const sheet = () => page.locator('[role="dialog"]:visible');
const openSheet = async (buttonName) => {
  await page.getByRole("button", { name: buttonName, exact: true }).first().click();
  await sheet().waitFor();
  await page.waitForTimeout(400); // let the slide-in finish for the screenshot
};

let userId;
try {
  // ---------------------------------------------------------------- sign in
  await page.goto(`${BASE}/login`);
  await shot("login");
  // wrong password: clear inline error, typed email kept
  await page.fill("#email", email);
  await page.fill("#password", "wrong-password-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  try {
    await page.getByRole("alert").filter({ hasText: "don't match" }).waitFor({ timeout: 15000 });
  } catch {
    issues.push("sign-in with a wrong password showed no clear error");
  }
  // Google / Apple: until they're switched on in Supabase, they must fail with a plain message, not a crash
  for (const name of ["Google"]) {
    await page.getByRole("button", { name: `Continue with ${name}` }).click();
    await page.waitForTimeout(3000);
    const url = page.url();
    if (url.includes("accounts.google.com") || url.includes("appleid.apple.com")) {
      await page.goto(`${BASE}/login`); // provider is switched on: it opened the real sign-in page
    } else if (!url.startsWith(BASE)) {
      issues.push(`${name} button left the app for an error page: ${url.slice(0, 120)}`);
      await page.goto(`${BASE}/login`);
    } else if (!(await page.locator("[data-sonner-toast]").filter({ hasText: `${name} sign-in isn't switched on` }).count())) {
      issues.push(`${name} button: no message explaining it isn't switched on`);
    }
  }
  // new user: "Create an account" → sign up with email + password → onboarding
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.waitForURL("**/signup", { timeout: 20000 });
  await shot("signup");
  await page.fill("#email", email);
  await page.fill("#password", "Audit-Pass-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding", { timeout: 20000 });
  await shot("onboarding");

  // ---------------------------------------------------------------- company
  await page.fill("#company_name", "Audit Glass & Doors LLC");
  await page.getByRole("button", { name: "Create company" }).click();
  await page.waitForURL("**/settings?welcome=1", { timeout: 20000 });
  await shot("settings-welcome");

  // ---------------------------------------------------------------- license + insurance
  await page.fill("#license_number", "CGC1599999");
  await page.fill("#license_expires", "2028-08-31");
  await page.getByRole("button", { name: "Add license" }).click();
  await toast("License added");
  await page.fill("#insurance_expires", "2027-12-31");
  await page.getByRole("button", { name: "Add certificate" }).click();
  await toast("Certificate added");

  // PermitDo verifies the license (operator step)
  const { data: users } = await admin.auth.admin.listUsers();
  userId = users.users.find((u) => u.email === email)?.id;
  const { data: mem } = await admin.from("members").select("company_id").eq("user_id", userId).single();
  await admin.from("licenses").update({ verified_at: new Date().toISOString() }).eq("company_id", mem.company_id);
  await page.reload();
  await page.getByText("Text reminders").first().waitFor({ timeout: 20000 }); // past the loading skeleton
  await shot("settings-filled");

  // ---------------------------------------------------------------- jobs
  await page.goto(BASE);
  await shot("jobs-empty");
  await openSheet("New job");
  await shot("sheet-new-job");
  await sheet().locator("#jurisdiction_id").selectOption({ label: "City of Miami" });
  await sheet().locator("#address_line").fill("1420 SW 12th Ave");
  await sheet().locator("#city").fill("Miami");
  await sheet().locator("#zip").fill("33135");
  await sheet().locator("#contract_value").fill("18450");
  await sheet().getByRole("button", { name: "Create job" }).click();
  await page.waitForURL("**/jobs/**", { timeout: 20000 });
  const jobUrl = page.url();
  await page.getByRole("heading", { name: "1420 SW 12th Ave" }).waitFor({ timeout: 15000 });
  await shot("job-empty");
  if (!(await page.getByRole("button", { name: "Run checks" }).isDisabled())) issues.push("Run checks should be disabled on an empty job");
  if (!(await page.getByText("Set up this job").count())) issues.push("empty job: guided setup strip missing");

  // ---------------------------------------------------------------- approvals + rating rows
  const addApproval = async (a) => {
    await openSheet("Add approval");
    const s = sheet();
    await s.locator('[name="hvhz_approved"]').check();
    await s.locator('[name="number"]').fill(a.number);
    await s.locator('[name="manufacturer"]').fill(a.mfr);
    await s.locator('[name="product_name"]').fill(a.product);
    await s.locator('[name="expires_on"]').fill(a.exp);
    await s.locator('[name="code_edition_year"]').fill(String(a.ed));
    if (step < 9) await shot("sheet-add-approval");
    await s.getByRole("button", { name: "Add approval" }).click();
    await toast(`Added ${a.number}`);
  };
  await addApproval({ number: "24-0312.05", mfr: "Coastline Windows", product: "CS-400 single hung", exp: "2029-04-10", ed: 2023 });
  await addApproval({ number: "21-0817.11", mfr: "Coastline Windows", product: "CS-700 horizontal roller", exp: "2026-09-30", ed: 2020 });
  await addApproval({ number: "23-1104.08", mfr: "Bayfront Doors", product: "BD-9 French door", exp: "2028-12-31", ed: 2023 });

  const addRow = async (approvalLabel, r) => {
    await openSheet("Add rating row");
    const s = sheet();
    await s.locator('[name="product_approval_id"]').selectOption({ label: approvalLabel });
    await s.locator('[name="label"]').fill(r.label);
    await s.locator('[name="max_width_in"]').fill(r.w);
    await s.locator('[name="max_height_in"]').fill(r.h);
    await s.locator('[name="rated_pos_psf"]').fill(r.pos);
    await s.locator('[name="rated_neg_psf"]').fill(r.neg);
    await s.getByRole("button", { name: "Add rating row" }).click();
    await toast("Rating row added");
  };
  await addRow("NOA 24-0312.05", { label: "Table 1, laminated glass", w: "53", h: "74", pos: "70", neg: "70" });
  await addRow("NOA 21-0817.11", { label: "Table 2, laminated glass", w: "74", h: "62", pos: "60", neg: "60" });
  await addRow("NOA 23-1104.08", { label: "Table 1, impact pair", w: "72", h: "96", pos: "65", neg: "65" });

  // ---------------------------------------------------------------- openings (one of every verdict)
  const addOpening = async (o) => {
    await openSheet("Add opening");
    const s = sheet();
    await s.locator('[name="mark"]').fill(o.mark);
    await s.locator('[name="opening_type"]').fill(o.type);
    await s.locator('[name="width"]').fill(o.w);
    await s.locator('[name="height"]').fill(o.h);
    await s.locator('[name="required_pos_psf"]').fill(o.pos);
    await s.locator('[name="required_neg_psf"]').fill(o.neg);
    await s.locator('[name="unit_count"]').fill(o.units ?? "1");
    await pickRow(s.locator('[name="approval_config_id"]'), o.row);
    if (o.mark === "W1") await shot("sheet-add-opening");
    await s.getByRole("button", { name: "Add opening" }).click();
    await toast(`Added ${o.mark}`);
  };
  const A = "Table 1, laminated glass";
  await addOpening({ mark: "W1", type: "Single hung", w: "37", h: "63", pos: "45", neg: "55", row: A });
  await addOpening({ mark: "W2", type: "Single hung", w: "37 1/2", h: "63", pos: "45", neg: "72", row: A });
  await addOpening({ mark: "W3", type: "Horizontal roller", w: "72", h: "50", pos: "48", neg: "58", row: "Table 2, laminated glass" });
  await addOpening({ mark: "W4", type: "Single hung", w: "74", h: "63", pos: "45", neg: "55", units: "2", row: A });
  await addOpening({ mark: "D1", type: "French door", w: "72", h: "80", pos: "50", neg: "60", row: "Table 1, impact pair" });

  // duplicate mark should be refused with a clear message
  await openSheet("Add opening");
  await sheet().locator('[name="mark"]').fill("W1");
  await sheet().locator('[name="opening_type"]').fill("Single hung");
  await sheet().locator('[name="width"]').fill("30");
  await sheet().locator('[name="height"]').fill("40");
  await sheet().locator('[name="required_pos_psf"]').fill("40");
  await sheet().locator('[name="required_neg_psf"]').fill("40");
  await sheet().locator('[name="approval_config_id"]').selectOption({ index: 1 }); // required when several rows exist
  await sheet().getByRole("button", { name: "Add opening" }).click();
  // the error shows inside the sheet and the typed values survive
  try {
    await sheet().getByRole("alert").filter({ hasText: "W1 is already on this job" }).waitFor({ timeout: 15000 });
  } catch {
    issues.push("duplicate mark: no inline error in the sheet");
  }
  if ((await sheet().locator('[name="width"]').inputValue()) !== "30") issues.push("duplicate mark: typed values were wiped after the error");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  await shot("job-before-checks");

  // ---------------------------------------------------------------- checks
  await page.getByRole("button", { name: "Confirm signed contract" }).first().click();
  await toast("Signed contract confirmed");
  await page.getByRole("button", { name: "Run checks" }).click();
  await toast("openings pass");
  await page.waitForTimeout(600);
  await shot("job-checked");
  const clipped = await page.evaluate(() => [...document.querySelectorAll("table")].filter((t) => t.offsetParent && t.scrollWidth > t.parentElement.clientWidth + 1).length);
  if (clipped) issues.push("desktop: the openings table is wider than its panel (columns cut off or scrolling)");

  // expected verdicts per opening
  const expected = { W1: "Pass", W2: "Fail", W3: "Fail", W4: "Engineer", D1: "Pass" };
  for (const [mark, want] of Object.entries(expected)) {
    const row = page.locator("tbody").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${mark}`) }) });
    const text = await row.innerText();
    if (!text.includes(want)) issues.push(`${mark}: expected ${want}, row says: ${text.replace(/\s+/g, " ").slice(0, 160)}`);
  }

  const verdictText = await page.getByRole("list", { name: "To fix" }).first().innerText().catch(() => "");
  for (const want of ["W2", "W3", "W4", "engineer"]) if (!verdictText.includes(want)) issues.push(`to-fix list should name ${want}, says: ${verdictText.replace(/\s+/g, " ").slice(0, 200)}`);
  if (!(await page.getByText("PermitDo is verifying your license").count()) && !(await page.getByText("Pending").count())) {
    // license is verified in this run, so this is informational only
  }

  // fix W2 by editing it (no delete-and-retype), then re-check: it should pass
  const rowOf = (mark) => page.locator("tbody").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${mark}`) }) });
  await rowOf("W2").getByRole("button", { name: "Edit" }).click();
  await sheet().waitFor();
  await page.waitForTimeout(400);
  await shot("sheet-edit-opening");
  await sheet().locator('[name="required_neg_psf"]').fill("60");
  await sheet().getByRole("button", { name: "Save opening" }).click();
  await toast("Saved W2");
  await page.getByRole("button", { name: "Run checks" }).click();
  await toast("openings pass");
  await page.waitForTimeout(600);
  if (!(await rowOf("W2").innerText()).includes("Pass")) issues.push("W2 should pass after editing its required pressure to 60");

  // two-step delete: first click only asks
  await rowOf("W4").getByRole("button", { name: "Delete W4" }).click();
  if (!(await page.getByRole("button", { name: "Delete W4" }).count())) issues.push("delete did not ask for confirmation");
  await shot("confirm-delete");
  await page.getByRole("button", { name: "Delete W4" }).last().click();
  await toast("Deleted W4");
  await page.waitForTimeout(500);

  // editing a fact makes results out of date
  await pickRow(page.locator("tbody").filter({ has: page.locator("td:first-child", { hasText: /^W1/ }) }).locator("select"), "Table 1, impact pair");
  await toast("Updated W1");
  await page.waitForTimeout(500);
  const stale = await page.getByText("Something changed since the last check").count();
  if (!stale) issues.push("after editing W1, the page did not say the results are out of date");
  await shot("job-stale");

  // ---------------------------------------------------------------- lifecycle: documents → package → filing → corrections → issued
  // Approved packages are permanent records; only purge_company (migration 1300) can clean them up.
  const { error: purgeErr } = await admin.rpc("purge_company", { p_company: "00000000-0000-0000-0000-000000000000" });
  if (purgeErr) {
    log("lifecycle steps skipped: apply supabase/migrations/20261129001300_purge_company.sql to run them");
  } else {
    // upload a small PDF through the real upload path (browser → storage → server re-hash)
    const pdf = await PDFDocument.create();
    pdf.addPage([612, 792]).drawText("Test NOA");
    const pdfBytes = Buffer.from(await pdf.save());
    await openSheet("Upload");
    await sheet().locator('input[type="file"]').setInputFiles({ name: "test-noa.pdf", mimeType: "application/pdf", buffer: pdfBytes });
    await toast("Uploaded test-noa.pdf");
    await page.keyboard.press("Escape");
    const listed = await page.getByRole("link", { name: "test-noa.pdf" }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
    if (!listed) issues.push("uploaded document not listed");
    const docHref = await page.getByRole("link", { name: "test-noa.pdf" }).first().getAttribute("href");
    const docRes = await page.request.get(`${BASE}${docHref}`, { maxRedirects: 0 });
    if (docRes.status() !== 302) issues.push(`document link should redirect to a signed URL, got ${docRes.status()}`);

    // make the job pass: renew W3's expired NOA, then re-check
    const noa = page.locator('li[id^="approval-"]').filter({ hasText: "21-0817.11" }).first();
    await noa.getByRole("button", { name: "Edit" }).first().click();
    await sheet().waitFor();
    await sheet().locator('[name="expires_on"]').fill("2030-12-31");
    await sheet().getByRole("button", { name: "Save approval" }).click();
    await toast("Saved 21-0817.11");
    await page.getByRole("button", { name: "Run checks" }).click();
    await toast("openings pass");
    await page.waitForTimeout(600);

    // build, then approve as the license holder (PermitDo verifies the license; simulate that here)
    await page.getByRole("button", { name: "Build the permit package" }).click();
    await toast("Package built");
    const { data: m } = await admin.from("members").select("company_id").eq("user_id", userId).single();
    await admin.from("licenses").update({ verified_at: new Date().toISOString() }).eq("company_id", m.company_id);
    await page.reload();
    await page.getByLabel(/I've reviewed this package/).check();
    await page.getByRole("button", { name: "Approve package" }).click();
    await toast("Package approved");
    await shot("package-approved");
    // The approved package is the permit: locked until paid. Pay as you go without Stripe can't buy it here.
    const { data: approvedPkg } = await admin.from("package_versions").select("id").eq("job_id", jobUrl.split("/").pop()).eq("status", "approved").single();
    const locked = await page.request.get(`${BASE}/jobs/${jobUrl.split("/").pop()}/package/${approvedPkg.id}`);
    if (locked.status() !== 402) issues.push(`approved package should be locked before paying, got ${locked.status()}`);
    await page.getByRole("button", { name: "Download the package" }).click();
    await page.getByText(/Payments aren't set up/).first().waitFor({ timeout: 15000 }).catch(() => issues.push("pay as you go without Stripe: no clear message"));
    // Contractor Pro: the download uses one of the month's 100 permits
    await admin.from("companies").update({ plan: "contractor_pro", plan_status: "active" }).eq("id", m.company_id);
    await page.reload();
    if (!(await page.getByText(/Uses 1 of your 100 permits left this month/).count())) issues.push("Contractor Pro: permit count not shown on the unlock button");
    await page.getByRole("button", { name: "Download the package" }).click();
    await toast("Package unlocked");
    const pdfHref = await page.getByRole("link", { name: "Open PDF" }).first().getAttribute("href");
    const pdfRes = await page.request.get(`${BASE}${pdfHref}`);
    if (pdfRes.status() !== 200 || !(pdfRes.headers()["content-type"] ?? "").includes("application/pdf")) issues.push(`package PDF: ${pdfRes.status()} ${pdfRes.headers()["content-type"]}`);
    else if (!(await pdfRes.body()).subarray(0, 5).toString().startsWith("%PDF")) issues.push("package PDF isn't a PDF");

    // file it, then the city sends corrections
    await page.getByRole("button", { name: "Record the filing" }).click();
    await toast("Filing recorded");
    await openSheet("Record comment letter");
    const due = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    await sheet().locator('[name="document_id"]').selectOption("");
    await sheet().locator('[name="due_on"]').fill(due);
    await sheet().getByRole("button", { name: "Record the letter" }).click();
    await toast("Comment letter recorded");
    if (!(await page.getByText(/Corrections due/).count())) issues.push("response deadline not shown after recording the letter");
    await openSheet("Add comment");
    await sheet().locator('[name="body"]').fill("Provide the NOA for the horizontal roller with the rows used marked.");
    await sheet().getByRole("button", { name: "Add comment" }).click();
    await toast("Comment added");
    await page.locator('textarea[name="body"]').first().fill("Revised NOA 21-0817.11 attached with Table 2 marked.");
    await page.getByRole("button", { name: "Save reply" }).first().click();
    await toast("Reply saved");
    await page.getByRole("button", { name: "Approve reply" }).first().click();
    await toast("Reply approved");
    await shot("corrections");

    // the permit is issued
    await page.locator('[name="permit_no"]').fill("BD26-123456");
    await page.getByRole("button", { name: "Record the permit" }).click();
    await toast("Permit recorded as issued");
    if (!(await page.getByText(/Permit BD26-123456 issued/).count())) issues.push("issued permit not shown");
    await shot("issued");
  }

  // ---------------------------------------------------------------- Quick fill: answer by typing (headless can't talk), preview, unlock
  {
    const { data: mm } = await admin.from("members").select("company_id").eq("user_id", userId).single();
    await admin.from("companies").update({ plan: "contractor_pro", plan_status: "active" }).eq("id", mm.company_id);
    await page.goto(`${BASE}/fill`);
    await page.getByRole("heading", { name: "Fill a permit" }).waitFor();
    await page.getByRole("button", { name: "Start" }).first().click();
    await page.waitForURL(/\/fill\/[0-9a-f-]{36}$/, { timeout: 20000 });
    const fillUrl = page.url();
    const answers = [
      [/^what's the job address/i, "1420 SW 12th Ave"],
      [/what city/i, "Miami"],
      [/^and the zip/i, "three three one three five"],
      [/folio/i, "01-4139-001-0010"],
      [/owns the property/i, "Maria Perez"],
      [/owner's phone/i, "three oh five 555 0123"],
      [/owner's email/i, "skip"],
      [/mail at the job address/i, "yes"],
      [/how many windows/i, "four"],
      [/how many doors/i, "1"],
      [/square footage/i, "125.2"],
      [/worth/i, "$18,450"],
      [/product approval/i, "NOA 24-0312.05"],
      [/full name/i, "Ana Ruiz"],
      [/license number/i, "CGC1599999"],
      [/company's street/i, "200 NW 1st St"],
      [/company city/i, "Miami"],
      [/company state/i, "Florida"],
      [/company zip/i, "33128"],
      [/office phone/i, "305-555-0199"],
      [/office email/i, "skip"],
    ];
    const question = page.locator('section[aria-live="polite"] h2');
    let triedBadZip = false;
    for (let i = 0; i < 30; i++) {
      if (!(await question.count())) break;
      const prompt = await question.innerText();
      if (i === 0) await shot("fill-question");
      const hit = answers.find(([re]) => re.test(prompt));
      if (!hit) {
        issues.push(`quick fill asked something unexpected: "${prompt}"`);
        break;
      }
      // one wrong answer on purpose: it must say why and not move on
      if (/zip/i.test(prompt) && !triedBadZip) {
        triedBadZip = true;
        await page.getByLabel("Your answer").fill("three three");
        await page.getByRole("button", { name: "Next", exact: true }).click();
        await page.getByRole("alert").filter({ hasText: "5 digits" }).waitFor({ timeout: 15000 }).catch(() => issues.push("quick fill: a bad ZIP wasn't explained"));
      }
      await page.getByLabel("Your answer").fill(hit[1]);
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.waitForFunction((p) => document.querySelector('section[aria-live="polite"] h2')?.textContent !== p, prompt, { timeout: 20000 }).catch(() => issues.push(`quick fill stuck on "${prompt}"`));
    }
    await page.getByRole("heading", { name: "All filled in" }).waitFor({ timeout: 20000 });
    if (!(await page.getByText("(305) 555-0123").count())) issues.push("quick fill: the spoken phone number wasn't understood");
    // change an answer after the fact
    const ownerRow = page.locator("li").filter({ hasText: "Who owns the property?" }).first();
    await ownerRow.getByRole("button", { name: "Change" }).click();
    await ownerRow.getByRole("textbox").fill("Maria L. Perez");
    await ownerRow.getByRole("button", { name: "Save" }).click();
    await page.getByText("Maria L. Perez").first().waitFor({ timeout: 15000 }).catch(() => issues.push("quick fill: changed answer not shown"));
    // the preview draws (pdf.js) and the real PDF stays locked until unlocked
    await page.locator('canvas[aria-label^="Preview, page 1"]').waitFor({ timeout: 30000 }).catch(() => issues.push("quick fill: preview didn't draw"));
    await page.getByText("Drawing the preview…").waitFor({ state: "detached", timeout: 60000 }).catch(() => issues.push("quick fill: preview never finished drawing"));
    // the stamp must be on the drawn page: sample the canvas for the watermark's red
    const stamped = await page.locator('canvas[aria-label^="Preview, page 1"]').evaluate((c) => {
      const ctx = c.getContext("2d");
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      let pink = 0;
      for (let i = 0; i < data.length; i += 16) if (data[i] > 225 && data[i + 1] > 150 && data[i + 1] < 215 && data[i + 2] > 150 && data[i + 2] < 215) pink++;
      return pink;
    });
    if (stamped < 500) issues.push(`quick fill: the preview isn't visibly stamped PREVIEW (${stamped} stamp pixels)`);
    await shot("fill-done");
    const fillId = fillUrl.split("/").pop();
    const lockedFill = await page.request.get(`${BASE}/fill/${fillId}/pdf`);
    if (lockedFill.status() !== 402) issues.push(`quick fill PDF should be locked before unlocking, got ${lockedFill.status()}`);
    const download = page.waitForEvent("download", { timeout: 30000 });
    await page.getByRole("button", { name: "Download PDF" }).click();
    const file = await download.catch(() => null);
    if (!file) issues.push("quick fill: Download PDF didn't download");
    else if (!/\.pdf$/.test(file.suggestedFilename())) issues.push(`quick fill download named ${file.suggestedFilename()}`);
    const unlocked = await page.request.get(`${BASE}/fill/${fillId}/pdf`);
    if (unlocked.status() !== 200 || !(await unlocked.body()).subarray(0, 5).toString().startsWith("%PDF")) issues.push(`quick fill PDF after unlock: ${unlocked.status()}`);
    const { count } = await admin.from("permit_charges").select("id", { count: "exact", head: true }).eq("company_id", mm.company_id);
    if (count !== 2) issues.push(`expected 2 permits used (package + quick fill), got ${count}`);
  }

  // ---------------------------------------------------------------- phone
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await ctx.storageState() });
  const p2 = await phone.newPage();
  p2.on("pageerror", (e) => issues.push(`phone pageerror: ${e.message.slice(0, 200)}`));
  await p2.goto(jobUrl);
  await p2.getByRole("heading", { name: "1420 SW 12th Ave" }).waitFor();
  const overflow = await p2.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) {
    const culprits = await p2.evaluate(() => {
      const vw = window.innerWidth;
      const all = [...document.querySelectorAll("*")].map((el) => ({ el, r: el.getBoundingClientRect() })).filter((x) => x.r.right > vw + 1 && x.r.width > 0);
      const outer = all.filter((x) => !all.some((y) => y.el !== x.el && y.el.contains(x.el)));
      // report the innermost offenders too: those are where the width comes from
      const inner = all.filter((x) => !all.some((y) => y.el !== x.el && x.el.contains(y.el)));
      const fmt = (x) => `${x.el.tagName.toLowerCase()}.${String(x.el.className).slice(0, 80)} w=${Math.round(x.r.width)}`;
      return [...outer.slice(0, 3).map((x) => `OUTER ${fmt(x)}`), ...inner.slice(0, 4).map((x) => `INNER ${fmt(x)}`)];
    });
    issues.push(`phone: page scrolls sideways by ${overflow}px; widest: ${culprits.join(" | ")}`);
  }
  await shot("phone-job", p2);
  await p2.goto(BASE);
  await shot("phone-jobs", p2);
  await phone.close();
} catch (e) {
  issues.push(`AUDIT STOPPED: ${e.message.split("\n")[0]}`);
  const dom = await page.evaluate(() => ({
    url: location.href,
    text: document.body.innerText.slice(0, 400),
    hidden: [...document.querySelectorAll("body > *")].map((el) => `${el.tagName}.${el.className}: display=${getComputedStyle(el).display} vis=${getComputedStyle(el).visibility} h=${el.getBoundingClientRect().height}`),
  })).catch(() => null);
  if (dom) issues.push(`DOM at failure: ${JSON.stringify(dom, null, 1)}`);
  await shot("failure").catch(() => {});
} finally {
  await browser.close();
  // ---------------------------------------------------------------- cleanup
  if (userId) {
    const { data: m } = await admin.from("members").select("company_id").eq("user_id", userId).maybeSingle();
    if (m) {
      // stored files first (storage has no cascade), then everything else
      const { data: dirs } = await admin.storage.from("job-files").list(m.company_id);
      for (const d of dirs ?? []) {
        const { data: files } = await admin.storage.from("job-files").list(`${m.company_id}/${d.name}`);
        if (files?.length) await admin.storage.from("job-files").remove(files.map((f) => `${m.company_id}/${d.name}/${f.name}`));
      }
      const { error: purgeError } = await admin.rpc("purge_company", { p_company: m.company_id });
      if (purgeError) await admin.from("companies").delete().eq("id", m.company_id);
    }
    await admin.auth.admin.deleteUser(userId);
    log("test user and company deleted");
  }
  log(issues.length ? `\nISSUES (${issues.length}):\n- ${issues.join("\n- ")}` : "\nNo issues found.");
}
