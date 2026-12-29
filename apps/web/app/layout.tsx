import { Logo } from "@games/react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteUpdater } from "../src/SiteUpdater";
import { siteVersion } from "../src/version";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Games", template: "%s | Games" },
  description: "Small multiplayer games you can play with friends. No account needed.",
  // For the browser tab, and for the Home Screen of an iPhone. Named one, Next no longer finds the other by itself.
  icons: {
    icon: { url: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    apple: { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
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
