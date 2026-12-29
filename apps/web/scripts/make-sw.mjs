// Post-build step, run after `next build`: writes out/version.json and out/sw.js.
//
// sw.js is sw.template.js with the site version and the precache list (every file of the export)
// filled in. See the comments in the template for what the worker does.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pageVersion } from "../sw/route.js";

/** Not precached: the worker itself, the version file the page polls, and source maps. */
const EXCLUDED = new Set(["sw.js", "version.json"]);
/** Nor what a phone asks for once, when somebody puts a game on their Home Screen. It comes from the network then. */
const FOR_HOME_SCREEN = /(^|\/)(apple-touch-icon\.png|icon-512\.png|manifest\.json)$/;

/** The site version of this build. Same fallback as src/version.ts. */
export function siteVersion(env = process.env) {
  return env.NEXT_PUBLIC_SITE_VERSION || "dev";
}

/**
 * The URL nginx serves a file of the export under (next.config.ts has trailingSlash: true, so
 * `try_files $uri $uri/` serves a directory's index.html at the directory URL).
 * @param {string} file path relative to out/, with "/" separators
 */
export function toUrl(file) {
  const isDirectory = file === "index.html" || file.endsWith("/index.html");
  const path = isDirectory ? file.slice(0, -"index.html".length) : file;
  // The URL parser decides how a browser writes the request (`$` and `[` stay, a space becomes
  // %20, non-ASCII becomes UTF-8 %XX), and Cache Storage matches exact strings. Only characters
  // that would end the path early are encoded by hand.
  const safe = path.replace(/[#?\\]/g, (char) => encodeURIComponent(char));
  return new URL(`/${safe}`, "http://x").pathname;
}

/** Every precache URL must come back unchanged from the URL parser, or it never matches. */
export function assertRoundTrip(urls, origin = "http://x") {
  for (const url of urls) {
    if (new URL(url, origin).pathname !== url) {
      throw new Error(`precache URL ${url} does not survive the URL parser`);
    }
  }
}

/**
 * The precache list: one URL per file, minus the exclusions, sorted and without duplicates.
 * @param {string[]} files paths relative to out/, with "/" separators
 */
export function buildPrecacheList(files) {
  const urls = files
    .filter((f) => !EXCLUDED.has(f) && !FOR_HOME_SCREEN.test(f) && !f.endsWith(".map"))
    .map(toUrl);
  return [...new Set(urls)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * What is wrong with the icons of a page: one for the browser tab, one for the Home Screen of an iPhone, which takes nothing
 * else than a PNG, and the manifest that opens it full screen. Nobody sees it in a build when one is gone.
 * @param {string} html
 * @param {string[]} urls every file of the export
 */
export function iconProblems(html, urls) {
  return ["icon", "apple-touch-icon", "manifest"].flatMap((rel) => {
    const link = html.match(new RegExp(`<link rel="${rel}"[^>]*>`))?.[0];
    const href = link?.match(/href="([^"?]+)/)?.[1];
    if (!href) return [`no <link rel="${rel}">`];
    if (!urls.includes(href)) return [`${href} is not in the export`];
    if (rel === "apple-touch-icon" && !href.endsWith(".png")) return [`${href} is not a PNG`];
    return [];
  });
}

/** Every file below `dir`, as paths relative to it with "/" separators. */
export function listFiles(dir) {
  const found = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() || statSync(full).isFile()) {
        found.push(relative(dir, full).split(sep).join("/"));
      }
    }
  };
  walk(dir);
  return found;
}

/** Replace `token` with `value`, which must occur in `text` exactly once. */
function fill(text, token, value) {
  const parts = text.split(token);
  if (parts.length !== 2) throw new Error(`sw.template.js must contain ${token} exactly once`);
  return parts.join(value);
}

/**
 * @param {string} template sw.template.js
 * @param {string} routeSource sw/route.js
 */
export function renderWorker(template, routeSource, version, urls) {
  let out = fill(template, '"__SITE_VERSION__"', JSON.stringify(version));
  out = fill(out, '"__PRECACHE__"', JSON.stringify(urls, null, 2));
  return fill(out, "/*__ROUTE__*/", routeSource.replace(/^export /gm, "").trim());
}

export function main() {
  const root = new URL("../", import.meta.url);
  const outDir = fileURLToPath(new URL("out/", root));
  if (!existsSync(outDir)) {
    throw new Error(`${outDir} does not exist: run \`next build\` first (output: "export")`);
  }
  const version = siteVersion();
  const files = listFiles(outDir);
  const urls = buildPrecacheList(files);
  if (!urls.includes("/")) throw new Error("out/ has no index.html: the build looks incomplete");
  assertRoundTrip(urls);
  const all = files.map(toUrl);
  for (const page of files.filter((file) => /(^|\/)index\.html$/.test(file))) {
    const problems = iconProblems(readFileSync(join(outDir, page), "utf8"), all);
    if (problems.length > 0) throw new Error(`out/${page}: ${problems.join(", ")}`);
  }
  // The worker refuses to install unless `/` declares its version, so check that at build time.
  const declared = pageVersion(readFileSync(join(outDir, "index.html"), "utf8"));
  if (declared !== version) {
    throw new Error(
      `out/index.html declares site version ${JSON.stringify(declared)}, the worker is ${JSON.stringify(version)}: check the site-version meta in app/layout.tsx`,
    );
  }

  const template = readFileSync(new URL("sw.template.js", root), "utf8");
  const routeSource = readFileSync(new URL("sw/route.js", root), "utf8");
  writeFileSync(join(outDir, "sw.js"), renderWorker(template, routeSource, version, urls));
  writeFileSync(
    join(outDir, "version.json"),
    `${JSON.stringify({ version, builtAt: new Date().toISOString() })}\n`,
  );
  console.log(`sw.js: site version "${version}", ${urls.length} files precached`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
