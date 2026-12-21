// How the service worker treats a same-origin GET request. Plain JS with no imports: scripts/make-sw.mjs
// pastes this function (minus `export`) into sw.js, and route.test.mjs imports it, so the tested
// text is the shipped text.
//
//   "ignore"  never intercepted: the worker script itself and the version file are always fresh
//   "static"  content-hashed /_next/static/* file: immutable, so any cached version of it will do
//   "page"    everything else (HTML, RSC payloads, unhashed files): this site version's cache only
//
// `_mode` is the request mode ("navigate" for page loads). It does not change the routing today,
// the worker uses it separately to decide on the offline fallback.
/**
 * @param {URL} url
 * @param {string} _mode
 * @returns {"ignore" | "page" | "static"}
 */
export function route(url, _mode) {
  const path = url.pathname;
  if (path === "/sw.js" || path === "/version.json") return "ignore";
  if (path.startsWith("/_next/static/")) return "static";
  return "page";
}

/**
 * The site version a page's HTML declares (`<meta name="site-version" content="…">`, written by
 * the root layout), or null. The worker checks it on `/` during install; make-sw.mjs checks it on
 * out/index.html, so the same function judges both.
 * @param {string} html
 * @returns {string | null}
 */
export function pageVersion(html) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/\bname=["']site-version["']/i.test(tag)) continue;
    const content = tag.match(/\bcontent=(?:"([^"]*)"|'([^']*)')/i);
    if (content) return content[1] ?? content[2] ?? null;
  }
  return null;
}

/** Prefix of the per-version caches (`site-<version>`). */
export const PREFIX = "site-";
/** Matches the page side: the old relay has closed every room 75 minutes after a release. */
export const SUPERSEDED_TTL_MS = 75 * 60 * 1000;

// Which cache serves a "page" request. A page that has a room writes a pin (the version it runs)
// and this worker then serves pages from that version's cache, also when it is a newer worker.
// The pin never holds longer than 75 minutes after its cache was superseded, and a pin whose
// cache is gone is ignored.
/**
 * @param {{
 *   mine: string,
 *   pin: string | null | undefined,
 *   caches: string[],
 *   supersededAt: Record<string, number>,
 *   now: number,
 * }} input `mine` and `pin` are site versions; `caches` and `supersededAt` use cache names
 * @returns {string} a cache name
 */
export function pickPageCache({ mine, pin, caches, supersededAt, now }) {
  const own = PREFIX + mine;
  // A PR preview (`pr-<n>-<sha>`) never serves a pinned old version: its relay is restarted on
  // every deploy, so nothing keeps the old rooms alive. A pin left by an older build is ignored.
  if (mine.startsWith("pr-")) return own;
  if (!pin || pin === mine) return own;
  const name = PREFIX + pin;
  if (!caches.includes(name)) return own;
  const since = supersededAt[name];
  if (typeof since === "number" && now - since > SUPERSEDED_TTL_MS) return own;
  return name;
}
