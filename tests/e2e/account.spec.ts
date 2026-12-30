import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/* The database, cookies and passwords are real. The sample project needs no AI. */
const PASS = "paper cake river";
const address = () => `asha-${randomUUID().slice(0, 8)}@example.com`;
async function sample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open a sample project" }).click();
  await expect(page.getByTestId("verdict")).toBeVisible();
  return page.url().split("/p/")[1].split("#")[0];
}
async function signUp(page: Page, email: string) {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Asha Rao");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASS);
  await page.getByRole("button", { name: "Create account" }).click();
  const code = await page.getByTestId("recovery").innerText();
  await expect(page.getByRole("button", { name: "Go to my projects" })).toBeDisabled();
  await page.getByLabel("I have saved my code").check();
  await page.getByRole("button", { name: "Go to my projects" }).click();
  await expect(page.getByText("Saved in your account, on every device.")).toBeVisible();
  return code;
}
async function signIn(page: Page, email: string, password = PASS) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const signOut = async (page: Page) => { await page.getByLabel(/^Your account/).click(); await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Sign out" }).click(); await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible(); };
const wrong = (page: Page) => expect(page.getByRole("alert").filter({ hasText: "The email or the password is not right." })).toBeVisible();
const project = (page: Page) => page.getByRole("link", { name: /Bakery Website/ });

test("the landing page lets a visitor play the client", async ({ page }) => {
  await page.goto("/");
  const stage = page.getByRole("region", { name: "Try it: you are the client" });
  await expect(stage).toContainText("Not safe to price yet");
  for (const o of ["They can change the date", "It shows as sold out", "We do it ourselves"]) await stage.getByRole("button", { name: o }).click();
  await expect(stage).toContainText("Now you can price it");
  await stage.getByRole("button", { name: "Start over" }).click();
  await expect(stage).toContainText("Not safe to price yet");
  await page.getByRole("link", { name: "Test a client message" }).click();
  await expect(page.getByRole("textbox", { name: "Your client’s message" })).toBeVisible();
});

test("work made before signing up comes along, opens on another device, and leaves with the person", async ({ page, browser }) => {
  const email = address(), id = await sample(page);
  await signUp(page, email);
  await expect(project(page)).toHaveCount(1);

  const other = await (await browser.newContext()).newPage();
  await other.goto(`/login?next=/p/${id}`);
  await signIn(other, email, "not the password");
  await wrong(other);
  await signIn(other, email);
  await expect(other.getByTestId("verdict")).toBeVisible();

  await page.goto("/projects");
  await signOut(page);
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();
  expect(await page.evaluate(() => Object.entries(localStorage).filter(([k, v]) => k.startsWith("scopeintel:") && /bakery/i.test(v)))).toEqual([]);
  await page.goto(`/p/${id}`);
  await expect(page.getByRole("heading", { name: "This project is not here" })).toBeVisible();
});

test("two people on one computer never see each other’s projects", async ({ page }) => {
  const first = address(), second = address();
  await sample(page);
  await signUp(page, first);
  await expect(project(page)).toHaveCount(1);
  await signOut(page);
  await signUp(page, second);
  await expect(page.getByRole("heading", { name: "No projects yet" })).toBeVisible();
  await signOut(page);
  await page.goto("/login");
  await signIn(page, first);
  await expect(project(page)).toHaveCount(1);
});

test("a session that ended elsewhere is explained, and edits are saved after signing in again", async ({ page, browser }) => {
  const email = address(), id = await sample(page);
  await signUp(page, email);
  // A new password on another device signs this one out.
  const other = await (await browser.newContext()).newPage();
  await other.goto("/login?next=/account");
  await signIn(other, email);
  await other.getByLabel("Current password").fill(PASS);
  await other.getByLabel("New password").fill("another long one");
  await other.getByRole("button", { name: "Change password" }).click();
  await expect(other.getByRole("status").filter({ hasText: "Your password is changed." })).toBeVisible();

  await page.goto(`/p/${id}`);
  await expect(page.getByText("You are signed out.").first()).toBeVisible();
  await page.goto(`/p/${id}#scope`);
  await page.getByTestId("requirement").first().getByRole("textbox").first().fill("Edited while signed out.");
  await page.getByRole("link", { name: "sign in again" }).click();
  await signIn(page, email, "another long one");
  await expect(page.getByTestId("verdict")).toBeVisible();
  await other.goto(`/p/${id}#scope`);
  await expect(async () => {
    // Going to the same address with a # does not load the page again.
    await other.reload();
    await expect(other.getByTestId("requirement").first().getByRole("textbox").first()).toHaveValue("Edited while signed out.", { timeout: 2000 });
  }).toPass();
});

test("the recovery code opens the account once, and the account can be deleted", async ({ page }) => {
  const email = address(), code = await signUp(page, email);
  await signOut(page);
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  // Both pages have an email field, so wait for the new one.
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Recovery code").fill(code.toLowerCase());
  await page.getByLabel("New password").fill("another long one");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByTestId("recovery")).not.toHaveText(code);
  await page.getByLabel("I have saved my code").check();
  await page.getByRole("button", { name: "Go to my projects" }).click();

  await page.goto("/account");
  await page.getByRole("textbox", { name: "Your password" }).fill("not the password");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "not your current password" })).toBeVisible();
  await page.getByRole("textbox", { name: "Your password" }).fill("another long one");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/login");
  await signIn(page, email, "another long one");
  await wrong(page);
});

test("cookies are out of reach for scripts, other websites are refused, and guessing is slowed down", async ({ page, request }) => {
  const email = address();
  await signUp(page, email);
  const session = (await page.context().cookies()).find((c) => c.name === "scopeintel_session")!;
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("scopeintel_session");
  expect((await request.post("/api/account/session", { headers: { origin: "https://evil.example" }, data: { email, password: PASS } })).status()).toBe(403);
  const codes: number[] = [];
  for (let i = 0; i < 11; i++) codes.push((await request.post("/api/account/session", { data: { email, password: `wrong ${i}` } })).status());
  expect(codes).toEqual([...Array(10).fill(401), 429]);
});

/* A pretend Google (pretend-google.mjs) answers here. Our own server, cookies and database are real. */
async function google(page: Page, email: string, o: { button?: string; cancel?: boolean; unproved?: boolean } = {}) {
  await page.getByRole("button", { name: o.button ?? "Continue with Google" }).click();
  await page.getByLabel("Google email").fill(email);
  if (o.unproved) await page.getByLabel("not verified").check();
  await page.getByRole("button", { name: o.cancel ? "Cancel" : "Allow" }).click();
}
test("signing in with Google brings guest work along, returns to the same account, and it can be deleted", async ({ page, browser }) => {
  const email = address(), id = await sample(page);
  await page.goto("/signup");
  await google(page, email);
  await expect(page.getByText("Saved in your account, on every device.")).toBeVisible();
  await expect(project(page)).toHaveCount(1);
  const other = await (await browser.newContext()).newPage();
  await other.goto(`/login?next=/p/${id}`);
  await google(other, email);
  await expect(other.getByTestId("verdict")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByTestId("confirmed")).toContainText("Email confirmed by Google");
  await expect(page.getByRole("heading", { name: "Change your password" })).toHaveCount(0);
  await page.getByLabel("Your email, to be sure").fill("somebody@example.com");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "not the email of this account" })).toBeVisible();
  await page.getByLabel("Your email, to be sure").fill(email);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
});
test("a typed address is confirmed only by the Google account with the same address", async ({ page }) => {
  const email = address();
  await signUp(page, email);
  await page.goto("/account");
  const line = page.getByTestId("confirmed");
  await expect(line).toContainText("Email not confirmed");
  await google(page, address(), { button: "Confirm with Google" });
  await expect(page.getByRole("alert").filter({ hasText: "another Google account" })).toBeVisible();
  await expect(line).toContainText("Email not confirmed");
  await google(page, email, { button: "Confirm with Google" });
  await expect(line).toContainText("Email confirmed by Google");
  // The person was signed in, so the password stays.
  await signOut(page);
  await page.goto("/login");
  await signIn(page, email);
  await expect(page.getByText("Saved in your account, on every device.")).toBeVisible();
});
test("the owner of an address takes it back from someone who only typed it", async ({ page, browser }) => {
  const email = address();
  await signUp(page, email);
  const owner = await (await browser.newContext()).newPage();
  await owner.goto("/login");
  await google(owner, email);
  await expect(owner.getByText("The old password and recovery code no longer work")).toBeVisible();
  const again = await (await browser.newContext()).newPage();
  await again.goto("/login");
  await signIn(again, email);
  await wrong(again);
  expect((await page.request.get("/api/account").then((r) => r.json())).account).toBeNull();
});
test("Google says no, an address is unproved, or the way back is not ours: nobody is signed in", async ({ page }) => {
  await page.goto("/login");
  await google(page, address(), { cancel: true });
  await expect(page.getByRole("alert").filter({ hasText: "Nothing was changed" })).toBeVisible();
  await google(page, address(), { unproved: true });
  await expect(page.getByRole("alert").filter({ hasText: "could not confirm" })).toBeVisible();
  await page.goto("/api/account/google/callback?code=stolen&state=guessed-guessed-guessed");
  await expect(page.getByRole("alert").filter({ hasText: "started in another browser" })).toBeVisible();
  expect((await page.request.get("/api/account").then((r) => r.json())).account).toBeNull();
});
test("a slip in a well-known address is noticed before the account is made", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill("asha@gmial.com");
  await expect(page.getByText("Did you mean asha@gmail.com?")).toBeVisible();
  await page.getByRole("button", { name: "Yes, use it" }).click();
  await expect(page.getByLabel("Email")).toHaveValue("asha@gmail.com");
  await expect(page.getByText("Did you mean")).toHaveCount(0);
});
