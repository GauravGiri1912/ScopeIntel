// Takes screenshots of the main screens with recorded data. Usage: node scripts/shots.mjs <outDir> [baseUrl]
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const [out = "test-results/shots", base = "http://localhost:3100"] = process.argv.slice(2);
const fx = (n) => JSON.parse(readFileSync(`tests/e2e/fixtures/${n}.json`, "utf8"));
const browser = await chromium.launch();
await Promise.all([["desktop", 1366, 850, "bakery"], ["phone", 390, 844, "conflict"], ["phone-reply", 390, 844, "bakery"]].map(async ([name, width, height, sample]) => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on("console", (m) => m.type() === "error" && console.log(name, m.text()));
  const f = fx(sample);
  await page.route("**/api/analyze", (r) => r.fulfill({ json: { brief: f.brief } }));
  await page.route("**/api/blindspots", (r) => r.fulfill({ json: { blindSpots: f.blindSpots } }));
  await page.goto(base);
  await page.getByLabel("The client’s message").fill(f.brief.source);
  await page.screenshot({ path: `${out}/${name}-home.png` });
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.getByTestId("shared").first().waitFor();
  await page.screenshot({ path: `${out}/${name}-top.png` });
  await page.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
  if (sample === "bakery") {
    const r = fx("reply");
    await page.route("**/api/reply", (x) => x.fulfill({ json: { reading: r.reading } }));
    await page.getByLabel("The client’s reply").fill(r.text);
    await page.getByRole("button", { name: "Check the reply" }).click();
    await page.getByTestId("proposal").first().waitFor();
    await page.locator("#reply").screenshot({ path: `${out}/${name}-reply.png` });
    await page.getByTestId("proposal").first().getByRole("button", { name: "Accept" }).click();
    await page.getByTestId("history").first().waitFor();
    await page.locator("#reply").screenshot({ path: `${out}/${name}-accepted.png` });
    await page.getByTestId("history").first().getByTestId("quote").click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${name}-after.png` });
  }
  await page.goto(`${base}/about`);
  await page.screenshot({ path: `${out}/${name}-about.png` });
}));
await browser.close();
