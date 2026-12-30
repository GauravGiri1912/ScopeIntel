import { NextResponse } from "next/server";
import { fail, ownerOf, receive, withDb } from "@/lib/api";
import { BriefSchema } from "@/lib/schema";
import { deleteProject, saveProject } from "@/lib/server/projects";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };
const REFUSED = {
  stale: [409, "A newer copy of this project is already saved."],
  full: [409, "You have reached 60 projects. Delete one to save more online."],
  forbidden: [404, "This project was not found."],
} as const;

export async function PUT(req: Request, { params }: Context) {
  const { id } = await params;
  const { data, error } = await receive(req, "save", 600, z.object({ brief: BriefSchema }), 1_500_000);
  if (error) return error;
  if (data.brief.id !== id) return fail("bad_request", "The project does not match its address.", 400);
  return withDb(async (db) => {
    const result = await saveProject(db, (await ownerOf(db, true))!, data.brief);
    return result === "saved" ? NextResponse.json({ saved: true }) : fail(result, REFUSED[result][1], REFUSED[result][0]);
  });
}
export async function DELETE(req: Request, { params }: Context) {
  const { id } = await params;
  const { error } = await receive(req, "delete", 100, z.object({}));
  if (error) return error;
  return withDb(async (db) => {
    const owner = await ownerOf(db, false);
    if (owner) await deleteProject(db, owner, id);
    return NextResponse.json({ deleted: true });
  });
}
