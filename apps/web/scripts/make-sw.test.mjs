import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PREFIX, pageVersion, pickPageCache, route, SUPERSEDED_TTL_MS } from "../sw/route.js";
import {
  assertRoundTrip,
  buildPrecacheList,
  iconProblems,
  renderWorker,
  siteVersion,
  toUrl,
} from "./make-sw.mjs";

describe("iconProblems", () => {
  const tab = '<link rel="icon" href="/icon.svg?v=1" sizes="any" type="image/svg+xml"/>';
  const app = '<link rel="manifest" href="/ohno/manifest.json"/>';
  const phone = (href) => `<link rel="apple-touch-icon" href="${href}" sizes="180x180"/>`;
  const png = "/ohno/apple-touch-icon.png";
  const urls = ["/", png, "/icon.svg", "/ohno/manifest.json"];

  it("is fine with an icon for the tab, a PNG for the iPhone and a manifest", () => {
    expect(iconProblems(tab + app + phone(png), urls)).toEqual([]);
  });

  it("names what is missing", () => {
    expect(iconProblems(tab + app, urls)).toEqual(['no <link rel="apple-touch-icon">']);
    expect(iconProblems(app + phone(png), urls)).toEqual(['no <link rel="icon">']);
    expect(iconProblems(tab + phone(png), urls)).toEqual(['no <link rel="manifest">']);
    const all = (href) => iconProblems(tab + app + phone(href), urls);
    expect(all("/no.png")).toEqual(["/no.png is not in the export"]);
    expect(all("/icon.svg")).toEqual(["/icon.svg is not a PNG"]);
  });
});

describe("toUrl", () => {
  it("maps index.html files to their directory URL", () => {
    expect(toUrl("index.html")).toBe("/");
    expect(toUrl("tic-tac-toe/index.html")).toBe("/tic-tac-toe/");
    expect(toUrl("a/b/index.html")).toBe("/a/b/");
  });

  it("keeps other files as they are", () => {
    expect(toUrl("404.html")).toBe("/404.html");
    expect(toUrl("_next/static/chunks/app-1a2b.js")).toBe("/_next/static/chunks/app-1a2b.js");
    expect(toUrl("tic-tac-toe/index.txt")).toBe("/tic-tac-toe/index.txt");
    expect(toUrl("icon.svg")).toBe("/icon.svg");
  });

  it("only treats a file named exactly index.html as a directory page", () => {
    expect(toUrl("my-index.html")).toBe("/my-index.html");
    expect(toUrl("a/my-index.html")).toBe("/a/my-index.html");
  });

  it("encodes path segments the way a browser requests them", () => {
    expect(toUrl("[game]/index.html")).toBe("/[game]/");
    expect(toUrl("a b.txt")).toBe("/a%20b.txt");
  });

  it("equals what the URL parser yields for $, spaces and non-ASCII names", () => {
    const files = [
      "boxed-in/__next.$d$game.__PAGE__.txt",
      "a b/c d.txt",
      "café/日本.txt",
      "[game]/x.txt",
    ];
    for (const file of files) {
      expect(toUrl(file)).toBe(new URL(`/${file}`, "http://x").pathname);
    }
    expect(toUrl("boxed-in/__next.$d$game.__PAGE__.txt")).toBe(
      "/boxed-in/__next.$d$game.__PAGE__.txt",
    );
    expect(toUrl("café/a b.txt")).toBe("/caf%C3%A9/a%20b.txt");
  });

  it("encodes only # ? and backslash by hand", () => {
    expect(toUrl("a#b?c.txt")).toBe("/a%23b%3Fc.txt");
    expect(toUrl("a\\b.txt")).toBe("/a%5Cb.txt");
  });

  it("every URL it makes survives the URL parser", () => {
    const urls = buildPrecacheList(["a$b/c d.txt", "x#y.txt", "ü/index.html", "index.html"]);
    expect(() => assertRoundTrip(urls)).not.toThrow();
  });
});

describe("assertRoundTrip", () => {
  it("throws for a URL the parser would rewrite", () => {
    expect(() => assertRoundTrip(["/a%24b"])).not.toThrow();
    expect(() => assertRoundTrip(["/a b"])).toThrow();
    expect(() => assertRoundTrip(["/a/../b"])).toThrow();
  });
});

describe("pageVersion", () => {
  it("reads the site-version meta in either attribute order", () => {
    expect(pageVersion('<head><meta name="site-version" content="1.2.3"/></head>')).toBe("1.2.3");
    expect(pageVersion('<meta content="9" name="site-version">')).toBe("9");
  });

  it("is null when the meta is missing or another meta is present", () => {
    expect(pageVersion("<html></html>")).toBeNull();
    expect(pageVersion('<meta name="description" content="1.2.3"/>')).toBeNull();
  });
});

describe("buildPrecacheList", () => {
  const files = [
    "tic-tac-toe/index.html",
    "sw.js",
    "_next/static/chunks/a.js",
    "_next/static/chunks/a.js.map",
    "version.json",
    "index.html",
    "404.html",
    "tic-tac-toe/index.txt",
  ];

  it("excludes the worker, the version file and source maps", () => {
    const list = buildPrecacheList(files);
    expect(list).not.toContain("/sw.js");
    expect(list).not.toContain("/version.json");
    expect(list.some((url) => url.endsWith(".map"))).toBe(false);
  });

  it("lists pages by URL, sorted", () => {
    expect(buildPrecacheList(files)).toEqual([
      "/",
      "/404.html",
      "/_next/static/chunks/a.js",
      "/tic-tac-toe/",
      "/tic-tac-toe/index.txt",
    ]);
  });

  it("does not depend on the input order", () => {
    expect(buildPrecacheList([...files].reverse())).toEqual(buildPrecacheList(files));
  });

  it("only excludes sw.js and version.json at the top level", () => {
    expect(buildPrecacheList(["x/sw.js", "x/version.json"])).toEqual([
      "/x/sw.js",
      "/x/version.json",
    ]);
  });
});

describe("siteVersion", () => {
  it("falls back to dev", () => {
    expect(siteVersion({})).toBe("dev");
    expect(siteVersion({ NEXT_PUBLIC_SITE_VERSION: "" })).toBe("dev");
    expect(siteVersion({ NEXT_PUBLIC_SITE_VERSION: "0.2.3" })).toBe("0.2.3");
  });
});

describe("renderWorker", () => {
  const template =
    'const VERSION = "__SITE_VERSION__";\nconst PRECACHE = "__PRECACHE__";\n/*__ROUTE__*/\n';

  it("fills in the version, the list and the route function", () => {
    const out = renderWorker(template, "export function route() {}\n", "1.2.3", ["/", "/a/"]);
    expect(out).toContain('const VERSION = "1.2.3";');
    expect(out).toContain('"/a/"');
    expect(out).toContain("function route() {}");
    expect(out).not.toContain("export");
    expect(out).not.toContain("__");
    expect(() => new Function(out)).not.toThrow();
  });

  it("is not confused by $ in the version", () => {
    expect(renderWorker(template, "", "$&", [])).toContain('"$&"');
  });

  it("fails when a placeholder is missing", () => {
    expect(() => renderWorker("nothing here", "", "1", [])).toThrow();
  });

  it("renders the real template into valid JS", () => {
    const real = renderWorker(
      readFileSync(new URL("../sw.template.js", import.meta.url), "utf8"),
      readFileSync(new URL("../sw/route.js", import.meta.url), "utf8"),
      "1.2.3",
      ["/"],
    );
    expect(() => new Function(real)).not.toThrow();
    expect(real).toContain("function pickPageCache");
    // Top level evaluation (declaration order) must work, not only parsing.
    const listeners = [];
    const self = { addEventListener: (type) => listeners.push(type) };
    expect(() => new Function("self", "caches", real)(self, {})).not.toThrow();
    expect(listeners.sort()).toEqual(["activate", "fetch", "install", "message"]);
  });
});

describe("worker install", () => {
  /** Runs the real worker's install handler against a fake Cache Storage. */
  async function install(homeHtml) {
    const real = renderWorker(
      readFileSync(new URL("../sw.template.js", import.meta.url), "utf8"),
      readFileSync(new URL("../sw/route.js", import.meta.url), "utf8"),
      "2.0.0",
      ["/"],
    );
    const handlers = {};
    const deleted = [];
    const store = {
      addAll: async () => {},
      match: async () => (homeHtml === null ? undefined : new Response(homeHtml)),
      keys: async () => [],
      put: async () => {},
      delete: async () => true,
    };
    const caches = {
      open: async () => store,
      keys: async () => [],
      delete: async (name) => deleted.push(name),
    };
    const self = {
      addEventListener: (type, fn) => {
        handlers[type] = fn;
      },
      registration: { scope: "http://x/" },
    };
    new Function("self", "caches", "Request", real)(self, caches, class {});
    let done;
    handlers.install({ waitUntil: (promise) => (done = promise) });
    return { done, deleted };
  }

  it("installs when / declares this worker's version", async () => {
    const { done } = await install('<meta name="site-version" content="2.0.0"/>');
    await expect(done).resolves.toBeUndefined();
  });

  it("fails and drops the cache when / is another version or has no meta", async () => {
    for (const html of ['<meta name="site-version" content="1.0.0"/>', "<html></html>", null]) {
      const { done, deleted } = await install(html);
      await expect(done).rejects.toThrow(/site version/);
      expect(deleted).toEqual(["site-2.0.0"]);
    }
  });
});

describe("worker fetch", () => {
  const SCRIPT = "http://x/_next/static/chunks/turbopack-worker-abc.js";

  /** Runs the real worker's fetch handler for one request; the cache holds `cached` for it. */
  async function answer(destination, cached) {
    const real = renderWorker(
      readFileSync(new URL("../sw.template.js", import.meta.url), "utf8"),
      readFileSync(new URL("../sw/route.js", import.meta.url), "utf8"),
      "2.0.0",
      ["/"],
    );
    const handlers = {};
    const store = { match: async () => cached, keys: async () => [] };
    const caches = { open: async () => store, keys: async () => [], match: async () => cached };
    const self = {
      addEventListener: (type, fn) => {
        handlers[type] = fn;
      },
      registration: { scope: "http://x/" },
      location: { origin: "http://x" },
    };
    new Function("self", "caches", "Request", real)(self, caches, class {});
    let reply;
    handlers.fetch({
      request: { method: "GET", url: `${SCRIPT}#params=%5B1%5D`, mode: "same-origin", destination },
      respondWith: (promise) => (reply = promise),
    });
    return reply;
  }

  /** A response as the cache returns it: it carries the address it was stored under. */
  function stored(body) {
    const response = new Response(body, { headers: { "content-type": "text/javascript" } });
    Object.defineProperty(response, "url", { value: SCRIPT });
    return response;
  }

  it("answers a worker script without an address, so the worker keeps the request's #params", async () => {
    for (const destination of ["worker", "sharedworker"]) {
      const cached = stored("run()");
      const response = await answer(destination, cached);
      expect(response).not.toBe(cached);
      expect(response.url).toBe("");
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/javascript");
      expect(await response.text()).toBe("run()");
    }
  });

  it("returns the cached response as it is for everything else", async () => {
    for (const destination of ["script", "document", "style", ""]) {
      const cached = stored("x");
      expect(await answer(destination, cached)).toBe(cached);
    }
  });
});

describe("pickPageCache", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const all = [`${PREFIX}v1`, `${PREFIX}v2`];
  const pick = (input) =>
    pickPageCache({ mine: "v2", caches: all, supersededAt: {}, now, ...input });

  it("serves its own cache without a pin", () => {
    expect(pick({ pin: null })).toBe("site-v2");
    expect(pick({ pin: undefined })).toBe("site-v2");
  });

  it("serves its own cache when the pin is its own version", () => {
    expect(pick({ pin: "v2" })).toBe("site-v2");
  });

  it("serves the pinned cache when it exists", () => {
    expect(pick({ pin: "v1" })).toBe("site-v1");
    expect(pick({ pin: "v1", supersededAt: { "site-v1": now - 1000 } })).toBe("site-v1");
  });

  it("the move (2B): after the pin is removed the new worker serves its own version; with another tab's pin it still serves the old one", () => {
    // `moveSite` removes the pin when no other tab has a room: the worker of v2 serves v2.
    expect(pick({ pin: null })).toBe("site-v2");
    // `blocked`: the other tab's pin stays, and pages of this browser keep coming from v1.
    expect(pick({ pin: "v1" })).toBe("site-v1");
  });

  it("serves a pinned cache without a superseded note (not noted yet)", () => {
    expect(pick({ pin: "v1", supersededAt: {} })).toBe("site-v1");
  });

  it("ignores a pin whose cache is gone", () => {
    expect(pick({ pin: "v0" })).toBe("site-v2");
    expect(pick({ pin: "v1", caches: ["site-v2"] })).toBe("site-v2");
  });

  it("ignores a pin whose cache was superseded more than 75 minutes ago", () => {
    const at = (age) => ({ "site-v1": now - age });
    expect(pick({ pin: "v1", supersededAt: at(SUPERSEDED_TTL_MS) })).toBe("site-v1");
    expect(pick({ pin: "v1", supersededAt: at(SUPERSEDED_TTL_MS + 1) })).toBe("site-v2");
  });

  it("never serves a pinned old version in a PR preview", () => {
    const preview = { mine: "pr-26-bbb", caches: ["site-pr-26-aaa", "site-pr-26-bbb"] };
    expect(pick({ ...preview, pin: "pr-26-aaa" })).toBe("site-pr-26-bbb");
    expect(pick({ ...preview, pin: "pr-26-aaa", supersededAt: { "site-pr-26-aaa": now } })).toBe(
      "site-pr-26-bbb",
    );
    expect(pick({ ...preview, pin: null })).toBe("site-pr-26-bbb");
  });
});

describe("route", () => {
  const at = (path) => new URL(path, "https://games.example");

  it("never intercepts the worker and the version file", () => {
    expect(route(at("/sw.js"), "same-origin")).toBe("ignore");
    expect(route(at("/sw.js?x=1"), "same-origin")).toBe("ignore");
    expect(route(at("/version.json"), "cors")).toBe("ignore");
  });

  it("treats hashed files as static", () => {
    expect(route(at("/_next/static/chunks/a.js"), "no-cors")).toBe("static");
    expect(route(at("/_next/static/media/f.woff2"), "cors")).toBe("static");
  });

  it("treats everything else as a page", () => {
    expect(route(at("/"), "navigate")).toBe("page");
    expect(route(at("/tic-tac-toe/"), "navigate")).toBe("page");
    expect(route(at("/tic-tac-toe/index.txt"), "cors")).toBe("page");
    expect(route(at("/icon.svg"), "no-cors")).toBe("page");
    expect(route(at("/_next/data.json"), "cors")).toBe("page");
    expect(route(at("/sw.js.map"), "cors")).toBe("page");
  });
});
