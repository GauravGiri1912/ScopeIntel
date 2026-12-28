// Prints the saved results of "npm run test:live" in a short, readable form.
import { readdirSync, readFileSync } from "node:fs";
const dir = "test-results/live/";
const only = process.argv.slice(2);
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && (!only.length || only.includes(x.slice(0, -5))))) {
  const { seconds, brief: b, message } = JSON.parse(readFileSync(dir + f, "utf8"));
  console.log(`\n===== ${f} "${b.title}" ${seconds.map((s) => s.toFixed(0) + "s").join(" + ")}`);
  for (const r of b.requirements) console.log(`${r.status === "confirmed" ? "OK " : "?? "} [${r.category}] ${r.text}  <<${r.evidence.quote}>> ${r.note}`);
  console.log("DEC ", b.decisions.map((d) => `${d.id}:${d.status}`).join(" "));
  console.log("AMB ", b.ambiguities.map((a) => a.phrase).join(" | "));
  console.log("CON ", b.contradictions.map((c) => c.summary).join(" | "));
  console.log("DEL ", b.deliverables.map((d) => `${d.basis[0]}:${d.text}`).join(" | "));
  console.log("BLIND", b.blindSpots.map((s) => `${s.decision}=${s.kind === "shared" ? "ALL " + s.votes[0].option : s.votes.map((v) => v.option).join("/")}`).join("  "));
  for (const c of b.caught) console.log("CAUGHT", c.check, "|", c.claim, "|", c.result);
  console.log("UNUSED", b.unused.map((u) => u.quote).join(" | "));
  console.log("MESSAGE\n" + message);
}
