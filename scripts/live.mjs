import { spawnSync } from "node:child_process";
const env = { ...process.env, LIVE: "1" };
if (!env.ANTHROPIC_API_KEY && !env.GEMINI_API_KEY) env.AI_PROVIDER = "claude-cli";
process.exit(spawnSync("npx", ["vitest", "run"], { stdio: "inherit", env, shell: true }).status ?? 1);
