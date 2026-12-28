import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";

const hind = localFont({
  variable: "--font-hind",
  src: [
    { path: "./fonts/Hind-Regular.ttf", weight: "400" },
    { path: "./fonts/Hind-SemiBold.ttf", weight: "600" },
    { path: "./fonts/Hind-Bold.ttf", weight: "700" },
  ],
});
const shrikhand = localFont({ variable: "--font-shrikhand", src: "./fonts/Shrikhand-Regular.ttf" });

export const metadata: Metadata = {
  title: { default: "ScopeIntel: find what the client forgot to say", template: "%s | ScopeIntel" },
  description: "Turn a client's message into a project brief that confirms only what they really said, shows the guesses you are about to make, and tracks what each reply changes.",
};
export const viewport: Viewport = { themeColor: "#2b1436" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hind.variable} ${shrikhand.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
        <header className="no-print bg-ink text-white">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="font-display text-[1.6rem] leading-none text-mari">ScopeIntel</Link>
            <nav aria-label="Main" className="flex gap-1 text-[0.9375rem] font-semibold">
              <Link href="/" className="rounded-md px-3 py-2 hover:bg-white/10">New brief</Link>
              <Link href="/#drafts" className="hidden rounded-md px-3 py-2 hover:bg-white/10 sm:block">Drafts</Link>
              <Link href="/about" className="rounded-md px-3 py-2 hover:bg-white/10">How it works</Link>
            </nav>
          </div>
        </header>
        <main id="main" className="flex-1">{children}</main>
      </body>
    </html>
  );
}
