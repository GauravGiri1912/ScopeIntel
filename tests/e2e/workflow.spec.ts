/**
 * The whole workflow in a real browser. AI answers are replayed from a real recorded run
 * (fixtures), so these tests are fast and free. tests/live checks the AI itself.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import bakery from "./fixtures/bakery.json";
import conflict from "./fixtures/conflict.json";
import reply from "./fixtures/reply.json";

async function start(page: Page, fx: typeof bakery | typeof conflict = bakery) {
  await page.route("**/api/analyze", (r) => r.fulfill({ json: { brief: fx.brief } }));
  await page.route("**/api/blindspots", (r) => r.fulfill({ json: { blindSpots: fx.blindSpots } }));
  await page.goto("/");
  await page.getByLabel("The client’s message").fill(fx.brief.source);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByTestId("settled")).toBeVisible();
}
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test("paste, review, edit and copy the brief", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page);

  // The original request is shown exactly.
  expect(await page.getByTestId("source-text").evaluate((e) => e.textContent)).toBe(bakery.brief.source);

  // A quote leads to its place in the original.
  await page.getByTestId("requirement").first().getByTestId("quote").click();
  await expect(page.locator("#active-quote")).toBeInViewport();

  // Shared guesses appear, stay unconfirmed, and enter the message.
  await expect(page.getByTestId("shared").first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message for the client" })).toHaveValue(/Two rounds of changes are included/);
  await page.getByLabel(/Include in message: Two rounds/).uncheck();
  await expect(page.getByRole("textbox", { name: "Message for the client" })).not.toHaveValue(/Two rounds of changes are included/);

  // Edits are kept, marked, and leave other sections alone.
  const deliverables = await page.getByTestId("deliverable").count();
  await page.getByLabel("Requirement", { exact: true }).first().fill("Customers order cakes from a menu");
  await expect(page.getByText("Edited by you").first()).toBeVisible();
  await page.getByTestId("deliverable").first().getByRole("checkbox").check();
  await page.getByLabel("Answer for Who approves the work").fill("Priya");
  expect(await page.getByTestId("deliverable").count()).toBe(deliverables);

  // Everything survives a reload.
  await page.reload();
  await expect(page.getByLabel("Requirement", { exact: true }).first()).toHaveValue("Customers order cakes from a menu");
  await expect(page.getByTestId("deliverable").first().getByRole("checkbox")).toBeChecked();

  await page.getByRole("button", { name: /Copy full brief/ }).click();
  await expect(page.getByText("Copied")).toBeVisible();
  const brief = await clipboard(page);
  expect(brief).toContain("Customers order cakes from a menu [edited by you]");
  expect(brief).toContain("Who approves the work: Priya [answer added by you]");
  expect(brief).toContain("Rounds of changes: To be confirmed");
  expect(brief).toContain(bakery.brief.source);

  await page.getByRole("button", { name: "Copy: requirements" }).click();
  await expect.poll(() => clipboard(page)).toMatch(/^### Confirmed/);
  expect(errors).toEqual([]);
});

test("add, remove and undo", async ({ page }) => {
  await start(page);
  const rows = page.getByTestId("question");
  const n = await rows.count();
  await page.getByRole("button", { name: "Add a question" }).click();
  await expect(rows).toHaveCount(n + 1);
  await rows.last().getByRole("textbox", { name: "Question" }).fill("Do you have parking?");
  await rows.first().getByRole("button", { name: "Remove question" }).click();
  await expect(rows).toHaveCount(n);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(n + 1);
  await expect(rows.last().getByRole("textbox", { name: "Question" })).toHaveValue("Do you have parking?");
});

test("contradictions show both quotes and can be answered", async ({ page }) => {
  await start(page, conflict);
  const box = page.locator("#contradictions");
  await expect(box.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("textbox", { name: "Message for the client" })).toHaveValue(/Which date should we work to/);
  await page.getByLabel("Answer for contradiction 1").fill("2 April");
  await expect(page.getByRole("textbox", { name: "Message for the client" })).not.toHaveValue(/Which date should we work to/);
});

test("empty input and a real AI failure are explained, and Basic mode still works", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByText("Paste the client's message first")).toBeVisible();

  await page.getByRole("button", { name: "Conflicting request" }).click();
  test.skip(!!process.env.BASE_URL, "Needs a server without an API key");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByText("AI analysis is not set up on this server yet.")).toBeVisible();
  await page.getByRole("button", { name: "Continue in Basic mode" }).click();
  await expect(page.getByText("Basic mode, no AI used")).toBeVisible();
  await expect(page.locator("#contradictions").getByRole("listitem")).toHaveCount(3);
});

test("a malformed server answer never reaches the brief", async ({ page }) => {
  await page.route("**/api/analyze", (r) => r.fulfill({ json: { brief: { title: "broken" } } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByText("The server sent an answer we could not read")).toBeVisible();
});

test("when the blind-spot check fails, common assumptions are shown and labelled", async ({ page }) => {
  await page.route("**/api/analyze", (r) => r.fulfill({ json: { brief: bakery.brief } }));
  await page.route("**/api/blindspots", (r) => r.fulfill({ status: 503, json: { error: { code: "unavailable", message: "x" } } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByText("The live check could not finish")).toBeVisible();
  await expect(page.getByTestId("shared").first()).toBeVisible();
});

test("no accessibility errors or sideways scrolling, and drafts are listed", async ({ page }) => {
  await start(page);
  for (const path of [page.url(), "/", "/about"]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.goto("/");
  await page.getByRole("link", { name: new RegExp(bakery.brief.title, "i") }).click();
  await expect(page.getByTestId("settled")).toBeVisible();
});

async function paste(page: Page, text = reply.text) {
  await page.getByLabel("The client’s reply").fill(text);
  await page.getByRole("button", { name: "Check the reply" }).click();
}

test("a reply is reviewed, accepted, undone and kept, and shows what else it affects", async ({ page }) => {
  await start(page);
  await expect(page.getByTestId("shared").first()).toBeVisible();
  await page.route("**/api/reply", (r) => r.fulfill({ json: { reading: reply.reading } }));
  const before = await page.getByTestId("settled").textContent();
  await paste(page);
  const cards = page.locator("[data-testid=proposal]");
  await expect(cards).toHaveCount(3);
  // Nothing changes before the user accepts.
  expect(await page.getByTestId("settled").textContent()).toBe(before);

  const change = cards.filter({ hasText: "Changes something already confirmed" });
  await expect(change.locator("del")).toContainText("14 March");
  await expect(change.getByTestId("effects")).toContainText("Deliverable");
  await change.getByRole("button", { name: "Accept" }).click();
  await expect(page.locator("#dec-deadline")).toContainText("28 March");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#dec-deadline")).toContainText("14 March");
  await change.getByRole("button", { name: "Accept" }).click();
  await cards.filter({ hasText: "Who approves the work" }).getByRole("button", { name: "Accept" }).click();
  await cards.filter({ hasText: "New request" }).getByRole("button", { name: "Skip" }).click();

  await page.reload();
  await expect(page.locator("#dec-approver")).toContainText("Priya will approve everything");
  await expect(page.getByTestId("history")).toHaveCount(2);
  await expect(page.getByRole("textbox", { name: "Message for the client" })).toHaveValue(/thanks for your reply[\s\S]*28 March[\s\S]*instead of/);
  // The original stays exact, and the reply stands beside it.
  expect(await page.getByTestId("source-text").evaluate((e) => e.textContent)).toBe(bakery.brief.source);
  await expect(page.getByTestId("reply-text")).toContainText("the opening has moved to 28 March");
  await page.locator("#dec-approver").getByTestId("quote").click();
  await expect(page.locator("#active-quote")).toContainText("Priya will approve");
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("when the AI cannot read a reply, numbered answers still work", async ({ page }) => {
  await start(page);
  await expect(page.getByTestId("shared").first()).toBeVisible();
  await page.route("**/api/reply", (r) => r.fulfill({ status: 503, json: { error: { code: "unavailable", message: "The AI service cannot be reached right now." } } }));
  await page.getByRole("button", { name: "Copy message: client message" }).click();
  await paste(page, "1. At most 65,000 including hosting\nThanks");
  await expect(page.getByText("The AI service cannot be reached right now.")).toBeVisible();
  await page.getByRole("button", { name: "Match numbered answers" }).click();
  await expect(page.getByTestId("proposal")).toHaveCount(1);
  await page.getByTestId("proposal").getByRole("button", { name: "Accept" }).click();
  await expect(page.getByTestId("history")).toHaveCount(1);
});
