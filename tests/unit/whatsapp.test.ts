import { describe, expect, it } from "vitest";
import { PageSchema } from "@/lib/server/projects";
import { askText, chatUrl, checkNumber, inviteText, onlyHere } from "@/lib/whatsapp";

describe("phone numbers", () => {
  it.each([["+91 98765 43210", "919876543210"], ["+91-98765-43210", "919876543210"], ["+1 (555) 123-4567", "15551234567"], ["+44 (0)20 7946 0958", "442079460958"], ["\u202a+91\u00a098765\u201143210\u202c", "919876543210"], ["+65 8123 4567", "6581234567"]])("takes %s", (raw, digits) => {
    expect(checkNumber(raw)).toEqual({ ok: true, digits });
  });
  it.each([["9876543210", "country code"], ["09876543210", "country code"], ["+0091 98765 43210", "never starts with 0"], ["+91 98765 4321", "10 digits"], ["+91 12345 67890", "10 digits"], ["+1 555", "too short"], ["+1234567890123456", "too long"], ["+91 98765 43210 ext 2", "digits only"], ["", "digits only"], ["+91 98765 43210&text=x", "digits only"]])("refuses %j and says why", (raw, why) => {
    const r = checkNumber(raw);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.why).toContain(why);
  });
});

describe("click to chat links", () => {
  const url = "https://example.com/c/Ab_-9xyz";
  it("follow the official form, with and without a number", () => {
    expect(chatUrl("Hi there", "919876543210")).toBe("https://wa.me/919876543210?text=Hi%20there");
    expect(chatUrl("Hi there")).toBe("https://wa.me/?text=Hi%20there");
  });
  it("carry any text unchanged", () => {
    for (const t of ["₹60,000 & more? 100% #1 +2 = \"ok\"", "नमस्ते मीरा\nline two", "cake 🎂👩🏽‍🍳", inviteText({ kind: "questions", client: "Meera", from: "Gaurav", title: "A & B?", url })]) {
      const u = new URL(chatUrl(t, "15551234567"));
      expect([u.origin, u.pathname, [...u.searchParams.keys()], u.searchParams.get("text")]).toEqual(["https://wa.me", "/15551234567", ["text"], t]);
    }
  });
  it("never break on half an emoji, and never take an unchecked number", () => {
    expect(() => chatUrl("cake 🎂".slice(0, 6))).not.toThrow();
    for (const bad of ["+919876543210", "0987654321", "123", "919876543210?x=1"]) expect(() => chatUrl("Hi", bad)).toThrow();
  });
});

describe("the message", () => {
  const url = "https://example.com/c/abc";
  it("names both people and holds the real link", () => {
    const t = inviteText({ kind: "questions", client: " Meera ", from: "Gaurav", title: "Bakery\nwebsite", url });
    expect(t).toMatch(/^Hi Meera, this is Gaurav\./);
    expect(t).toContain("“Bakery website”");
    expect(t.split("\n")).toContain(url);
  });
  it("reads well without names, and says what an agreement is for", () => {
    expect(inviteText({ kind: "agree", client: "", from: "", title: "", url })).toMatch(/^Hi\.\n\nI wrote down what we agreed\. Please read it/);
    expect(askText("", "Bakery")).toBe("Hi, I have a question about “Bakery”.");
  });
});

it("knows when a client elsewhere cannot open the link", () => {
  for (const h of ["localhost:3000", "127.0.0.1:3000", "192.168.1.4:3000", "10.0.0.2", "172.20.1.1", "my-pc.local"]) expect(onlyHere(h), h).toBe(true);
  for (const h of ["scopeintel.app", "10things.com", "172.40.1.1", "localhosting.com"]) expect(onlyHere(h), h).toBe(false);
});

it("a client's page takes only a checked number, and none unless it was chosen", () => {
  const page = { title: "T", from: "", questions: [{ id: "q", text: "Why?", context: "", options: [] }], assumptions: [] };
  expect(PageSchema.parse(page).contact).toBeUndefined();
  expect(PageSchema.parse({ ...page, contact: "919876543210" }).contact).toBe("919876543210");
  for (const contact of ["+919876543210", "javascript:1", "12", ""]) expect(PageSchema.safeParse({ ...page, contact }).success, contact).toBe(false);
});
