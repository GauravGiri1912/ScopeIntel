import type { Metadata } from "next";
import { Workspace } from "@/components/workspace";
export const metadata: Metadata = { title: "Project" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <Workspace id={(await params).id} />; }
