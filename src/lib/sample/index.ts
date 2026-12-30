/**
 * The sample project: a recording of the real app and the real AI, made by scripts/record-sample.mjs.
 * It opens at once and needs no AI. It is always labelled as a recording, also on the printed brief.
 */
import { BriefSchema, type Brief } from "../schema";

export async function sampleProject(answered = false): Promise<Brief> {
  const recording: unknown = answered ? (await import("./answered.json")).default : (await import("./start.json")).default;
  const b = BriefSchema.parse(recording);
  // The recording shows the moment the answers arrive, so nothing in it has been accepted yet.
  const checks = b.checks.map((c) => (c.evidence?.msg ? { ...c, seen: false } : c));
  return { ...b, checks, id: crypto.randomUUID(), updatedAt: new Date().toISOString() };
}
export const recordedOn = (b: Brief) => (b.sample ? new Date(b.sample.recorded).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "");
