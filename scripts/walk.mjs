/** Walks the whole flow in a real browser with the real AI, and saves pictures plus every AI answer. Usage: node scripts/walk.mjs <folder> [url] */
import { chromium, devices } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const out = process.argv[2] ?? "test-results/walk", url = process.argv[3] ?? "http://localhost:3200";
mkdirSync(out, { recursive: true });
const t0 = Date.now(), say = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...x);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
const page = await ctx.newPage();
const watch = (p, who) => { p.on("console", (m) => { if (m.type() === "error") say(who, "CONSOLE", m.text().slice(0, 300)); }); p.on("pageerror", (e) => say(who, "PAGEERROR", e.message.slice(0, 300))); };
watch(page, "app");
page.on("response", async (r) => { const m = /\/api\/(analyze|reply|check)$/.exec(r.url()); if (m) { say(m[1], r.status()); if (r.ok()) writeFileSync(`${out}/${m[1]}.txt`, await r.text().catch(() => "")); } });
const shot = (name, p = page, full = true) => p.screenshot({ path: `${out}/${name}.png`, fullPage: full });
const tab = async (name) => { await page.getByRole("navigation", { name: "Project" }).getByRole("link", { name: new RegExp(`^${name}`) }).click(); await page.waitForTimeout(500); };

await page.goto(`${url}/new`); await page.getByRole("button", { name: "Bakery website" }).click();
await shot("01-landing", page, false);
await page.getByRole("button", { name: "Test this project" }).click();
await page.waitForTimeout(6000); await shot("02-working", page, false);
await page.waitForURL(/\/p\//, { timeout: 90000 }); await page.getByTestId("verdict").waitFor(); await page.waitForTimeout(900);
say("verdict:", await page.getByTestId("verdict").innerText()); await shot("03-overview");
await tab("Scope"); await shot("04-scope"); await tab("Test"); await shot("05-test"); await tab("Client"); await shot("06-client");
await page.getByLabel("Your name, as the client sees it").fill("Gaurav");
await page.getByRole("button", { name: "Make the client link" }).click();
const link = await page.getByRole("textbox", { name: "Client link" }).inputValue(); say("link made", link.replace(/c\/.*/, "c/…")); await shot("07-link");

const phone = await browser.newContext({ ...devices["Pixel 7"] }); const c = await phone.newPage(); watch(c, "client");
await c.goto(link); await c.waitForTimeout(600); await shot("08-phone", c);
for (const f of await c.locator("form ol > li fieldset").all()) {
  const radios = f.getByRole("radio");
  if (await radios.count() > 1) await radios.first().check(); else await f.getByRole("textbox").fill(/pay/i.test(await f.innerText()) ? "Online, by UPI or card" : "Warm colours and big photos, like a cosy cafe");
}
for (const b of await c.getByRole("radio", { name: "Yes, that is fine" }).all()) await b.check();
await c.getByLabel("Anything else, or anything that changed?").fill("The opening has moved to 20 March. And we also want a page for our baking classes.");
await shot("09-phone-filled", c); await c.getByRole("button", { name: "Send answers" }).click(); await c.getByText("Your answers are in").waitFor(); await c.waitForTimeout(400); await shot("10-phone-done", c); say("client answered");
await page.getByRole("button", { name: "Read the answers and test again" }).first().click({ timeout: 30000 });
await page.getByTestId("round").waitFor({ timeout: 90000 }); await page.waitForTimeout(700); say("round:", (await page.getByTestId("round").innerText()).slice(0, 1800)); await shot("11-round");
const all = page.getByRole("button", { name: /Accept all/ }); if (await all.count()) await all.click();
for (let i = 0; i < 12; i++) { const a = page.getByRole("button", { name: "Accept", exact: true }).first(); if (!(await a.count())) break; await a.click(); await page.waitForTimeout(60); }
await shot("12-accepted"); await tab("Overview"); say("verdict:", await page.getByTestId("verdict").innerText()); await shot("13-overview-after"); await tab("Brief"); await shot("14-brief");
await page.pdf({ path: `${out}/brief.pdf`, format: "A4" });
writeFileSync(`${out}/brief.txt`, await page.getByTestId("paper").innerText());
await page.goto(`${url}/projects`); await page.waitForTimeout(700); await shot("15-projects");
await browser.close(); say("finished");
