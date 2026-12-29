import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const head = localFont({ variable: "--font-head", src: "./fonts/bricolage.woff2", weight: "200 800" });
const body = localFont({ variable: "--font-body", src: "./fonts/instrument.woff2", weight: "400 700" });
/** Only for the rupee sign and Hindi text, which the other two fonts do not have. */
const hind = localFont({ variable: "--font-hind", src: [{ path: "./fonts/Hind-Regular.ttf", weight: "400" }, { path: "./fonts/Hind-Bold.ttf", weight: "700" }], preload: false });

export const metadata: Metadata = {
  title: { default: "ScopeIntel: try the project before you build it", template: "%s | ScopeIntel" },
  description: "Paste a client's message. ScopeIntel walks through everyday moments of the finished project, finds what nobody has decided, and gets the answers from your client.",
};
export const viewport: Viewport = { themeColor: "#2b1436" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${head.variable} ${body.variable} ${hind.variable} antialiased`}>
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
