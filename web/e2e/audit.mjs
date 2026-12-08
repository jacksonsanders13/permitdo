// End-to-end audit of the North Carolina product in Microsoft Edge, as a throwaway contractor, against
// the real Wake County / City of Raleigh GIS: landing prompt → sign-up → onboarding → permit chat
// (shed that can't fit, fence that does) → site plan → preview → unlock → download. Screenshots every
// screen, records console/page/server errors, then deletes the test data.
// Usage: node e2e/audit.mjs <screenshot-dir>   (dev server must be running on :3000)
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const out = process.argv[2] ?? "e2e-shots";
mkdirSync(out, { recursive: true });
const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
/** The throwaway user's id, looked up page by page (listUsers returns one page at a time). */
async function findUser(address) {
  for (let pageNo = 1; pageNo < 50; pageNo++) {
    const { data } = await admin.auth.admin.listUsers({ page: pageNo, perPage: 200 });
    const hit = data?.users.find((u) => u.email === address);
    if (hit) return hit.id;
    if (!data || data.users.length < 200) return undefined;
  }
}
const BASE = "http://localhost:3000";
const email = `audit-${Date.now()}@test.invalid`;
const issues = [];
const log = (m) => console.log(m);

const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("console", (m) => m.type() === "error" && issues.push(`console: ${m.text().slice(0, 300)}`));
page.on("pageerror", (e) => issues.push(`pageerror: ${e.message.slice(0, 300)}`));
page.on("response", (r) => r.status() >= 500 && issues.push(`HTTP ${r.status()} ${r.url()}`));

let step = 0;
const shot = async (name, p = page) => {
  step += 1;
  const file = join(out, `${String(step).padStart(2, "0")}-${name}.png`);
  await p.screenshot({ path: file, fullPage: true, caret: "initial" });
  log(`shot ${file}`);
};
/** Waits for an assistant reply containing `text` (the chat answers after a server round-trip). */
const reply = async (text, timeout = 90000) => {
  try {
    await page.getByText(text).filter({ visible: true }).last().waitFor({ timeout });
  } catch {
    const onPage = await page.evaluate((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), text).catch(() => null);
    issues.push(`expected a reply containing "${text}" (in page text: ${onPage}, url: ${page.url()})`);
  }
};
const say = async (text) => {
  await page.getByRole("textbox", { name: "Message", exact: true }).fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
};

let userId;
try {
  // ---------------------------------------------------------------- landing → onboarding (signed out) with the prompt
  await page.goto(BASE);
  await page.getByRole("heading", { name: "Tell it the job, get the permit" }).waitFor();
  await shot("landing");
  await page.getByLabel("Describe the job").fill("10 by 12 shed in the back left corner at 1518 Fayetteville St");
  await page.getByRole("button", { name: "Check this job" }).click();
  await page.waitForURL("**/onboarding", { timeout: 20000 });
  if (!(await page.getByText(/Your first permit/).count())) issues.push("onboarding doesn't show the carried prompt");

  // ---------------------------------------------------------------- onboarding, one question at a time
  await page.getByLabel("Company name").fill("Audit Fence & Shed LLC");
  await shot("onboarding-1");
  await page.getByRole("button", { name: "Next", exact: true }).first().click();
  await page.getByRole("heading", { name: "Where do you work?" }).waitFor();
  await page.locator("form >> button:visible", { hasText: "Next" }).click();
  await page.getByRole("heading", { name: "What do you build?" }).waitFor();
  await page.getByLabel("Fences").check();
  await page.getByLabel("Sheds and outbuildings").check();
  await page.locator("form >> button:visible", { hasText: "Next" }).click();
  await page.getByLabel("License holder's full name").fill("Ana Ruiz");
  await page.getByLabel("Office phone").fill("(919) 555-0199");
  await page.locator("form >> button:visible", { hasText: "Next" }).click();
  await page.getByRole("heading", { name: "How do you want to pay?" }).waitFor();
  await page.getByRole("button", { name: /Pay as you go/ }).click();
  await shot("onboarding-plan");
  await page.getByRole("button", { name: "Create my account" }).click();

  // ---------------------------------------------------------------- the account comes last
  await page.waitForURL(/\/signup\?next=/, { timeout: 20000 });
  if (!(await page.getByText(/Audit Fence & Shed LLC is set up/).count())) issues.push("sign-up doesn't name the company from onboarding");
  await shot("signup");
  await page.fill("#email", email);
  await page.fill("#password", `Audit-${randomUUID()}`);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/permits/*", { timeout: 60000 });
  userId = await findUser(email);
  const { data: mem } = await admin.from("members").select("company_id").eq("user_id", userId).single();
  const { data: co } = await admin.from("companies").select("name, trades, service_counties, qualifier_name, phone, plan").eq("id", mem.company_id).single();
  if (co.qualifier_name !== "Ana Ruiz" || !co.trades.includes("Fences") || !co.service_counties.includes("Wake") || co.plan !== "payg") issues.push(`onboarding didn't save the profile: ${JSON.stringify(co)}`);

  // ---------------------------------------------------------------- the landing prompt went out on its own: a shed that can't fit
  await reply("Found it: 1518 Fayetteville St");
  await reply("How tall will it be at the peak?");
  await say("10 feet");
  await reply("the job worth");
  await say("$3,500");
  await reply("can't go on this lot");
  if (!(await page.getByText(/outbuildings already on the lot/).count())) issues.push("the shed refusal doesn't name the outbuildings rule");
  await shot("shed-refused");

  // ---------------------------------------------------------------- a fence that fits, start to finish
  await page.getByRole("link", { name: "Permits", exact: true }).click();
  await page.getByRole("heading", { name: "What permit do you need?" }).waitFor();
  await say("6 foot wood privacy fence around the backyard at 1518 fayetteville street");
  await page.waitForURL("**/permits/*", { timeout: 60000 });
  await reply("the job worth");
  await say("4200");
  await reply("Everything checks out");
  if (!(await page.locator('svg[aria-label="Site plan"]').count())) issues.push("no site plan drawn in the chat");
  await shot("fence-plan");
  // a change, then confirm
  await say("make it 8 feet tall");
  await reply("8 ft tall; the limit");
  await say("looks good");
  await reply("Your permit is ready");
  const requestUrl = page.url();
  const requestId = requestUrl.split("/").pop();
  const locked = await page.request.get(`${BASE}/permits/${requestId}/pdf`);
  if (locked.status() !== 402) issues.push(`package should be locked before paying, got ${locked.status()}`);
  // the finished permit lives in Plans
  await page.getByRole("link", { name: "Open it in Plans" }).click();
  await page.waitForURL(`**/plans/${requestId}`, { timeout: 30000 });
  const planUrl = page.url();
  await page.getByText("See the preview").click();
  await page.locator('canvas[aria-label^="Preview, page 1"]').waitFor({ timeout: 60000 }).catch(() => issues.push("the preview didn't draw"));
  await shot("fence-ready");
  // pay as you go: Stripe checkout when this server has Stripe keys, otherwise a clear message
  await page.getByRole("button", { name: "Download the permit package" }).click();
  const paid = await Promise.race([
    page.waitForURL(/checkout\.stripe\.com/, { timeout: 30000 }).then(() => "checkout"),
    page.getByText(/Payments aren't set up/).waitFor({ timeout: 30000 }).then(() => "message"),
  ]).catch(() => null);
  if (!paid) issues.push("pay as you go: neither Stripe checkout nor a clear message");
  if (paid === "checkout") await page.goto(planUrl);
  // Contractor Pro: uses one of the month's permits, then downloads
  await admin.from("companies").update({ plan: "contractor_pro", plan_status: "active" }).eq("id", mem.company_id);
  await page.reload();
  await page.getByText(/Uses 1 of your 100 permits/).waitFor({ timeout: 20000 }).catch(() => issues.push("Contractor Pro permit count not shown"));
  const download = page.waitForEvent("download", { timeout: 60000 });
  await page.getByRole("button", { name: "Download the permit package" }).click();
  const file = await download.catch(() => null);
  if (!file) issues.push("Download didn't download");
  const pdf = await page.request.get(`${BASE}/permits/${requestId}/pdf`);
  const body = await pdf.body();
  if (pdf.status() !== 200 || !body.subarray(0, 5).toString().startsWith("%PDF")) issues.push(`package after unlock: ${pdf.status()}`);

  // ---------------------------------------------------------------- Plans and Usage
  await page.goto(`${BASE}/plans`);
  await page.getByRole("heading", { name: "Plans", level: 1 }).waitFor();
  if (!(await page.getByText("Fence at 1518 Fayetteville St").count())) issues.push("Plans doesn't show the fence plan");
  if (!(await page.getByRole("link", { name: "Download the package" }).count())) issues.push("Plans: no download link for the paid permit");
  await shot("plans");
  await page.goto(`${BASE}/usage`);
  await page.getByRole("heading", { name: "Usage", level: 1 }).waitFor();
  if (!(await page.getByText(/1\s*of 100 used/).count())) issues.push("Usage doesn't show 1 of 100 permits used");
  if (!(await page.getByText("AI reading today").count())) issues.push("Usage: no AI meter");
  await shot("usage");

  // ---------------------------------------------------------------- chat history: search, delete, bought ones stay
  await page.goto(`${BASE}/chats`);
  await page.getByRole("heading", { name: "Chats", level: 1 }).waitFor();
  if ((await page.locator("main li").count()) < 2) issues.push("Chats doesn't list both chats");
  await page.getByLabel("Search chats").fill("Fence");
  await page.getByRole("button", { name: "Search" }).click();
  await page.waitForURL(/q=Fence/);
  await page.locator("main li").first().waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForLoadState("networkidle");
  if ((await page.locator("main li").count()) !== 1) issues.push(`search for Fence: ${await page.locator("main li").count()} rows`);
  if (await page.getByRole("button", { name: /^Delete Fence/ }).count()) issues.push("a bought permit can be deleted");
  await page.goto(`${BASE}/chats`);
  await page.getByRole("button", { name: /^Delete Shed/ }).click();
  await page.getByRole("button", { name: "Delete chat" }).click();
  await page.getByText("Chat deleted").waitFor({ timeout: 20000 }).catch(() => issues.push("deleting the shed chat: no confirmation"));
  const { count: left } = await admin.from("permit_requests").select("id", { count: "exact", head: true }).eq("company_id", mem.company_id);
  if (left !== 1) issues.push(`after deleting a chat, ${left} remain`);
  await shot("chats");
  await page.goto(requestUrl);

  // ---------------------------------------------------------------- an address outside Raleigh, and one that doesn't exist
  await page.getByRole("link", { name: "Permits", exact: true }).click();
  await page.getByRole("heading", { name: "What permit do you need?" }).waitFor();
  await say("fence at 999999 nowhere road");
  await page.waitForURL((u) => /\/permits\/[^/]+$/.test(u.pathname) && !u.pathname.endsWith(requestId), { timeout: 60000 });
  await reply("couldn't find");
  await shot("bad-address");

  // ---------------------------------------------------------------- phone
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await ctx.storageState() });
  const p2 = await phone.newPage();
  p2.on("pageerror", (e) => issues.push(`phone pageerror: ${e.message.slice(0, 200)}`));
  await p2.goto(requestUrl);
  await p2.getByText("Everything checks out").first().waitFor({ timeout: 30000 });
  const overflow = await p2.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) issues.push(`phone: page scrolls sideways by ${overflow}px`);
  await shot("phone-permit", p2);
  await p2.goto(BASE);
  await shot("phone-landing", p2);
  await phone.close();
} catch (e) {
  issues.push(`AUDIT STOPPED: ${e.message.split("\n")[0]}`);
  const dom = await page.evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 600) })).catch(() => null);
  if (dom) issues.push(`DOM at failure: ${JSON.stringify(dom, null, 1)}`);
  await shot("failure").catch(() => {});
} finally {
  await browser.close();
  userId ??= await findUser(email).catch(() => undefined); // a run that failed after sign-up still cleans up
  if (userId) {
    const { data: m } = await admin.from("members").select("company_id").eq("user_id", userId).maybeSingle();
    if (m) {
      const { error } = await admin.rpc("purge_company", { p_company: m.company_id });
      if (error) await admin.from("companies").delete().eq("id", m.company_id);
    }
    await admin.auth.admin.deleteUser(userId);
    log("test user and company deleted");
  }
  console.log(issues.length ? `\nISSUES (${issues.length}):\n- ${issues.join("\n- ")}` : "\nNo issues found.");
}
