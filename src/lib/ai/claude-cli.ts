import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { z } from "zod";
import { AIError, type AIProvider, type GenerateInput, type Tier } from "./provider";

/**
 * Development only. Uses the developer's own signed-in Claude Code command, so the real
 * pipeline can be tested before an API key exists. index.ts refuses to use it when deployed.
 */
export class ClaudeCliProvider implements AIProvider {
  readonly name = "claude-cli";
  model(tier: Tier) {
    return tier === "reader" ? process.env.AI_READER_MODEL || "claude-opus-5-6" : process.env.AI_BUILDER_MODEL || "claude-sonnet-5-6";
  }
  generate<T>({ tier, system, prompt, schema, signal }: GenerateInput<T>) {
    const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
    delete jsonSchema.$schema;
    return new Promise<unknown>((resolve, reject) => {
      const child = spawn(
        "claude",
        ["-p", "--model", this.model(tier), "--system-prompt", system, "--tools", "", "--setting-sources", "", "--strict-mcp-config",
          "--no-session-persistence", "--output-format", "json", "--effort", tier === "reader" ? "medium" : "low", "--json-schema", JSON.stringify(jsonSchema)],
        { cwd: tmpdir(), signal, windowsHide: true },
      );
      let out = "";
      let err = "";
      child.stdout.setEncoding("utf8").on("data", (d) => (out += d));
      child.stderr.setEncoding("utf8").on("data", (d) => (err += d));
      child.on("error", (e) => reject(new AIError(signal.aborted ? "timeout" : "unavailable", String(e))));
      child.on("close", () => {
        try {
          const data = JSON.parse(out);
          if (data.is_error || !data.structured_output) reject(new AIError("invalid_output", String(data.result ?? data.subtype).slice(0, 300)));
          else resolve(data.structured_output);
        } catch {
          reject(new AIError("unavailable", err.slice(0, 300) || "No output from the claude command."));
        }
      });
      child.stdin.end(prompt, "utf8");
    });
  }
}
