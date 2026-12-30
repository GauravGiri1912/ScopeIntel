import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

const external = process.env.BASE_URL;
export default defineConfig({
  testDir: "tests/e2e",
  // These tests check behaviour, not speed, so a slow computer gets time to finish.
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: true,
  workers: 3,
  reporter: "list",
  use: { baseURL: external ?? "http://localhost:3100", permissions: ["clipboard-read", "clipboard-write"], trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 850 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  // A new, empty database for every run. No API key here on purpose, so the "AI is not available" path is tested for real.
  webServer: external ? undefined : [{ command: "node tests/e2e/pretend-google.mjs", url: "http://localhost:3101/up", reuseExistingServer: false }, { command: "npm start -- -p 3100", url: "http://localhost:3100", reuseExistingServer: false, env: { GEMINI_API_KEY: "", GOOGLE_CLIENT_ID: "test-client", GOOGLE_CLIENT_SECRET: "test-secret", GOOGLE_TEST_URL: "http://localhost:3101", GROQ_API_KEY: "", AI_PROVIDER: "", DATABASE_URL: "", LOCAL_DB_DIR: join(tmpdir(), `scopeintel-e2e-${Date.now()}`) } }],
});
