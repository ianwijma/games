// Proves what a build holds of the test tools (cheats), see docs/mine-or-die/specs/1c-cheats.md.
//
//   node scripts/check-test-tools.mjs <dir> [--absent|--present|--auto]
//
// Scans every .js, .css and .html file under <dir> for one marker per lazy chunk:
//   --absent   fails when any marker is found (a release build must hold none)
//   --present  fails when any marker is missing (a preview build must hold all)
//   --auto     --present when NEXT_PUBLIC_SITE_VERSION starts with "pr-", else --absent (default)
import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";

/** One text per lazy chunk; each shows up only in test builds. Add a row when a game adds a chunk. */
export const MARKERS = [
  { text: "tt-panel", what: "the panel (packages/react/src/tools: CSS and markup)" },
  { text: "mod-perf-1", what: "the performance recorder (packages/react/src/tools/perf.ts)" },
  { text: "Walk through walls", what: "Mine or Die's page tools" },
  { text: "gave themselves", what: "Mine or Die's host tools (the worker chunk)" },
  {
    // The map maker itself is also in a release: it opens from the lobby.
    text: "Crime or Die map generator",
    what: "the page of the Crime or Die map maker (apps/web/app/crime-or-die/map)",
  },
  {
    text: "Cheats are only in test versions",
    what: "Crime or Die's cheat app (designer/cheats.tsx)",
  },
  { text: "out of thin air", what: "Crime or Die's host tools (the worker chunk)" },
  {
    text: "Test land, 302 km away",
    what: "Crime or Die's land to try things on (tools/testland.ts)",
  },
  {
    // No lazy chunk: `landsOf` has it behind the literal check, and the bundler leaves all of it out of a release.
    text: "jungle-of-crime-or-die",
    what: "Crime or Die's jungle, that is not ready yet (map/jungle/jungle.ts)",
  },
  {
    text: "A jackpot at the next pull",
    what: "the slot machine's test buttons (games/slot-machine/src/Menu.tsx)",
  },
  {
    text: "Another kind of slot machine",
    what: "the page of the second machine (apps/web/app/slot-machine/street)",
  },
];

const EXTENSIONS = new Set([".js", ".css", ".html"]);

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (EXTENSIONS.has(extname(entry.name))) yield path;
  }
}

/** Where each marker was found under `dir`: `Map<text, path[]>`. */
export function scan(dir, markers = MARKERS) {
  const found = new Map(markers.map((m) => [m.text, []]));
  for (const path of files(dir)) {
    const content = readFileSync(path, "utf8");
    for (const m of markers) if (content.includes(m.text)) found.get(m.text).push(path);
  }
  return found;
}

/** The problems of a scan for a mode ("absent" or "present"); empty when it passes. */
export function problems(found, mode, markers = MARKERS) {
  if (mode === "absent") {
    return markers
      .filter((m) => found.get(m.text).length > 0)
      .map((m) => `"${m.text}" (${m.what}) found in ${found.get(m.text).join(", ")}`);
  }
  return markers
    .filter((m) => found.get(m.text).length === 0)
    .map((m) => `"${m.text}" (${m.what}) not found`);
}

export function resolveMode(flag, siteVersion) {
  if (flag === "--absent") return "absent";
  if (flag === "--present") return "present";
  if (flag === "--auto" || flag === undefined) {
    return (siteVersion ?? "").startsWith("pr-") ? "present" : "absent";
  }
  return null;
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("check-test-tools.mjs")
) {
  const [dir, flag] = process.argv.slice(2);
  const mode = resolveMode(flag, process.env.NEXT_PUBLIC_SITE_VERSION);
  if (!dir || !mode) {
    console.error("Usage: node scripts/check-test-tools.mjs <dir> [--absent|--present|--auto]");
    process.exit(2);
  }
  let found;
  try {
    found = scan(dir);
  } catch (error) {
    console.error(`Cannot scan ${dir}: ${error.message}`);
    process.exit(2);
  }
  const bad = problems(found, mode);
  if (bad.length > 0) {
    console.error(`Test tools check failed (--${mode}):\n  ${bad.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`Test tools check passed (--${mode}).`);
}
