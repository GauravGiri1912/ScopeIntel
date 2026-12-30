/** The landing page may only show refusals that the real gate makes. */
import { expect, it } from "vitest";
import { runGate } from "@/lib/gate";
import { safeNext } from "@/lib/next-path";

const source = "Hi! We need a website for our bakery. Budget is around ₹60,000. We don’t need payments on the site. Opening on 14 March.";
it("treats the three examples the way the landing page says", () => {
  expect(runGate({ text: "The budget is ₹60,000", quote: "around ₹60,000" }, source).status).toBe("unclear");
  const pay = runGate({ text: "Customers pay on the site", quote: "need payments on the site" }, source);
  expect(pay).toMatchObject({ status: "confirmed", reworded: true });
  expect(pay.text).toContain("don’t need payments");
  expect(runGate({ text: "Ready by the end of March", quote: "ready by the end of March" }, source).status).toBe("rejected");
});
it("only goes on to a path on this website after signing in", () => {
  expect(safeNext("/p/abc?x=1#brief")).toBe("/p/abc?x=1#brief");
  for (const x of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", undefined, ["/a"]]) expect(safeNext(x)).toBe("/projects");
});
