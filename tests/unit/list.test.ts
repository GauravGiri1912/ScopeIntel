import { expect, it } from "vitest";
import { BriefSchema } from "@/lib/schema";
import { sampleProject } from "@/lib/sample";
import { copyOf, findProjects } from "@/lib/store";

it("a copy is a new valid project without the client's link, and shares nothing with the original", async () => {
  const b = await sampleProject(true);
  b.share = { id: "s", token: "secret", at: "", expires: "", sent: "", items: [] };
  const c = copyOf(b);
  expect(BriefSchema.safeParse(c).success).toBe(true);
  expect(c.id).not.toBe(b.id);
  expect(c.share).toBeNull();
  expect(b.share).not.toBeNull();
  c.requirements[0].text = "changed";
  expect(b.requirements[0].text).not.toBe("changed");
});
it("search needs every word, in the title, the message or a reply, in any case", async () => {
  const a = await sampleProject(true), b = { ...(await sampleProject()), title: "Physio app", source: "Patients book a visit" };
  expect(findProjects([a, b], "PHYSIO visit")).toEqual([b]);
  expect(findProjects([a, b], "baking classes")).toEqual([a]);
  expect(findProjects([a, b], "physio bakery")).toEqual([]);
  expect(findProjects([a, b], "  ")).toEqual([a, b]);
});
