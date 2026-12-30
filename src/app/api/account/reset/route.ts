import { NextResponse } from "next/server";
import { fail, mayTry, receive, signIn, TOO_MANY, withDb } from "@/lib/api";
import { resetPassword, ResetSchema } from "@/lib/server/accounts";

export async function POST(req: Request) {
  const { data, error } = await receive(req, "reset", 20, ResetSchema, 5000);
  if (error) return error;
  return withDb(async (db) => {
    if (!(await mayTry(db, data.email))) return TOO_MANY();
    const done = await resetPassword(db, data);
    return done ? NextResponse.json({ ...(await signIn(db, done.account)), recovery: done.recovery }) : fail("wrong", "The email or the recovery code is not right.", 401);
  });
}
