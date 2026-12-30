import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, mayTry, receive, signIn, signOut, TOO_MANY, whoIs, withDb } from "@/lib/api";
import { changePassword, ChangeSchema, deleteAccount, register, RegisterSchema } from "@/lib/server/accounts";

const signedOut = () => fail("signed_out", "Please sign in again.", 401);
const wrong = () => fail("wrong_password", "That is not your current password.", 403);

export const GET = () => withDb(async (db) => NextResponse.json({ account: await whoIs(db) }));

export async function POST(req: Request) {
  const { data, error } = await receive(req, "register", 20, RegisterSchema, 5000);
  if (error) return error;
  return withDb(async (db) => {
    const made = await register(db, data);
    return made ? NextResponse.json({ ...(await signIn(db, made.account)), recovery: made.recovery }) : fail("taken", "There is already an account with this email. Sign in instead.", 409);
  });
}
export async function PATCH(req: Request) {
  const { data, error } = await receive(req, "password", 20, ChangeSchema, 5000);
  if (error) return error;
  return withDb(async (db) => {
    const me = await whoIs(db);
    if (!me) return signedOut();
    if (!(await mayTry(db, me.email))) return TOO_MANY();
    return (await changePassword(db, me.id, data)) ? NextResponse.json(await signIn(db, me)) : wrong();
  });
}
export async function DELETE(req: Request) {
  const { data, error } = await receive(req, "password", 20, z.object({ password: z.string().min(1, "Write your password.").max(200) }), 5000);
  if (error) return error;
  return withDb(async (db) => {
    const me = await whoIs(db);
    if (!me) return signedOut();
    if (!(await mayTry(db, me.email))) return TOO_MANY();
    if (!(await deleteAccount(db, me.id, data.password))) return me.hasPassword ? wrong() : fail("wrong_password", "That is not the email of this account.", 403);
    await signOut(db);
    return NextResponse.json({ deleted: true });
  });
}
