import { Logo } from "@games/react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { homeScreen } from "../src/home-screen";
import { SiteUpdater } from "../src/SiteUpdater";
import { siteVersion } from "../src/version";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Games", template: "%s | Games" },
  description: "Small multiplayer games you can play with friends. No account needed.",
  ...homeScreen(null),
  // Every page says which site version it is; the service worker checks it on install.
  other: { "site-version": siteVersion },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  // The room colour (--room in table.css); the viewport API takes a literal value.
  themeColor: "#1a1411",
};

// A release is a bare number ("0.3.0"); other builds are "dev", "sha-…" or "pr-…" and stay as is.
const versionLabel = /^\d/.test(siteVersion) ? `v${siteVersion}` : siteVersion;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SiteUpdater />
        <header className="bar">
          <Link href="/" className="brand flex items-center gap-2">
            <Logo width={32} height={32} aria-hidden="true" />
            Games
          </Link>
          <span className="spacer" />
          <span className="version">{versionLabel}</span>
        </header>
        <main className="table">
          <div className="felt">{children}</div>
        </main>
      </body>
    </html>
  );
}
