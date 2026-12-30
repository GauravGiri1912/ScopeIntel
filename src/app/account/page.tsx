import type { Metadata } from "next";
import { AccountPage } from "@/components/account";
import { googleReady } from "@/lib/server/google";
export const metadata: Metadata = { title: "Account" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <AccountPage google={googleReady()} problem={String((await searchParams).problem ?? "")} />;
}
