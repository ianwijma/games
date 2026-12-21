import type { NextConfig } from "next";

// The games in `src/dev-catalog.ts` are built under `next dev` and in PR previews (the image
// workflow sets the site version to `pr-<n>-<sha>`), never in a release. Baked in as a constant so
// a release build drops their code.
const devGames =
  process.env.NODE_ENV !== "production" ||
  (process.env.NEXT_PUBLIC_SITE_VERSION ?? "").startsWith("pr-");

const config: NextConfig = {
  output: "export",
  env: { NEXT_PUBLIC_DEV_GAMES: devGames ? "1" : "" },
  // Files named `page.dev.tsx` are routes only in `next dev` (the Boxed In renderer demo at
  // /dev/boxed-in); a production build does not see them, so the static export has no /dev.
  pageExtensions:
    process.env.NODE_ENV === "production"
      ? ["tsx", "ts", "jsx", "js"]
      : ["dev.tsx", "tsx", "ts", "jsx", "js"],
  // Directory-style output (/tic-tac-toe/index.html) works on any plain static file server.
  trailingSlash: true,
  // The dev-mode "N" badge is not ours and covers the board in screenshots.
  devIndicators: false,
  // Workspace packages are TypeScript source, so Next has to compile all of them (also the
  // transitive ones).
  transpilePackages: [
    "@games/react",
    "@games/boxed-in",
    "@games/mine-or-die",
    "@games/realtime",
    "@games/tic-tac-toe",
    "@games/ohno",
    "@games/game",
    "@games/net",
    "@games/protocol",
    "@games/relay-core",
  ],
};

export default config;
