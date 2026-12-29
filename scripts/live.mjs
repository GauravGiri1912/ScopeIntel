import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const env = { ...process.env, LIVE: "1" };
if (!env.GEMINI_API_KEY && !env.GROQ_API_KEY) { console.error("Set GEMINI_API_KEY or GROQ_API_KEY in .env first."); process.exit(1); }
process.exit(spawnSync("npx", ["vitest", "run", ...process.argv.slice(2)], { stdio: "inherit", env, shell: true }).status ?? 1);
