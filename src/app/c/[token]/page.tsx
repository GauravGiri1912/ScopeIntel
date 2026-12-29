import type { Metadata } from "next";
import { connection } from "next/server";
import { ClientForm } from "@/components/client-form";
import { getDb } from "@/lib/server/db";
import { openClientPage, type ClientView } from "@/lib/server/projects";

export const metadata: Metadata = { title: { absolute: "A few questions about your project" }, robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const db = await getDb().catch(() => null);
  const view: ClientView = db ? await openClientPage(db, token).catch(() => ({ state: "gone" as const })) : { state: "gone" };
  return <ClientForm token={token} view={view} />;
}
