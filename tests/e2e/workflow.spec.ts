import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

/* Recorded from a real run of the app on 29 December 2026. Only the AI is replaced: the database, the client link and all checks are real. */
const recorded = (name: string) => readFileSync(`tests/e2e/fixtures/${name}`, "utf8");
async function open(page: Page) {
  const id = randomUUID();
  await page.route("**/api/analyze", (r) => r.fulfill({ contentType: "application/x-ndjson", body: recorded("analyze.ndjson").replace(/("brief":\{"version":2,"id":")[^"]+/, `$1${id}`) }));
  await page.goto("/new");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Test this project" }).click();
  await expect(page.getByTestId("verdict")).toBeVisible();
  return id;
}
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Project" }).getByRole("link", { name: new RegExp(`^${name}`) }).click();
async function makeLink(page: Page) {
  await tab(page, "Client");
  await page.getByRole("button", { name: "Make the client link" }).click();
  return page.getByRole("textbox", { name: "Client link" }).inputValue();
}
const stranger = async (browser: Browser) => (await browser.newContext()).newPage();

test("the whole loop: test, ask by link, client answers, test again, accept, brief", async ({ page, browser }) => {
  await page.route("**/api/check", (r) => r.fulfill({ contentType: "application/json", body: recorded("check.json") }));
  await page.route("**/api/reply", (r) => r.fulfill({ contentType: "application/json", body: recorded("reply.json") }));
  await open(page);
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-level", "blocked");
  const link = await makeLink(page);

  const client = await stranger(browser);
  await client.goto(link);
  await expect(client.getByRole("heading", { level: 1 })).toContainText("6 quick questions");
  await client.getByRole("button", { name: "Send answers" }).click();
  await expect(client.getByRole("alert").filter({ hasText: "at least one" })).toBeVisible();
  for (const f of await client.locator("form ol > li fieldset").all()) {
    if (await f.getByRole("radio").count() > 1) await f.getByRole("radio").first().check(); else await f.getByRole("textbox").fill(/pay/i.test(await f.innerText()) ? "Online, by UPI or card" : "Warm colours and big photos, like a cosy cafe");
  }
  for (const yes of await client.getByRole("radio", { name: "Yes, that is fine" }).all()) await yes.check();
  await client.getByLabel("Anything else, or anything that changed?").fill("The opening has moved to 20 March. And we also want a page for our baking classes.");
  await client.getByRole("button", { name: "Send answers" }).click();
  await expect(client.getByText("Your answers are in")).toBeVisible();
  await client.reload();
  await expect(client.getByText("Your answers are in"), "a link can be answered once").toBeVisible();

  await page.getByRole("button", { name: "Read the answers and test again" }).first().click();
  await expect(page.getByTestId("round")).toContainText("situations settled");
  const change = page.getByTestId("proposal").filter({ hasText: "Changes something already settled" });
  await expect(change).toContainText("20 March");
  await expect(change.getByTestId("effects")).toContainText("needs a check");
  await tab(page, "Brief");
  await expect(page.getByTestId("paper"), "nothing enters the brief before it is accepted").not.toContainText("baking classes page");
  await expect(page.getByTestId("paper"), "an answered situation waits too").not.toContainText("“Full refund allowed”");
  await expect(page.getByTestId("unreviewed")).toContainText("20 March");
  await tab(page, "Client");
  await page.getByRole("button", { name: /Accept all/ }).click();
  await change.getByRole("button", { name: "Accept", exact: true }).click();
  await page.getByTestId("proposal").filter({ hasText: "New request" }).getByRole("button", { name: "Accept", exact: true }).click();

  await tab(page, "Overview");
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-level", "assumed");
  await expect(page.getByTestId("history").filter({ hasText: "20 March" })).toBeVisible();
  await tab(page, "Brief");
  const paper = page.getByTestId("paper");
  for (const text of ["Add a baking classes page", "The opening has moved to 20 March", "₹60,000: A firm limit", "“Full refund allowed”", "home page, menu and contact page"]) await expect(paper).toContainText(text);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Text file" }).click()]);
  expect(readFileSync(await file.path(), "utf8")).toContain("20 March");
});

test("an answer about something else does not settle the question", async ({ page, browser }) => {
  await page.route("**/api/check", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"unavailable","message":"busy"}}' }));
  await open(page);
  const link = await makeLink(page);
  const client = await stranger(browser);
  await client.goto(link);
  const pay = client.locator("form ol > li fieldset").filter({ hasText: /pay/i }).first();
  await pay.getByRole("textbox").fill("Warm colours and big photos, like a cosy cafe");
  await client.getByRole("button", { name: "Send answers" }).click();
  await expect(client.getByText("Your answers are in")).toBeVisible();
  await page.getByRole("button", { name: "Read the answers and test again" }).first().click();
  const card = page.getByTestId("proposal").filter({ hasText: "Warm colours" });
  await expect(card).toContainText("This does not say how people pay");
  await expect(page.getByRole("button", { name: /Accept all/ })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "This does settle it" })).toBeVisible();
});

test("a no without a reason is heard, an empty own answer is pointed out, and unread changes hold the brief", async ({ page, browser }) => {
  await page.route("**/api/check", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"unavailable","message":"busy"}}' }));
  await open(page);
  const link = await makeLink(page);
  const client = await stranger(browser);
  await client.goto(link);
  await expect(client.getByText(/yes or no checks/)).toBeVisible();
  const first = client.locator("form ol > li fieldset").filter({ has: client.getByRole("radio", { name: "Something else" }) }).first();
  await first.getByRole("radio", { name: "Something else" }).check();
  await client.getByRole("button", { name: "Send answers" }).click();
  await expect(client.getByRole("alert").filter({ hasText: "Something else" })).toBeVisible();
  await first.getByRole("textbox").fill("Let me ask my partner");
  const guess = client.locator("fieldset li").filter({ hasText: "Two rounds of changes" });
  await guess.getByRole("radio", { name: "No, change it" }).check();
  await client.getByRole("button", { name: "Send answers" }).click();
  await expect(client.locator("dl")).toContainText("No, this needs to change");
  await page.getByRole("button", { name: "Read the answers and test again" }).first().click();
  await expect(page.getByTestId("proposal").filter({ hasText: "says no to your guess" })).toBeVisible();
  await expect(page.getByText("The client puts this off").or(page.getByTestId("answered-situation")).first()).toBeVisible();
  await expect(page.getByTestId("answered-situation"), "putting it off settles nothing").toHaveCount(0);
  await tab(page, "Brief");
  await expect(page.getByTestId("unreviewed")).toBeVisible();
  await expect(page.getByTestId("paper"), "a refused guess is not assumed any more").not.toContainText("Two rounds of changes are included");
});

test("edits are kept after a reload, can be undone, and stay private", async ({ page, browser }) => {
  const id = await open(page);
  await tab(page, "Scope");
  await expect(page.getByTestId("requirement").first()).toBeVisible();
  const count = await page.getByTestId("requirement").count();
  await page.getByRole("button", { name: "Remove or sort lines" }).click();
  await page.getByRole("button", { name: /^Remove Customers can order/ }).click();
  await expect(page.getByTestId("requirement")).toHaveCount(count - 1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("requirement")).toHaveCount(count);
  await tab(page, "Test");
  const budget = page.getByTestId("decision").filter({ hasText: "Budget is around" });
  await budget.getByRole("textbox").first().fill("₹60,000 at most");
  await budget.getByRole("textbox").first().press("Enter");
  await expect.poll(async () => page.evaluate(async (x) => JSON.stringify((await (await fetch("/api/projects")).json()).projects.find((p: { id: string }) => p.id === x) ?? ""), id), { message: "saved in the database" }).toContain("₹60,000 at most");
  // Without this browser's own copy, the project must come back from the database.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator("#decisions summary").filter({ hasText: /settled$/ }).click();
  await expect(budget.getByRole("textbox").first()).toHaveValue("₹60,000 at most");

  const other = await stranger(browser);
  await other.goto(`/p/${id}`);
  await expect(other.getByRole("heading", { name: "This project is not here" })).toBeVisible();
});

test("an edit during a slow first save still belongs to the same person", async ({ page }) => {
  // The first save sets the cookie that says who owns the project, so a second one must wait for its answer. Here every answer is slow.
  await page.route("**/api/projects/*", async (r) => {
    const q = r.request();
    if (q.method() !== "PUT") return r.continue();
    const res = await fetch(q.url(), { method: "PUT", headers: await q.allHeaders(), body: q.postData() });
    const body = await res.text();
    await new Promise((done) => setTimeout(done, 2500));
    await r.fulfill({ status: res.status, headers: { "content-type": "application/json", ...(res.headers.get("set-cookie") ? { "set-cookie": res.headers.get("set-cookie")! } : {}) }, body });
  });
  const id = await open(page);
  await page.waitForTimeout(1000);
  await page.getByRole("textbox", { name: "Project title" }).fill("Renamed during the save");
  await expect.poll(async () => page.evaluate(async (x) => (await (await fetch("/api/projects")).json()).projects.find((p: { id: string }) => p.id === x)?.title, id)).toBe("Renamed during the save");
});

test("the sample opens without AI, says what is recorded, and reaches a brief", async ({ page }) => {
  let ai = 0;
  page.on("request", (r) => { if (/\/api\/(analyze|reply|check)$/.test(r.url())) ai++; });
  await page.goto("/new");
  await page.getByRole("button", { name: "Open a sample project" }).click();
  const note = page.getByTestId("sample-note");
  await expect(note).toContainText("not live AI");
  await expect(note).toContainText("Our team wrote the client’s message.");
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-level", "blocked");
  await note.getByRole("button", { name: "Skip to the client’s answers" }).click();
  await expect(page.getByTestId("round")).toContainText("situations settled");
  await expect(note).toContainText("message and answers");
  await page.getByRole("button", { name: /Accept all/ }).click();
  const change = page.getByTestId("proposal").filter({ hasText: "Changes something already settled" });
  await expect(change.getByTestId("effects")).toContainText("is open again");
  for (const card of [change, page.getByTestId("proposal").filter({ hasText: "New request" })]) await card.getByRole("button", { name: "Accept", exact: true }).click();
  await tab(page, "Overview");
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-level", "assumed");
  await expect(page.locator("#before-after")).toContainText(/You accepted \d+ answers, 1 change and 1 new request/);
  await page.getByRole("link", { name: "Conditions for your offer" }).click();
  await expect(page.getByTestId("offer-text"), "a link opens the closed part it points at").toBeVisible();
  await expect(page.getByTestId("offer-text")).toContainText("not decided yet");
  await expect(page.getByTestId("paper"), "a printed sample is labelled too").toContainText("Sample project. The AI results were recorded on");
  await note.getByRole("button", { name: "Start the sample again" }).click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-level", "blocked");
  await page.goto("/new");
  await page.getByRole("button", { name: "Open a sample project" }).click();
  await expect(note).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByText("Sample, recorded.")).toHaveCount(1);
  await page.getByRole("button", { name: /^Remove project/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Sample, recorded."), "Escape deletes nothing").toHaveCount(1);
  await page.getByRole("button", { name: /^Remove project/ }).click();
  await page.getByRole("button", { name: "Delete the project" }).click();
  await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();
  expect(ai, "no AI call was made").toBe(0);
});

/** A project with its first round of answers accepted, made from the recorded sample, so no AI is needed. */
async function answered(page: Page) {
  await page.goto("/new");
  await page.getByRole("button", { name: "Open a sample project" }).click();
  await page.getByTestId("sample-note").getByRole("button", { name: "Skip to the client’s answers" }).click();
  await acceptAll(page);
}
async function acceptAll(page: Page) {
  await page.getByRole("button", { name: /Accept all/ }).click();
  const cards = page.locator('[data-testid="proposal"][data-state="open"]');
  while (await cards.count()) { const n = await cards.count(); await cards.first().getByRole("button", { name: "Accept", exact: true }).click(); await expect(cards).toHaveCount(n - 1); }
}
/** The old launch date is still in one line, and nobody may agree to it by accident. */
async function checkDoubts(page: Page) {
  const box = page.getByTestId("doubts");
  await expect(box).toBeVisible();
  await expect(page.getByRole("button", { name: /Ask the client to agree/ })).toHaveCount(0);
  const old = box.getByRole("button", { name: /This is right: Launch/ }).locator("xpath=ancestor::li").getByRole("textbox");
  await old.fill("Launch of the website before 20 March.");
  const right = box.getByRole("button", { name: /^This is right/ });
  while (await right.count()) { const n = await right.count(); await right.first().click(); await expect(right).toHaveCount(n - 1); }
}
const lateWish = JSON.stringify({ reading: { answers: [], changes: [], impacts: [], additions: [{ text: "Add loyalty points for regular customers.", quote: "can we also have loyalty points for regular customers", category: "functional" }, { text: "Customers can print a gift voucher.", quote: "customers should print a gift voucher", category: "functional" }] } });

test("the client agrees to a version by link, and a late wish becomes extra work", async ({ page, browser }) => {
  await page.route("**/api/reply", (r) => r.fulfill({ contentType: "application/json", body: lateWish }));
  await answered(page);
  await tab(page, "Brief");
  const agree = page.locator("#agree"), paper = page.getByTestId("paper");
  await page.locator("#terms summary").first().click();
  await page.getByRole("button", { name: "Add something that is not included" }).click();
  await page.getByLabel("What is not included").fill("Product photography");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(paper.locator("section, div").filter({ has: page.getByRole("heading", { name: "What is not included" }) }).last()).toContainText("Product photography");
  await checkDoubts(page);
  await agree.getByLabel(/Your price/).fill("₹58,000");
  await sound(page, "Brief before the agreement");
  await agree.getByRole("button", { name: "Ask the client to agree to version 1" }).click();
  const link = await page.getByRole("textbox", { name: "Agreement link" }).inputValue();
  await page.getByRole("button", { name: "Share via WhatsApp" }).click();
  await expect(page.getByTestId("whatsapp").getByRole("textbox", { name: /^Message/ })).toHaveValue(/I wrote down what we agreed/);
  await sound(page, "Brief with an open agreement");

  const client = await stranger(browser);
  await client.goto(link);
  await expect(client.getByRole("heading", { level: 1 })).toHaveText("Do you agree with this?");
  await expect(client.locator("body"), "the old date is gone").not.toContainText("14 March");
  for (const t of ["₹58,000", "Product photography", "20 March", "Is this part of the price? Website design concepts"]) await expect(client.locator("body")).toContainText(t);
  expect(await client.content(), "nothing private reaches the client").not.toMatch(/situations settled|Conditions for your offer|Decision history/);
  await sound(client, "Agreement page");
  await client.getByRole("button", { name: "Yes, I agree" }).click();
  await expect(client.getByRole("alert").filter({ hasText: "your name" })).toBeVisible();
  await client.getByLabel("Your name").fill("Meera");
  await client.getByRole("button", { name: "Yes, I agree" }).click();
  await expect(client.getByRole("heading", { name: "Thank you. You agreed." })).toBeVisible();
  await client.reload();
  await expect(client.getByRole("heading", { name: "Thank you. You agreed." }), "a link can be answered once").toBeVisible();

  await expect(page.getByTestId("agreed")).toContainText("Version 1, agreed by Meera");
  await expect(page.getByTestId("signed")).not.toContainText("Changed since");
  const included = await paper.getByRole("heading", { name: "What is included" }).locator("..").innerText();

  await tab(page, "Client");
  await page.getByLabel("The client’s reply").fill("Thanks! can we also have loyalty points for regular customers? And customers should print a gift voucher.");
  await page.getByRole("button", { name: "Read the reply" }).click();
  const wish = page.getByTestId("proposal").filter({ hasText: "loyalty points" }), voucher = page.getByTestId("proposal").filter({ hasText: "gift voucher" });
  await expect(wish.getByTestId("compared")).toContainText("not in the agreed version");
  await expect(wish.getByRole("button", { name: "Accept", exact: true })).toHaveCount(0);
  await sound(page, "Late wish");
  await wish.getByRole("button", { name: "Extra work" }).click();
  await wish.getByLabel("Extra price").fill("₹5,000");
  await wish.getByLabel("Extra time").fill("3 days");
  await wish.getByRole("button", { name: "Save as extra work" }).click();
  await voucher.getByRole("button", { name: "Not now" }).click();
  await page.getByText("Message about the changes since then").click();
  await expect(page.getByTestId("change-note")).toContainText("loyalty points for regular customers (₹5,000, 3 days)");
  await expect(page.getByTestId("change-note")).toContainText("Not planned for now");

  await tab(page, "Brief");
  await expect(paper.getByRole("heading", { name: "Extra work, priced separately" }).locator("..")).toContainText("loyalty points");
  expect(await paper.getByRole("heading", { name: "What is included" }).locator("..").innerText(), "extra work never joins the agreed price").toBe(included);
  await expect(page.getByTestId("signed")).toContainText("Changed since then");
  await sound(page, "Brief after a late wish");
  await tab(page, "Overview");
  await expect(page.getByTestId("request")).toHaveCount(2);
  await sound(page, "Overview after the agreement");

  // The second version shows only what moved, and a no with a note changes nothing by itself.
  await tab(page, "Brief");
  await agree.getByRole("button", { name: "Ask the client to agree to version 2" }).click();
  const second = await page.getByRole("textbox", { name: "Agreement link" }).inputValue();
  await client.goto(second);
  await expect(client.getByRole("heading", { name: "New since you last agreed" }).locator("..")).toContainText("loyalty points");
  await client.getByLabel("Your name").fill("Meera");
  await client.getByRole("button", { name: "Something should change" }).click();
  await client.getByLabel("What should be different?").fill("Please make the loyalty points cheaper.");
  await client.getByRole("button", { name: "Send", exact: true }).click();
  await expect(client.getByRole("heading", { name: "Thank you. Your note is in." })).toBeVisible();
  await expect(agree).toContainText("Please make the loyalty points cheaper.");
  await expect(agree).toContainText("version 1 counts");
  await sound(page, "Brief after a no");
});

test("an agreement waits for the review, can be closed, and can be recorded by hand", async ({ page, browser }) => {
  await page.goto("/new");
  await page.getByRole("button", { name: "Open a sample project" }).click();
  await page.getByTestId("sample-note").getByRole("button", { name: "Skip to the client’s answers" }).click();
  await expect(page.getByTestId("round")).toBeVisible();
  await tab(page, "Brief");
  const agree = page.locator("#agree");
  await expect(agree).toContainText("They are not in the brief yet");
  await expect(agree.getByRole("button", { name: /Ask the client to agree/ })).toHaveCount(0);
  await tab(page, "Client");
  await acceptAll(page);
  await tab(page, "Brief");
  await checkDoubts(page);
  await agree.getByRole("button", { name: "Ask the client to agree to version 1" }).click();
  const link = await page.getByRole("textbox", { name: "Agreement link" }).inputValue();
  await tab(page, "Client");
  await expect(page.getByText("Your client is looking at version 1.")).toBeVisible();
  await tab(page, "Brief");
  await agree.getByRole("button", { name: "Close the link" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close the link" }).click();
  await expect(agree.getByRole("button", { name: "Ask the client to agree to version 1" })).toBeVisible();
  const client = await stranger(browser);
  await client.goto(link);
  await expect(client.getByRole("heading", { name: "This link is no longer open" })).toBeVisible();
  await agree.getByRole("button", { name: "They already agreed by email or call" }).click();
  await agree.getByLabel("Who agreed?").fill("Meera");
  await agree.getByRole("button", { name: "Record the agreement" }).click();
  await expect(page.getByTestId("agreed")).toContainText("(recorded by us)");
});

test("own changes are in the history, and a backup brings a lost project back", async ({ page, browser }) => {
  await open(page);
  await tab(page, "Test");
  const budget = page.getByTestId("decision").filter({ hasText: "Budget is around" }).getByRole("textbox").first();
  await budget.fill("₹60,000 at most");
  await budget.press("Enter");
  await tab(page, "Overview");
  await page.getByText("1 change you made yourself").click();
  await expect(page.getByTestId("own-change")).toContainText("₹60,000 at most");
  await page.goto("/projects");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save a backup" }).click()]);
  const path = await file.path();

  const other = await stranger(browser);
  await other.goto("/projects");
  const input = other.locator('input[type="file"]');
  await input.setInputFiles({ name: "holiday.json", mimeType: "application/json", buffer: Buffer.from('{"hello":1}') });
  await expect(other.getByText("not a ScopeIntel backup")).toBeVisible();
  await input.setInputFiles(path);
  await expect(other.getByText("1 project is back.")).toBeVisible();
  await sound(other, "Projects after a backup");
  await input.setInputFiles(path);
  await expect(other.getByText("1 already here.")).toBeVisible();
  await expect(other.getByRole("button", { name: /^Remove project/ })).toHaveCount(1);
});

test("from a WhatsApp chat, only the client’s words are sent and can prove something", async ({ page }) => {
  let sent = "";
  page.on("request", (r) => { if (r.url().endsWith("/api/analyze")) sent = r.postDataJSON().request; });
  await page.goto("/new");
  await page.getByRole("button", { name: "Paste or import a WhatsApp chat" }).click();
  const web = page.getByRole("link", { name: "Open WhatsApp Web" });
  await expect(web).toHaveAttribute("href", "https://web.whatsapp.com");
  await expect(web).toHaveAttribute("rel", "noopener noreferrer");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose exported file" }).click();
  await chooser;
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/chat-help-${test.info().project.name}.png` });
  await sound(page, "Chat help");
  await page.getByRole("button", { name: "Try an example chat" }).click();
  await page.getByRole("button", { name: "Test this project" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "who your client is" })).toBeVisible();
  const chat = page.getByTestId("chat");
  await chat.getByRole("checkbox", { name: /Rohan/ }).check();
  await chat.getByRole("checkbox", { name: /Meera/ }).check();
  await expect(chat.getByText("Leave yourself out")).toBeVisible();
  await expect(chat.getByRole("button", { name: "Use only their words" })).toBeDisabled();
  await chat.getByRole("checkbox", { name: /Rohan/ }).uncheck();
  await sound(page, "Chat picker");
  await chat.getByRole("button", { name: "Use only their words" }).click();
  await expect(page.getByTestId("chat-note")).toContainText("2 short answers we did not use");
  await page.getByRole("button", { name: "Test this project" }).click();
  await page.getByRole("button", { name: "Continue in Basic mode" }).click();
  expect(sent).toContain("Our budget is ₹50,000");
  expect(sent, "the user’s own offer and the names never reach the AI").not.toMatch(/60,000|admin panel|5 pages|Meera|Rohan|Haan/);
  await tab(page, "Scope");
  await expect(page.getByTestId("source-text")).toHaveText(sent);
  await page.getByText("2 short answers we did not use").click();
  await expect(page.getByTestId("chat-note")).toContainText("5 pages, ok?");
  await expect(page.locator("#requirements")).not.toContainText("5 pages");
  await sound(page, "Scope from a chat");
});

test("a link is shared through WhatsApp, and the user’s own number is shown only by choice", async ({ page, browser }) => {
  // The real WhatsApp page is not opened in a test. The address the browser asks for is what counts.
  await page.context().route("https://wa.me/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title>" }));
  await open(page);
  await tab(page, "Client");
  await page.getByLabel("Your name, as the client sees it").fill("Gaurav");
  const link = await makeLink(page);
  const quiet = await stranger(browser);
  await quiet.goto(link);
  await expect(quiet.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(quiet.getByTestId("contact"), "off unless chosen").toHaveCount(0);

  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  await page.getByRole("button", { name: "Share via WhatsApp" }).click();
  const box = page.getByTestId("whatsapp"), message = box.getByRole("textbox", { name: /^Message/ });
  await expect(box.getByTestId("only-here")).toBeVisible();
  await box.getByLabel("Client’s name").fill("Meera");
  await expect(message).toHaveValue(new RegExp(`^Hi Meera, this is Gaurav\\.[\\s\\S]*${link}`));
  await expect(message, "no price, no notes").not.toHaveValue(/60,000|Not safe/);
  await box.getByLabel("Client’s WhatsApp number").fill("98765 43210");
  await box.getByRole("button", { name: "Open WhatsApp" }).click();
  await expect(box.getByRole("alert")).toContainText("country code");
  await box.getByLabel("Client’s WhatsApp number").fill("+91 98765 43210");
  await sound(page, "Share via WhatsApp");
  await message.fill("Hi & नमस्ते 🎂 no link");
  await expect(box.getByRole("alert")).toContainText("The link is missing");
  await message.fill(`Hi & नमस्ते 🎂 #1\n${link}`);
  const [chat] = await Promise.all([page.waitForEvent("popup"), box.getByRole("link", { name: "Open WhatsApp" }).click()]);
  const to = new URL(chat.url());
  expect([to.origin, to.pathname, to.searchParams.get("text")]).toEqual(["https://wa.me", "/919876543210", `Hi & नमस्ते 🎂 #1\n${link}`]);
  await chat.close();
  await box.getByLabel("Client’s WhatsApp number").fill("");
  expect(await box.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\?text=/);
  await expect(page.getByText(/message (was )?sent|delivered/i)).toHaveCount(0);
  expect(await page.evaluate(async () => JSON.stringify(await (await fetch("/api/projects")).json())), "the client’s number stays in the browser").not.toContain("98765");

  await page.getByRole("button", { name: "Close the link and change the questions" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close the link" }).click();
  await page.getByRole("switch", { name: "Let the client contact me on WhatsApp" }).click();
  await page.getByRole("button", { name: "Make the client link" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Write your WhatsApp number" })).toBeVisible();
  await page.getByLabel("Your WhatsApp number").fill("+91 91234 56789");
  await sound(page, "My number for the client");
  const shown = await makeLink(page);
  await quiet.goto(shown);
  const contact = quiet.getByTestId("contact").getByRole("link");
  await expect(contact).toHaveText("Contact Gaurav on WhatsApp");
  expect(await contact.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/919123456789\?text=Hi%20Gaurav%2C/);
  await sound(quiet, "Client page with contact");
});

test("the client reads and answers in Hindi, and a reminder is ready when nothing came back", async ({ page, browser }) => {
  // The Hindi is recorded from a real run on 30 December 2026. One line is spoiled here, to see that the code refuses it.
  const recordedHindi = JSON.parse(recorded("hindi.json")) as Record<string, string>;
  let asked: string[] = [];
  await page.route("**/api/translate", (r) => {
    asked = r.request().postDataJSON().lines;
    const lines = Object.fromEntries(asked.map((l, i) => [l, i === asked.length - 1 ? `${recordedHindi[l]} 99` : recordedHindi[l]]));
    return r.fulfill({ json: { lines, call: { model: "recorded", ms: 2100, tried: [] } } });
  });
  await open(page);
  await tab(page, "Client");
  await page.getByRole("switch", { name: "Let the client read and answer in Hindi" }).click();
  await page.getByRole("button", { name: "Translate, then check it" }).click();
  const check = page.getByTestId("hindi-review");
  await expect(check).toContainText("1 point stays in English");
  expect(asked.join(), "our own sentences need no AI").not.toMatch(/Two rounds|A firm limit/);
  await check.getByLabel("I will handle updates").fill("मैं खुद अपडेट करूँगी");
  await sound(page, "The user checks the Hindi");
  if (process.env.SHOTS) await page.getByTestId("hindi-review").screenshot({ path: `${process.env.SHOTS}/hindi-review-${test.info().project.name}.png` });
  const link = await makeLink(page);

  await page.clock.setFixedTime(Date.now() + 3 * 86_400_000);
  await page.reload();
  await expect(page.getByTestId("waited")).toContainText("No answer for 3 days");
  await page.getByRole("button", { name: "Share via WhatsApp" }).click();
  const box = page.getByTestId("whatsapp"), message = box.getByRole("textbox", { name: /^Message/ });
  await expect(box.getByRole("radio", { name: "Reminder" })).toBeChecked();
  await expect(message).toHaveValue(new RegExp(`small reminder[\\s\\S]*${link}[\\s\\S]*हिन्दी`));
  await box.getByRole("button", { name: "Copy message" }).click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, "")).toBe(await message.inputValue());
  await sound(page, "Reminder");
  await box.getByRole("radio", { name: "First message" }).click();
  await expect(message).not.toHaveValue(/reminder/);

  const client = await stranger(browser);
  if (test.info().project.name === "phone") await client.setViewportSize({ width: 390, height: 844 });
  await client.goto(link);
  await expect(client.getByRole("heading", { level: 1 })).toContainText("quick questions");
  await client.getByRole("button", { name: "हिन्दी" }).click();
  await expect(client.getByRole("heading", { level: 1 })).toContainText("छोटे सवाल");
  await expect(client.locator("main")).toHaveAttribute("lang", "hi");
  await sound(client, "The client page in Hindi");
  if (process.env.SHOTS) await client.screenshot({ path: `${process.env.SHOTS}/hindi-${test.info().project.name}.png`, fullPage: true });
  await expect(client.getByRole("radio", { name: /मैं खुद अपडेट करूँगी/ }), "the user’s own correction").toHaveCount(1);
  await client.getByRole("button", { name: "जवाब भेजें" }).click();
  await expect(client.getByRole("alert").filter({ hasText: "कम से कम एक" })).toBeVisible();
  await client.getByRole("radio", { name: /पक्की सीमा/ }).check();
  await client.getByRole("radio", { name: "नहीं, इसे बदलें" }).first().check();
  await client.getByRole("button", { name: "जवाब भेजें" }).click();
  await expect(client.getByRole("heading", { name: "धन्यवाद" })).toBeVisible();
  await expect(client.getByText("पक्की सीमा", { exact: true })).toBeVisible();
  await client.reload();
  await expect(client.getByRole("heading", { name: "धन्यवाद" }), "the page stays in the client’s language").toBeVisible();

  await page.getByTestId("open-link").getByRole("button", { name: "Read the answers and test again" }).click();
  await expect(page.getByTestId("in-hindi")).toContainText("in Hindi");
  await expect(page.getByTestId("round"), "a tap is stored as the English option").toContainText("A firm limit");
  await tab(page, "Overview");
  await page.getByText("What the AI did, and what our code stopped").click();
  await expect(page.getByTestId("ai-step").filter({ hasText: "into Hindi" })).toContainText("1 refused by code");
});

test("without AI, our own questions are still in Hindi and the rest is honestly in English", async ({ page, browser }) => {
  await open(page);
  await tab(page, "Client");
  await page.getByRole("switch", { name: "Let the client read and answer in Hindi" }).click();
  await page.getByRole("button", { name: "Translate, then check it" }).click();
  await expect(page.getByTestId("hindi-review")).toContainText("The AI could not translate now");
  const link = await makeLink(page);
  await expect(page.getByTestId("hindi")).toContainText("The AI could not translate now");
  const client = await stranger(browser);
  await client.goto(link);
  await client.getByRole("button", { name: "हिन्दी" }).click();
  await expect(client.getByText("कीमत में दो बार बदलाव शामिल हैं।")).toBeVisible();
  await expect(client.getByText("What is the policy for returning funds to customers?").first()).toBeVisible();
});

test("a chat file can be opened, and other files are refused", async ({ page }) => {
  await page.goto("/new");
  await expect(page.getByRole("button", { name: "Test this project" })).toBeEnabled();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "photo.zip", mimeType: "application/zip", buffer: Buffer.from("no zip") });
  await expect(page.getByRole("alert").filter({ hasText: "WhatsApp export" })).toBeVisible();
  await input.setInputFiles({ name: "WhatsApp Chat with Meera.txt", mimeType: "text/plain", buffer: Buffer.from("30/12/26, 10:12 am - Meera: We need a shop for our cakes\n30/12/26, 10:13 am - Rohan: Sure, 10 pages") });
  await page.getByRole("checkbox", { name: /Meera/ }).check();
  await page.getByRole("button", { name: "Use only their words" }).click();
  await expect(page.getByRole("textbox", { name: "Your client’s message" })).toHaveValue("We need a shop for our cakes");
});

test("the AI’s steps are shown with what the code stopped", async ({ page }) => {
  await page.route("**/api/analyze", (r) => r.fulfill({ contentType: "application/x-ndjson", body: recorded("analyze.ndjson").split("\n").map((l) => { if (!l.startsWith('{"type":"done"')) return l; const x = JSON.parse(l); x.brief.id = randomUUID(); x.brief.steps = [{ job: "read", model: "backup-model", ms: 2100, made: 27, stopped: 4, tried: [{ model: "first-model", why: "rate_limited" }] }]; return JSON.stringify(x); }).join("\n") }));
  await page.goto("/new");
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Test this project" }).click();
  await page.locator("#ai-work summary").first().click();
  await expect(page.getByTestId("ai-step")).toContainText("first-model was busy, so the next model took over.");
  await expect(page.getByTestId("ai-step")).toContainText("4 changed or refused by code");
  await sound(page, "AI steps");
  await page.getByRole("link", { name: "Everything our code changed or left over" }).click();
  await expect(page.locator("#log")).toHaveAttribute("open", "");
});

test("the demo video opens, can be played with captions, and closes", async ({ page, request }) => {
  await page.goto("/new");
  await page.getByRole("button", { name: "Watch the demo" }).click();
  const demo = page.getByRole("dialog", { name: "Demo video" });
  await expect(demo.locator("video")).toBeVisible();
  await expect(demo.locator("video source")).toHaveAttribute("src", "/demo.mp4");
  for (const [path, type] of [["/demo.mp4", "video/mp4"], ["/demo.vtt", "text/vtt"], ["/demo.jpg", "image/jpeg"]]) {
    const r = await request.get(path);
    expect(r.status(), path).toBe(200);
    expect(r.headers()["content-type"], path).toContain(type);
  }
  await demo.getByRole("button", { name: "Close the video" }).click();
  await expect(page.locator("video"), "the video stops when it is closed").toHaveCount(0);
});

test("projects can be duplicated and searched, and the copy is saved", async ({ page }) => {
  await open(page);
  await page.getByRole("textbox", { name: "Project title" }).fill("Cake shop");
  await page.goto("/projects");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Duplicate project Cake shop" }).click();
  await expect(page.getByRole("link", { name: "Cake shop (copy)" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search projects" }).fill("copy");
  await expect(page.getByRole("status")).toHaveText("1 of 2 projects");
  await page.getByRole("searchbox", { name: "Search projects" }).fill("zebra");
  await expect(page.getByRole("status")).toContainText("No project contains");
  await expect.poll(async () => page.evaluate(async () => (await (await fetch("/api/projects")).json()).projects.length)).toBe(2);
  await page.getByRole("searchbox", { name: "Search projects" }).fill("copy");
  await sound(page, "Search");
  await page.getByRole("link", { name: "Cake shop (copy)" }).click();
  await expect(page.getByTestId("verdict")).toBeVisible();
});

test("tips help on a first visit and stay closed", async ({ page }) => {
  await open(page);
  const tip = page.getByRole("complementary", { name: "Tip" });
  await expect(tip).toContainText("Start here");
  await tip.getByRole("button", { name: "Close this tip" }).click();
  await expect(tip).toHaveCount(0);
  await tab(page, "Scope");
  await expect(tip).toContainText("exact words");
  await tip.getByRole("button", { name: "Hide all tips" }).click();
  await tab(page, "Brief");
  await expect(page.getByTestId("paper")).toBeVisible();
  await expect(tip).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("paper")).toBeVisible();
  await expect(tip).toHaveCount(0);
});

test("a quote leads to its place in the message", async ({ page }) => {
  await open(page);
  await tab(page, "Scope");
  await page.getByTestId("requirement").filter({ hasText: "order cakes online" }).getByTestId("quote").click();
  await expect(page.locator("#active-quote")).toBeInViewport();
  expect(await page.getByTestId("source-text").innerText()).toContain("definitely before our opening on 14 March. Budget is around ₹60,000.");
});

test("the user decides what is asked, and the client sees only that", async ({ page, browser }) => {
  await open(page);
  await tab(page, "Test");
  await page.getByText("Add a situation you have seen go wrong").click();
  await page.getByLabel("What happens").fill("Two people order the last cake.");
  await page.getByLabel("What must be decided").fill("Who gets it?");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByTestId("situation").filter({ hasText: "the last cake" })).toBeVisible();
  await tab(page, "Client");
  const asked = page.locator('[data-testid="question"][data-asked="true"]');
  await expect(asked.filter({ hasText: "Two people order" })).toBeVisible();
  const first = (await asked.first().getByRole("textbox").inputValue());
  await asked.first().getByRole("button", { name: /^Leave out/ }).click();
  const link = await makeLink(page);
  const client = await stranger(browser);
  await client.goto(link);
  await expect(client.getByText("Two people order the last cake. Who gets it?").first()).toBeAttached();
  await expect(client.getByText(first)).toHaveCount(0);
  const html = await client.content();
  expect(html, "private parts of the project never reach the client").not.toMatch(/If nobody asks|Not safe to price|We'll send the photos/);

  // On a phone there is nothing to scan with, so the code is only on larger screens.
  await expect(page.getByRole("img", { name: "QR code of the client link" })).toHaveCount(page.viewportSize()!.width > 640 ? 1 : 0);
  const close = page.getByRole("button", { name: "Close the link and change the questions" });
  await close.click();
  await page.getByRole("dialog").getByRole("button", { name: "Keep it" }).click();
  await expect(page.getByTestId("open-link")).toBeVisible();
  await close.click();
  await page.getByRole("dialog").getByRole("button", { name: "Close the link" }).click();
  await expect(page.getByRole("button", { name: "Make the client link" })).toBeVisible();
  await client.reload();
  await expect(client.getByRole("heading", { name: "This link is no longer open" })).toBeVisible();
});

test("empty input and a real AI failure are explained, and Basic mode works without AI", async ({ page }) => {
  await page.goto("/new");
  await page.getByRole("button", { name: "Test this project" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "message first" })).toBeVisible();
  await page.getByRole("button", { name: "Conflicting request" }).click();
  await page.getByRole("button", { name: "Test this project" }).click();
  await page.getByRole("button", { name: "Continue in Basic mode" }).click();
  await expect(page.getByText("Made without AI.")).toBeVisible();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-level", "blocked");
  await tab(page, "Scope");
  const both = page.locator("#contradictions li").filter({ hasText: "10 April" });
  await expect(both).toContainText("2 April");
  await both.getByRole("textbox").fill("2 April");
  await both.getByRole("textbox").press("Enter");
  await expect(both.getByRole("img", { name: "Settled" })).toBeVisible();
});

test("a broken server answer never becomes a project", async ({ page }) => {
  await page.route("**/api/analyze", (r) => r.fulfill({ contentType: "application/x-ndjson", body: '{"type":"done","brief":{"version":2,"title":"x"}}\n' }));
  await page.goto("/new");
  await page.getByRole("button", { name: "One vague line" }).click();
  await page.getByRole("button", { name: "Test this project" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "could not read" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your client’s message" })).toHaveValue("Build a modern website quickly.");
});

test("when the AI cannot read a pasted reply, numbered answers still work", async ({ page }) => {
  await open(page);
  await tab(page, "Client");
  await page.getByLabel("The client’s reply").fill("1. A firm limit");
  await page.getByRole("button", { name: "Read the reply" }).click();
  await page.getByRole("button", { name: "Match numbered answers" }).click();
  const card = page.getByTestId("proposal").filter({ hasText: "A firm limit" });
  await expect(card).toHaveAttribute("data-state", "open");
  await card.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId("proposal").first()).toHaveAttribute("data-state", "skipped");
});

async function sound(page: Page, name: string) {
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(wide, `${name}: sideways scrolling`).toBeLessThanOrEqual(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name} ${name.replace(/\W+/g, "-")}.png`, fullPage: true });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(" | ")}`), name).toEqual([]);
}
test("public pages have no accessibility errors or sideways scrolling", async ({ page }) => {
  for (const path of ["/", "/new", "/login", "/signup", "/reset", "/account", "/about", "/projects", "/no-such-page", "/c/this-link-does-not-exist-at-all"]) { await page.goto(path); await sound(page, path); }
});
test("project and client pages have no accessibility errors or sideways scrolling", async ({ page }) => {
  await open(page);
  for (const v of ["Overview", "Scope", "Test", "Client", "Brief"]) { await tab(page, v); await sound(page, v); }
  const link = await makeLink(page);
  await sound(page, "Open link");
  await page.goto(link);
  await sound(page, "Client page");
  await page.goto("/projects");
  await expect(page.getByText("Waiting for your client")).toBeVisible();
  await sound(page, "Project list");
});
