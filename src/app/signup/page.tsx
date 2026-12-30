import type { Metadata } from "next";
import { Entry } from "@/components/account";
import { safeNext } from "@/lib/next-path";
export const metadata: Metadata = { title: "Create an account" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Entry mode="signup" next={safeNext((await searchParams).next)} />;
}
