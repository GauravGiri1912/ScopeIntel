/**
 * Records the sample project that ships with the app, by using the real app like a visitor.
 * Usage: node scripts/record-sample.mjs [url]            with the live AI
 *        node scripts/record-sample.mjs [url] --recorded with the AI answers in tests/e2e/fixtures
 * The client's answers are written by our team, and the app says so.
 */
import { chromium } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const url = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://localhost:3200";
const replay = process.argv.includes("--recorded");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1366, height: 850 } })).newPage();
if (replay) {
  const f = (n) => readFileSync(`tests/e2e/fixtures/${n}`, "utf8");
  await page.route("**/api/analyze", (r) => r.fulfill({ contentType: "application/x-ndjson", body: f("analyze.ndjson").replace(/("brief":\{"version":2,"id":")[^"]+/, `$1${randomUUID()}`) }));
  for (const n of ["check", "reply"]) await page.route(`**/api/${n}`, (r) => r.fulfill({ contentType: "application/json", body: f(`${n}.json`) }));
}
const project = async () => { await page.waitForTimeout(300); return page.evaluate(() => JSON.parse(localStorage.getItem("scopeintel:projects:v2"))[0]); };
await page.goto(url);
await page.getByRole("button", { name: "Bakery website" }).click();
await page.getByRole("button", { name: "Test this project" }).click();
await page.getByTestId("verdict").waitFor({ timeout: 90_000 });
const start = await project();
if (start.engine !== "ai" || start.checkSource !== "ai") throw new Error("The AI was not available, so there is nothing real to record.");

await page.evaluate(() => { location.hash = "client"; });
await page.getByRole("button", { name: "Make the client link" }).click();
const client = await (await browser.newContext()).newPage();
await client.goto(await page.getByRole("textbox", { name: "Client link" }).inputValue());
for (const f of await client.locator("form ol > li fieldset").all()) {
  if (await f.getByRole("radio").count() > 1) { await f.getByRole("radio").first().check(); continue; }
  const q = await f.innerText();
  await f.getByRole("textbox").fill(/pay/i.test(q) ? "Online, by UPI or card" : /budget|spend/i.test(q) ? "₹60,000 at most" : "Warm colours and big photos, like a cosy cafe");
}
for (const b of await client.getByRole("radio", { name: "Yes, that is fine" }).all()) await b.check();
await client.getByLabel("Anything else, or anything that changed?").fill("The opening has moved to 20 March. And we also want a page for our baking classes.");
await client.getByRole("button", { name: "Send answers" }).click();
await client.getByText("Your answers are in").waitFor();
await page.getByRole("button", { name: "Read the answers and test again" }).first().click({ timeout: 30_000 });
await page.getByTestId("round").waitFor({ timeout: 90_000 });
const answered = await project();
await browser.close();

mkdirSync("src/lib/sample", { recursive: true });
const day = replay ? "2026-12-29" : new Date().toISOString().slice(0, 10);
// The link belonged to the recording, so it is not shipped.
for (const [name, b] of Object.entries({ start, answered })) writeFileSync(`src/lib/sample/${name}.json`, JSON.stringify({ ...b, from: "", share: null, sample: { recorded: day, answered: name === "answered" } }) + "\n");
console.log("recorded", { model: start.model, situations: start.checks.length, open: start.checks.filter((c) => c.status === "open").length, proposals: answered.replies[0].proposals.map((p) => `${p.kind}${p.firm ? "" : "?"}: ${p.evidence.quote}`) });
