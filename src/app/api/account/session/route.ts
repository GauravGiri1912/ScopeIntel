import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, mayTry, receive, signIn, signOut, TOO_MANY, withDb } from "@/lib/api";
import { login, LoginSchema } from "@/lib/server/accounts";

export async function POST(req: Request) {
  const { data, error } = await receive(req, "login", 40, LoginSchema, 5000);
  if (error) return error;
  return withDb(async (db) => {
    if (!(await mayTry(db, data.email))) return TOO_MANY();
    const account = await login(db, data);
    // The same answer for a wrong password and an unknown address.
    return account ? NextResponse.json(await signIn(db, account)) : fail("wrong", "The email or the password is not right.", 401);
  });
}
export async function DELETE(req: Request) {
  const { error } = await receive(req, "logout", 100, z.object({}), 500);
  if (error) return error;
  return withDb(async (db) => { await signOut(db); return NextResponse.json({ signedOut: true }); });
}
