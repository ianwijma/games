import type { NextConfig } from "next";
import { version } from "../../package.json";
import { releaseName } from "./src/release";

// Cheat and debug tools (`@games/react` test tools) are built under `next dev` and in PR previews,
// never in a release. Baked in as a constant so a release build drops their code;
// `scripts/check-test-tools.mjs` proves it after every build.
const testTools =
  process.env.NODE_ENV !== "production" ||
  (process.env.NEXT_PUBLIC_SITE_VERSION ?? "").startsWith("pr-");

// The names that Crime or Die reads in `src/map/release.ts`.
const { release, build } = releaseName(process.env.NEXT_PUBLIC_SITE_VERSION, version);

const config: NextConfig = {
  output: "export",
  env: {
    NEXT_PUBLIC_TEST_TOOLS: testTools ? "1" : "",
    NEXT_PUBLIC_RELEASE: release,
    NEXT_PUBLIC_BUILD: build,
  },
  // Files named `page.dev.tsx` are routes only in `next dev` (the Boxed In renderer demo at
  // /dev/boxed-in); a production build does not see them, so the static export has no /dev.
  // `page.preview.tsx` (the Crime or Die map generator) is also a route in PR previews, never in a
  // release.
  pageExtensions: [
    ...(process.env.NODE_ENV === "production" ? [] : ["dev.tsx"]),
    ...(testTools ? ["preview.tsx"] : []),
    ...["tsx", "ts", "jsx", "js"],
  ],
  // Directory-style output (/tic-tac-toe/index.html) works on any plain static file server.
  trailingSlash: true,
  // The dev-mode "N" badge is not ours and covers the board in screenshots.
  devIndicators: false,
  // Workspace packages are TypeScript source, so Next has to compile all of them (also the
  // transitive ones).
  transpilePackages: [
    "@games/react",
    "@games/baccarat",
    "@games/blackjack",
    "@games/bonk",
    "@games/bonk-a-cop",
    "@games/boxed-in",
    "@games/cards",
    "@games/chip-pusher",
    "@games/claw",
    "@games/claw-machine",
    "@games/coin-pusher",
    "@games/crime-or-die",
    "@games/fast-poker",
    "@games/mine-or-die",
    "@games/money-wheel",
    "@games/no-brakes",
    "@games/race",
    "@games/realtime",
    "@games/road",
    "@games/roulette",
    "@games/three-dice",
    "@games/tic-tac-toe",
    "@games/tin-crooks",
    "@games/tumble",
    "@games/two-dice",
    "@games/ohno",
    "@games/feedback",
    "@games/game",
    "@games/net",
    "@games/protocol",
    "@games/relay-core",
    "@games/slot-machine",
    "@games/stage",
    "@games/tumble",
    "@games/uncanny",
    "@games/wheels",
  ],
};

export default config;
