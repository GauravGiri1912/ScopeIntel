/** Pictures for the README and the PDF, from the running app with recorded AI answers. Usage: node scripts/shots.mjs <folder> [url] */
import { chromium, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
const out = process.argv[2], url = process.argv[3] ?? "http://localhost:3200";
mkdirSync(out, { recursive: true });
const recorded = (f) => readFileSync(`tests/e2e/fixtures/${f}`, "utf8");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage();
await page.route("**/api/analyze", (r) => r.fulfill({ contentType: "application/x-ndjson", body: recorded("analyze.ndjson").replace(/("brief":\{"version":2,"id":")[^"]+/, `$1${randomUUID()}`) }));
for (const f of ["check", "reply"]) await page.route(`**/api/${f}`, (r) => r.fulfill({ contentType: "application/json", body: recorded(`${f}.json`) }));
const shot = async (name, p = page) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${name}.png` }); };
const go = async (v) => { await page.evaluate((x) => { location.hash = x; }, v); await page.mouse.move(1270, 5); await page.waitForTimeout(400); };
await page.goto(`${url}/new`); await page.getByRole("button", { name: "Bakery website" }).click(); await shot("landing");
await page.getByRole("button", { name: "Test this project" }).click(); await page.getByTestId("verdict").waitFor();
await go("overview"); await shot("overview-before"); await go("checks"); await shot("test"); await go("scope"); await shot("scope"); await go("client"); await shot("ask");
await page.getByRole("button", { name: "Make the client link" }).click();
const link = await page.getByRole("textbox", { name: "Client link" }).inputValue();
const phone = await (await browser.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 2 })).newPage();
await phone.goto(link); await phone.waitForTimeout(500);
for (const f of await phone.locator("form ol > li fieldset").all()) {
  if (await f.getByRole("radio").count() > 1) { await f.getByRole("radio").first().check(); continue; }
  await f.getByRole("textbox").fill(/pay/i.test(await f.innerText()) ? "Online, by UPI or card" : "Warm colours and big photos, like a cosy cafe");
}
await phone.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); }); await shot("client", phone);
await phone.evaluate(() => scrollTo(0, 560)); await shot("client-2", phone);
for (const x of await phone.getByRole("radio", { name: "Yes, that is fine" }).all()) await x.check();
await phone.getByLabel("Anything else, or anything that changed?").fill("The opening has moved to 20 March. And we also want a page for our baking classes.");
await phone.getByRole("button", { name: "Send answers" }).click(); await phone.getByText("Your answers are in").waitFor();
await page.getByRole("button", { name: "Read the answers and test again" }).first().click(); await page.getByTestId("round").waitFor(); await page.waitForTimeout(600);
await page.evaluate(() => scrollTo({ top: 60, behavior: "instant" })); await page.mouse.move(1270, 5); await shot("round");
await page.getByRole("button", { name: /Accept all/ }).click();
for (let i = 0; i < 5; i++) { const a = page.getByRole("button", { name: "Accept", exact: true }).first(); if (!(await a.count())) break; await a.click(); }
await page.waitForTimeout(9500); await go("overview"); await shot("overview"); await go("brief"); await shot("brief");
await browser.close();
