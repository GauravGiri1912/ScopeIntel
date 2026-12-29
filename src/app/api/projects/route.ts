import { NextResponse } from "next/server";
import { ownerOf, withDb } from "@/lib/api";
import { listProjects } from "@/lib/server/projects";

export const GET = () =>
  withDb(async (db) => {
    const owner = await ownerOf(false);
    return NextResponse.json({ projects: owner ? await listProjects(db, owner) : [] });
  });
