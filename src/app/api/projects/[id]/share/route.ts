import { NextResponse } from "next/server";
import { fail, ownerOf, receive, withDb } from "@/lib/api";
import { closeShare, createShare, PageSchema, shareStatus } from "@/lib/server/projects";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };
const missing = () => fail("not_found", "This project is not saved online yet. Wait a moment and try again.", 404);

/** Makes the client's link. The person copies and sends it themselves. */
export async function POST(req: Request, { params }: Context) {
  const { id } = await params;
  const { data, error } = await receive(req, "share", 40, PageSchema);
  if (error) return error;
  return withDb(async (db) => {
    const owner = await ownerOf(db, false);
    const share = owner && (await createShare(db, owner, id, data));
    return share ? NextResponse.json(share) : missing();
  });
}
export async function GET(req: Request, { params }: Context) {
  const { id } = await params;
  const share = new URL(req.url).searchParams.get("share") ?? "";
  return withDb(async (db) => {
    const owner = await ownerOf(db, false);
    const status = owner && (await shareStatus(db, owner, id, share));
    return status ? NextResponse.json(status) : missing();
  });
}
export async function DELETE(req: Request, { params }: Context) {
  const { id } = await params;
  const { data, error } = await receive(req, "share", 40, z.object({ share: z.string().max(80) }));
  if (error) return error;
  return withDb(async (db) => {
    const owner = await ownerOf(db, false);
    if (owner) await closeShare(db, owner, id, data.share);
    return NextResponse.json({ closed: true });
  });
}
