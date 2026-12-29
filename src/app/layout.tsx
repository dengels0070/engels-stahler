import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { build } from "@/page-content/edition";

import "./globals.css";

export const metadata: Metadata = {
  title: "Engels & Stahler · Family Tree",
  description: "Explore the family tree and read Rosalind’s stories alongside the original records.",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
  icons: { icon: "/engels-stahler/fan.svg" },
  other: { "engels-build": build },
};
export const viewport: Viewport = { viewportFit: "cover" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href={`/engels-stahler/style.css?v=${build}`} />
        <script async src={`/engels-stahler/app.js?v=${build}`} />
      </head>
      <body>{children}</body>
    </html>
  );
}
