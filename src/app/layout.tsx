import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { build } from "@/page-content/edition";

import "./globals.css";

const site = "https://dengels0070.github.io/engels-stahler/";
const title = "Engels & Stahler · Family Tree";
const description = "Explore the Engels and Stahler family tree through photographs, original records, and Rosalind’s stories.";
const image = {
  url: `${site}family-tree.png?v=${build}`,
  alt: "A pastel fan chart above the words Engels & Stahler Family Tree",
  width: 1200,
  height: 630,
  type: "image/png",
};

// Crawlers receive the same document for every fragment, including person and record links.
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: site },
  openGraph: { type: "website", url: site, title, description, images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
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
