/** Takes the pictures on the landing page from the running app, using the sample project. Usage: node scripts/pictures.mjs [url] */
import { chromium, devices } from "@playwright/test";
import sharp from "sharp";
const url = process.argv[2] ?? "http://localhost:3200";
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1180, height: 1000 }, deviceScaleFactor: 2 })).newPage();
await page.addInitScript(() => localStorage.setItem("scopeintel:tips:v1", '["overview","scope","checks","client","brief"]'));
const save = async (buffer, name) => sharp(buffer).webp({ quality: 80 }).toFile(`src/assets/${name}.webp`);
/** The part of the page that starts at one element, without the menu, so the words stay readable. */
async function part(name, loc) {
  await loc.evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 24, behavior: "instant" }));
  await page.waitForTimeout(900);
  const b = await loc.boundingBox();
  await save(await page.screenshot({ clip: { x: b.x - 24, y: Math.max(0, b.y - 24), width: 850, height: 680 } }), name);
}
await page.goto(url);
await page.getByRole("button", { name: "Open a sample project" }).click();
await part("story-verdict", page.getByTestId("verdict"));
await page.goto(`${page.url().split("#")[0]}#client`);
await page.getByRole("button", { name: "Make the client link" }).click();
const link = await page.getByRole("textbox", { name: "Client link" }).inputValue();
const phone = await (await browser.newContext({ ...devices["Pixel 7"], viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 })).newPage();
await phone.goto(link);
await phone.locator("form fieldset").first().getByRole("radio").first().check();
await phone.evaluate(() => document.activeElement?.blur());
await phone.waitForTimeout(600);
await save(await phone.screenshot(), "client-page");
await page.getByRole("button", { name: "Start the sample again" }).click();
await page.getByRole("button", { name: "Skip to the client’s answers" }).click();
await page.getByTestId("proposal").first().waitFor();
await page.waitForTimeout(1500);
await part("story-round", page.getByTestId("proposal").first());
await page.getByRole("button", { name: /Accept all/ }).click();
for (let i = 0; i < 2; i++) await page.getByTestId("round").getByRole("button", { name: "Accept", exact: true }).first().click();
await page.waitForTimeout(1500);
await page.goto(`${page.url().split("#")[0]}#brief`);
await page.reload();
const doubts = page.getByTestId("doubts").getByRole("button", { name: /^This is right/ });
await doubts.first().waitFor();
while (await doubts.count()) { await doubts.first().click(); await page.waitForTimeout(200); }
await page.locator("#agree").getByLabel(/Your price/).fill("₹58,000");
await page.evaluate(() => document.activeElement?.blur());
await page.waitForTimeout(9500); // until the "Undo" note has gone
await part("story-agreed", page.locator("#agree"));
await browser.close();
