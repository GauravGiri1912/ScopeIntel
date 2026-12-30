import { NextResponse } from "next/server";
import { ownerOf, whoIs, withDb } from "@/lib/api";
import { listProjects } from "@/lib/server/projects";

export const GET = () =>
  withDb(async (db) => {
    const owner = await ownerOf(db, false);
    return NextResponse.json({ account: await whoIs(db), projects: owner ? await listProjects(db, owner) : [] });
  });
