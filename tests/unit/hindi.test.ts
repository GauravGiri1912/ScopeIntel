import { describe, expect, it } from "vitest";
import { fitsHindi, fixedHindi, fixedLines, hindiPage, knownLines, linesToTranslate, WORDS } from "@/lib/hindi";
import { usualAssumptions } from "@/lib/assumptions";
import { offTopic, putOff, bareYes } from "@/lib/fit";
import { facts, findConflicts } from "@/lib/conflicts";
import { runGate } from "@/lib/gate";
import { findHedge, isNegative } from "@/lib/lexicon";
import { AnswersSchema, PageSchema } from "@/lib/server/projects";
import { plainChecks } from "@/lib/situations";
import { locate, sentences, slice, stems } from "@/lib/text";
import { daysSince, inviteText } from "@/lib/whatsapp";

const hedge = (s: string) => findHedge(s, s);

describe("our own Hindi sentences", () => {
  it("belong to sentences that are still in the app", () => {
    const known = knownLines();
    for (const c of ["order book member", "website for something old"].flatMap(plainChecks)) { known.add(`${c.scene} ${c.question}`); c.options.forEach((o) => known.add(o)); }
    expect(fixedLines().filter((l) => !known.has(l))).toEqual([]);
  });
  it("pass the same checks as the AI’s lines", () => {
    expect(fixedLines().filter((l) => !fitsHindi(l, fixedHindi(l)!))).toEqual([]);
  });
  it("cover every usual guess and every plain situation", () => {
    const guesses = usualAssumptions((["done", "platform", "approver", "revisions", "hosting", "upkeep"] as const).map((id) => ({ id, status: "missing" }) as never));
    expect(guesses).toHaveLength(6);
    expect(guesses.filter((g) => !fixedHindi(g.text))).toEqual([]);
    const plain = ["order", "website for members, replace the old one"].flatMap(plainChecks);
    expect(plain.flatMap((c) => [`${c.scene} ${c.question}`, ...c.options]).filter((l) => !fixedHindi(l))).toEqual([]);
  });
  it("keep the client’s own words inside a question", () => {
    expect(fixedHindi("You wrote “around ₹60,000”. Is that a firm limit, or is there some room?")).toContain("“around ₹60,000”");
  });
  it("have the same words in both languages", () => expect(Object.keys(WORDS.hi)).toEqual(Object.keys(WORDS.en)));
});

describe("the AI’s Hindi", () => {
  it.each([
    ["Is ₹60,000 the limit?", "क्या ₹60,000 सीमा है?"], ["No refund", "पैसे वापस नहीं"], ["Mark it as unavailable", "“उपलब्ध नहीं” लिखें"], ["Open until 9:30", "९:३० तक खुला"],
  ])("takes %s", (en, hi) => expect(fitsHindi(en, hi)).toBe(true));
  it.each([
    ["Is ₹60,000 the limit?", "क्या ₹50,000 सीमा है?", "a changed number"], ["Two or 3 cakes?", "दो या तीन केक?", "a lost digit"],
    ["No refund", "पैसे वापस", "a lost no"], ["Full refund", "पैसे वापस नहीं", "an added no"], ["Free until Friday", "शुक्रवार तक मुफ़्त नहीं", "an added no after until"], ["Who pays?", "Who pays?", "no Hindi"],
    ["Who pays?", "ग्राहक पैसे देगा।", "a question that became an answer"], ["You wrote “asap”. When?", "आपने “जल्दी” लिखा। कब?", "a changed quote"],
    ["Pay online", "ऑनलाइन https://bad.example", "an added address"], ["Hide it", "उसे छिपा दें ".repeat(20), "far too long"],
  ])("refuses %s → %s (%s)", (en, hi) => expect(fitsHindi(en, hi)).toBe(false));

  const q = (id: string, text: string, options: string[]) => ({ id, text, context: "", options });
  it("is asked only for lines that are not ours, and never for the client’s own words", () => {
    const page = { questions: [q("a", "Who bakes?", ["I do", "I will"]), q("c", "Which date is right?", ["Launch by 14 March", "Opening is 20 March"])], assumptions: [{ id: "revisions", text: "Two rounds of changes are included." }] };
    expect(linesToTranslate(page, ["c"])).toEqual(["Who bakes?", "I do", "Which date is right?"]);
  });
  it("leaves a whole question in English when one line of it fails, or two answers become the same", () => {
    const page = { questions: [q("a", "Who bakes?", ["I do", "My team"]), q("b", "Who packs?", ["Mum", "Mother"]), q("c", "Who cleans?", [])], assumptions: [] };
    const r = hindiPage(page, [], { "Who bakes?": "कौन बनाता है?", "I do": "मैं", "My team": "my team", "Who packs?": "कौन पैक करता है?", Mum: "माँ", Mother: "माँ", "Who cleans?": "कौन सफ़ाई करता है?" });
    expect(r).toEqual({ lines: { "Who cleans?": "कौन सफ़ाई करता है?" }, left: 2 });
  });
  it("is not needed for a page made only of our sentences", () => {
    const page = { questions: [q("a", "Who will give the final approval?", ["I will", "Someone above me"])], assumptions: [{ id: "x", text: "Two rounds of changes are included." }] };
    expect(linesToTranslate(page, [])).toEqual([]);
    expect(hindiPage(page, [], {}).left).toBe(0);
  });
});

describe("answers written in Hindi", () => {
  it.each(["शायद 20 मार्च", "हो सकता है दो बार", "अभी पक्का नहीं है", "shayad 20 March", "ho sakta hai 5 pages", "अगर बजट बचा तो ऐप भी", "क्या यह ज़रूरी है?"])("are doubtful: %s", (s) => expect(hedge(s)).toBeTruthy());
  it.each(["20 मार्च तक", "प्रिया सब मंज़ूर करेगी", "सिर्फ़ UPI", "Priya sab dekhegi"])("are firm: %s", (s) => expect(hedge(s)).toBeNull());
  it.each(["पता नहीं", "बाद में बताऊँगी", "पूछकर बताता हूँ", "सोचकर बताएँगे", "देखते हैं।"])("put it off: %s", (s) => expect(putOff(s)).toContain("puts this off"));
  it.each(["आप तय कर लें", "जो आपको ठीक लगे"])("leave it to the user: %s", (s) => expect(putOff(s)).toContain("leaves this to you"));
  it.each(["डिलीवरी के बाद में पैसे", "मैं खुद"])("answer it: %s", (s) => expect(putOff(s)).toBe(""));
  it("name money, dates and payment", () => {
    expect(offTopic("budget", "पचास हज़ार रुपये")).toBe("");
    expect(offTopic("deadline", "दिवाली से पहले")).toBe("");
    expect(offTopic("payment", "ऑर्डर मिलने पर नकद")).toBe("");
    expect(offTopic("budget", "नीला रंग")).not.toBe("");
  });
  it("say no, and a yes alone is not a choice", () => {
    expect([isNegative("ऐप नहीं चाहिए"), isNegative("app nahi chahiye"), isNegative("ऐप चाहिए"), isNegative("पता नहीं")]).toEqual([true, true, false, false]);
    expect(bareYes("हाँ", "Online, or in person?")).not.toBe("");
  });
  it("are split and quoted at the right places", () => {
    const s = "हमें केक बेचने हैं। फ़ोटो हम देंगे।";
    expect(sentences(s).map((x) => slice(s, x))).toEqual(["हमें केक बेचने हैं।", "फ़ोटो हम देंगे।"]);
    expect(locate("हमें केक चाहिए", "हम"), "half a word is not a quote").toBeNull();
    expect(stems("केक बेचने हैं")).toEqual(["केक", "बेचने", "हैं"]);
  });
});

describe("dates and money in Hindi", () => {
  it("are the same facts as in English", () => {
    expect([...facts("दुकान 20 मार्च को खुलेगी")]).toEqual([...facts("It opens on 20 March")]);
    expect([...facts("२० मार्च")]).toEqual(["20 mar"]);
    expect([...facts("बजट 50 हज़ार रुपये है")]).toEqual(["amount 50000"]);
    expect([...facts("2 लाख रुपए")]).toEqual(["amount 200000"]);
    expect([...facts("20 मार्चिंग बैंड")]).toEqual([]);
  });
  const first = "We need it definitely before our opening on 14 March.\n";
  it.each(["दुकान अब 20 मार्च को खुलेगी।", "The opening has moved to 20 March."])("a moved date in a reply is found by code: %s", (reply) => {
    const c = findConflicts(first + reply, first.length);
    expect(c).toHaveLength(1);
    expect((first + reply).slice(c[0].b.start, c[0].b.end)).toMatch(/^20 (?:मार्च|March)$/);
  });
  it("two milestones in one first message are not a contradiction", () => {
    expect(findConflicts("The site must be ready by 1 March. Our shop opens on 14 March.")).toEqual([]);
  });
  it("a translated month is not an added one, and an unproved wording gives way to the client’s words", () => {
    expect(runGate({ text: "Opening 20 March", quote: "20 मार्च को खुलेगी" }, "दुकान 20 मार्च को खुलेगी").note).not.toContain("added");
    const g = runGate({ text: "They want a separate page for baking classes", quote: "क्लास के लिए एक पेज चाहिए" }, "क्लास के लिए एक पेज चाहिए");
    expect(g.text).toBe("क्लास के लिए एक पेज चाहिए");
    expect(g.note).toContain("cannot compare");
  });
});

describe("the link", () => {
  const page = { title: "Bakery", from: "", questions: [{ id: "q", text: "Who?", context: "", options: [] }], assumptions: [] };
  it("carries Hindi only when there is some, and only so much", () => {
    expect(PageSchema.safeParse(page).success).toBe(true);
    expect(PageSchema.safeParse({ ...page, hi: { "Who?": "कौन?" } }).success).toBe(true);
    expect(PageSchema.safeParse({ ...page, hi: Object.fromEntries(Array.from({ length: 81 }, (_, i) => [`${i}`, "क"])) }).success).toBe(false);
    expect(AnswersSchema.safeParse({ answers: [], extra: "ठीक", lang: "fr" }).success).toBe(false);
  });
});

describe("a reminder", () => {
  const base = { kind: "questions" as const, client: "Meera", from: "Gaurav", title: "Bakery", url: "https://example.com/c/abc" };
  it("is offered after a full day", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    expect([daysSince("2026-12-30T01:00:00Z", now), daysSince("2026-12-29T11:59:00Z", now), daysSince("2026-12-26T12:00:00Z", now), daysSince("2027-01-01T00:00:00Z", now), daysSince("", now)]).toEqual([0, 1, 4, 0, 0]);
  });
  it("holds the same link, and no price or pressure", () => {
    for (const kind of ["questions", "agree"] as const) {
      const t = inviteText({ ...base, kind, again: true });
      expect(t.split("\n")).toContain(base.url);
      expect(t).toMatch(/reminder/);
      expect(t).not.toMatch(/₹|\d|urgent|must/i);
    }
  });
  it("mentions Hindi only when the page has it", () => {
    expect(inviteText({ ...base, hindi: true })).toContain("हिन्दी");
    expect(inviteText(base)).not.toContain("हिन्दी");
  });
});
