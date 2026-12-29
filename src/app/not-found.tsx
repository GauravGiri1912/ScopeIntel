import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/landing";

export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <><Header /><main id="main" className="mx-auto max-w-lg px-4 py-20 text-center sm:py-28"><h1 className="text-4xl font-extrabold sm:text-5xl">This page does not exist</h1>
      <p className="mt-4 text-lg text-soft">The address may have a typing mistake, or the page has moved.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2"><Link href="/" className="btn-main">Go to the start page</Link><Link href="/projects" className="btn-line">See your projects</Link></div></main></>
  );
}
