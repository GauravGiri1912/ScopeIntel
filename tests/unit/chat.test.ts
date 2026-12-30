import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { generateFirst, AIError, type AIProvider } from "@/lib/ai/provider";
import { analyze } from "@/lib/ai/pipeline";
import { clientWords, parseChat, textFromZip } from "@/lib/chat";
import { CHAT_SAMPLE, SAMPLES } from "@/lib/samples";
import { MAX_REQUEST_CHARS, type Call, type Reading, type Situations } from "@/lib/schema";

const LRM = "\u200e", NNBSP = "\u202f";
describe("reading a chat", () => {
  it.each([
    ["Android", "30/12/26, 10:12 am - Meera: Hi\n30/12/26, 10:13 am - Rohan: Hello"],
    ["Android, 24 hours, narrow space", `12/30/26, 22:12 - Meera: Hi\n12/30/26, 10:13${NNBSP}PM - Rohan: Hello`],
    ["iPhone", `${LRM}[30/12/26, 10:12:05${NNBSP}AM] Meera: Hi\n[30/12/26, 10:13:05${NNBSP}AM] Rohan: Hello`],
    ["copied from WhatsApp Web", "[10:12 am, 30/12/2026] Meera: Hi\n[10:13 am, 30/12/2026] Rohan: Hello"],
    ["copied on a phone", "[30/12, 10:12 am] Meera: Hi\n[30/12, 10:13 am] Rohan: Hello"],
  ])("understands the format: %s", (_n, text) => {
    expect(parseChat(text)!.messages).toEqual([{ who: "Meera", text: "Hi" }, { who: "Rohan", text: "Hello" }]);
  });
  it("keeps long messages together and leaves out what WhatsApp wrote", () => {
    const c = parseChat("30/12/26, 10:10 am - Meera created group “Cakes”\n30/12/26, 10:12 am - Meera: Two things:\n1. a menu\n2. a map\n30/12/26, 10:13 am - Meera: <Media omitted>\n30/12/26, 10:14 am - +91 98765 43210: note: call me <This message was edited>\n30/12/26, 10:15 am - Meera: This message was deleted")!;
    expect(c.messages).toEqual([{ who: "Meera", text: "Two things:\n1. a menu\n2. a map" }, { who: "+91 98765 43210", text: "note: call me" }]);
  });
  it("does not take a normal message for a chat", () => {
    for (const s of SAMPLES) expect(parseChat(s.text), s.id).toBeNull();
    expect(parseChat("Hi, here is what he wrote:\n30/12/26, 10:12 am - Meera: Hi\n30/12/26, 10:13 am - Meera: Bye")).toBeNull();
    expect(parseChat("10:30 - open\n18:00 - close")).toBeNull();
  });
});

describe("only the client's words", () => {
  const chat = parseChat(CHAT_SAMPLE)!;
  it("leaves out the user's own offer, even when the client said ok", () => {
    const { text, use } = clientWords(chat, ["Meera"]);
    expect(text).toContain("Our budget is ₹50,000");
    expect(text).not.toMatch(/5 pages|60,000|admin|rounds|Haan|Ok|Rohan|Meera/);
    expect(use).toMatchObject({ used: 6, others: 4, older: 0 });
    expect(use.short.map((s) => s.client)).toEqual(["Haan", "Ok 👍"]);
    expect(use.short[0].you).toContain("5 pages, ok?");
  });
  it("keeps answers that say more than yes", () => {
    const c = parseChat("30/12/26, 10:12 am - R: UPI?\n30/12/26, 10:13 am - M: Yes, only UPI\n30/12/26, 10:13 am - M: No blog\n30/12/26, 10:13 am - M: ji haan, theek hai!")!;
    expect(clientWords(c, ["M"]).text).toBe("Yes, only UPI\nNo blog");
  });
  it("keeps the newest messages of a very long chat, and says how many did not fit", () => {
    const c = parseChat(Array.from({ length: 900 }, (_, i) => `30/12/26, 10:12 am - ${i % 9 ? "M" : "R"}: message number ${i} about the cake shop`).join("\n"))!;
    const { text, use } = clientWords(c, ["M"]);
    expect(text.length).toBeLessThanOrEqual(MAX_REQUEST_CHARS);
    expect(text).toContain("number 899 ");
    expect(use.older).toBeGreaterThan(0);
    expect(use.used + use.older).toBe(800);
  });
});

function zip(files: [name: string, data: Buffer, packed: boolean][]) {
  const parts: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  for (const [name, data, packed] of files) {
    const n = Buffer.from(name), body = packed ? deflateRawSync(data) : data;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(packed ? 8 : 0, 8); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(packed ? 8 : 0, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(l, n, body); dir.push(c, n); at += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, d, e]);
  return new Uint8Array(all).buffer as ArrayBuffer;
}
describe("a WhatsApp export as a zip file", () => {
  it.each([true, false])("finds the chat next to the pictures (packed: %s)", async (packed) => {
    expect(await textFromZip(zip([["IMG-1.jpg", Buffer.from([1, 2, 3]), false], ["WhatsApp Chat with Meera.txt", Buffer.from(CHAT_SAMPLE), packed]]))).toBe(CHAT_SAMPLE);
  });
  it("refuses other files, broken files and a chat that unpacks to something huge", async () => {
    expect(await textFromZip(zip([["a.jpg", Buffer.from("x"), false]]))).toBeNull();
    expect(await textFromZip(new TextEncoder().encode("not a zip at all, really not").buffer as ArrayBuffer)).toBeNull();
    expect(await textFromZip(zip([["a.txt", Buffer.alloc(6_000_000, 97), true]]))).toBeNull();
  });
});

describe("the record of AI steps", () => {
  const ai = (name: string, run: AIProvider["generate"]): AIProvider => ({ name, model: () => name, generate: run });
  it("names the model that answered and the ones that could not", async () => {
    let call: Call | undefined;
    await generateFirst([ai("a", async () => { throw new AIError("rate_limited"); }), ai("b", async () => ({ ok: true }))], { tier: "reader", system: "", prompt: "", schema: z.object({ ok: z.boolean() }), signal: AbortSignal.timeout(1000), onCall: (c) => { call = c; } });
    expect(call).toMatchObject({ model: "b", tried: [{ model: "a", why: "rate_limited" }] });
  });
  it("counts what the code refused, from the real answers", async () => {
    const source = "We need a shop for cakes. Orders close at 6 pm.";
    const reading: Reading = { title: "Cakes", requirements: [{ text: "A shop for cakes", quote: "a shop for cakes", category: "functional" }, { text: "A loyalty card", quote: "we want a loyalty card", category: "functional" }], ambiguities: [], decisions: [], contradictions: [], deliverables: [], suggestions: [] };
    const moment = (kind: "cancel" | "runout" | "work") => ({ kind, scene: `Something with ${kind} happens.`, question: "Who pays for it?", options: ["Us", "The customer"], risk: "Nobody planned the money for that." });
    const situations: Situations = { clear: [], open: [moment("cancel"), moment("runout"), moment("work")] };
    const verdicts = [{ id: "s1", settled: true, answer: "We pay", quote: "we always pay", doubt: "" }, { id: "s2", settled: false, answer: "", quote: "", doubt: "" }, { id: "s3", settled: false, answer: "", quote: "", doubt: "" }];
    const one = ai("m", async (i) => (i.prompt.includes("s1") ? { verdicts } : i.tier === "reader" ? reading : situations));
    const b = await analyze([one], source, AbortSignal.timeout(5000));
    expect(b.steps.map((s) => [s.job, s.made, s.stopped])).toEqual([["read", 2, 1], ["imagine", 3, 0], ["test", 3, 1]]);
  });
});
