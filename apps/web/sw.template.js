// Service worker template. scripts/make-sw.mjs fills in the three placeholders below and writes the
// result to out/sw.js after `next build`. This file is valid JS on its own so it can be linted.
//
// Purpose: a tab that is inside a game keeps running the site version it has, also across
// reloads (the old version's relay keeps that game alive), while a visit outside a game gets the
// newest version. The page side (src/updater.ts) decides when to move to a new version; this
// worker only answers requests from the cache of the version it was built for. It never caches
// anything at runtime: the cache is exactly the precache list, filled during install.
//
// Any error in the fetch handler falls back to a plain network fetch, so a broken worker cannot
// break the site.

const VERSION = "__SITE_VERSION__";
const PRECACHE = "__PRECACHE__";

// PREFIX, SUPERSEDED_TTL_MS and pageVersion come from sw/route.js, pasted below.
const META = "site-meta";
const MATCH = { ignoreSearch: true, ignoreVary: true };

/*__ROUTE__*/

const CACHE = `${PREFIX}${VERSION}`;

// The pin the page writes while it has a room (src/updater.ts): JSON `{ version }` in META.
function pinKey() {
  return new Request(`${self.registration.scope}__site-pin`);
}

// No skipWaiting() here: a new worker waits until a page asks for it (see "message"), so it does
// not take over a tab that is inside a game.
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // `reload` skips the HTTP cache, so the precache is this deploy's files and not older ones.
      // addAll rejects on any failure or non-2xx response, which fails the install; the browser
      // retries later.
      await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })));
      // During a rolling update this worker can come from a new pod while `/` comes from an old
      // one. Never keep one version's pages under another version's cache name.
      const home = await cache.match("/", MATCH);
      const seen = home ? pageVersion(await home.text()) : null;
      if (seen !== VERSION) {
        await caches.delete(CACHE);
        throw new Error(`/ is site version ${seen}, this worker is ${VERSION}`);
      }
      try {
        // Older caches are superseded from now on. Recording it here, not only on activation,
        // bounds a pin to them even when this worker never gets to activate.
        await recordSuperseded();
      } catch {
        // Housekeeping only.
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "activate") {
    self.skipWaiting();
  } else if (data.type === "version" && event.ports[0]) {
    event.ports[0].postMessage(VERSION);
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      try {
        await cleanup();
      } catch {
        // Cleanup is housekeeping: leave the caches for the next activation.
      }
    })(),
  );
});

/** The key under which the time a cache was first seen as superseded is kept. */
function markerKey(name) {
  return new Request(`${self.registration.scope}superseded/${encodeURIComponent(name)}`);
}

const MARKER_DIR = "/superseded/";

async function versionCaches() {
  return (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== META);
}

/** Notes the time of the first sight of every older cache. Never overwrites a note. */
async function recordSuperseded() {
  const now = Date.now();
  const meta = await caches.open(META);
  for (const name of await versionCaches()) {
    if (name === CACHE) continue;
    const key = markerKey(name);
    if (!(await meta.match(key))) await meta.put(key, new Response(String(now)));
  }
}

/** Cache name -> time (epoch ms) it was first seen as superseded. */
async function readSuperseded(meta) {
  const found = {};
  for (const request of await meta.keys()) {
    const path = new URL(request.url).pathname;
    const at = path.indexOf(MARKER_DIR);
    if (at < 0) continue;
    const response = await meta.match(request);
    const since = Number(response ? await response.text() : Number.NaN);
    if (Number.isFinite(since))
      found[decodeURIComponent(path.slice(at + MARKER_DIR.length))] = since;
  }
  return found;
}

async function readPin(meta) {
  try {
    const response = await meta.match(pinKey());
    const body = response ? await response.json() : null;
    return body && typeof body.version === "string" ? body.version : null;
  } catch {
    return null;
  }
}

async function cleanup() {
  const now = Date.now();
  const meta = await caches.open(META);
  const names = await versionCaches();
  const known = new Set(names);

  // This version is current again (a rollback): it is no longer superseded.
  await meta.delete(markerKey(CACHE));
  await recordSuperseded();

  const since = await readSuperseded(meta);
  for (const name of names) {
    if (name === CACHE) continue;
    if (name in since && now - since[name] <= SUPERSEDED_TTL_MS) continue;
    await caches.delete(name);
    await meta.delete(markerKey(name));
  }

  // Markers of caches that no longer exist.
  for (const name of Object.keys(since)) {
    if (!known.has(name) || name === CACHE) await meta.delete(markerKey(name));
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const kind = route(url, request.mode);
  if (kind === "ignore") return;
  event.respondWith(
    respond(request, kind)
      .then((response) => keepAddress(request, response))
      .catch(() => fetch(request)),
  );
});

// A Web Worker takes its own address (`self.location`) from the response it is started with. A
// response from the cache carries the address it was stored under, so the `#…` part of the
// request is lost, and the bundler's worker script reads its start-up data from exactly that
// part (`…/turbopack-worker-<hash>.js#params=…`): without it the worker dies at once and a
// real-time game never starts. A response built here has no address of its own, so the browser
// uses the request's, with the `#…` part.
function keepAddress(request, response) {
  const worker = request.destination === "worker" || request.destination === "sharedworker";
  if (!worker || !response.ok || !response.url) return response;
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

async function respond(request, kind) {
  const own = await caches.open(CACHE);

  if (kind === "page") {
    // A pinned page (a browser with a room) stays on the version it has.
    const meta = await caches.open(META);
    const name = pickPageCache({
      mine: VERSION,
      pin: await readPin(meta),
      caches: await versionCaches(),
      supersededAt: await readSuperseded(meta),
      now: Date.now(),
    });
    if (name !== CACHE) {
      const pinned = await caches.open(name);
      const pinnedHit = await pinned.match(request, MATCH);
      if (pinnedHit) return pinnedHit;
    }
  }

  const hit = await own.match(request, MATCH);
  if (hit) return hit;

  if (kind === "static") {
    // An old tab may still need a file only an older version has.
    const any = await caches.match(request, MATCH);
    if (any) return any;
    return fetch(request);
  }

  try {
    return await fetch(request);
  } catch (error) {
    if (request.mode === "navigate") {
      const home = await own.match("/", MATCH);
      if (home) return home;
    }
    throw error;
  }
}
