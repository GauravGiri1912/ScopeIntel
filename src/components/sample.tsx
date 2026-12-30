"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sampleProject } from "@/lib/sample";
import { addProject, useProjects } from "@/lib/store";

/** Opens the recorded sample, or the copy that is already here. */
export function useSample() {
  const router = useRouter(), projects = useProjects();
  const [state, setState] = useState<"idle" | "opening" | "failed">("idle");
  const open = async () => {
    const mine = projects?.find((b) => b.sample);
    if (mine) return router.push(`/p/${mine.id}`);
    setState("opening");
    try { const b = await sampleProject(); addProject(b); router.push(`/p/${b.id}`); } catch { setState("failed"); }
  };
  return { ready: projects !== null && state !== "opening", opening: state === "opening", failed: state === "failed", open: () => void open() };
}
