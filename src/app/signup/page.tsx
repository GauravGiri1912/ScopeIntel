import type { Metadata } from "next";
import { Entry } from "@/components/account";
import { safeNext } from "@/lib/next-path";
import { googleReady } from "@/lib/server/google";
export const metadata: Metadata = { title: "Create an account" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  return <Entry mode="signup" next={safeNext(q.next)} google={googleReady()} problem={String(q.problem ?? "")} />;
}
