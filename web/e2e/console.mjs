// Print every console message (untruncated) for one page. Usage: node e2e/console.mjs /login
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && console.log(`[${m.type()}] ${m.text()}\n`));
page.on("pageerror", (e) => console.log(`[pageerror] ${e.message}\n`));
await page.goto(`http://localhost:3000${process.argv[2] ?? "/login"}`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await browser.close();
