// Serves a finished build of the site (`apps/web/out`) on this machine, as nginx does. One thing is different: in front of the
// first file of every worker comes `clock.js`. A page can get that from the browser, but a worker cannot.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";

export const CLOCK = readFileSync(join(import.meta.dirname, "clock.js"), "utf8");
const TYPES = {
  ...{ ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" },
  ...{ ".css": "text/css; charset=utf-8", ".json": "application/json", ".txt": "text/plain" },
  ...{ ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png" },
  ...{ ".wasm": "application/wasm", ".woff2": "font/woff2", ".opus": "audio/ogg" },
};

/** `site`: the folder of the build. Gives the address, and how to stop. */
export async function serve(site) {
  const root = normalize(site);
  const server = createServer((ask, answer) => {
    const { pathname } = new URL(ask.url ?? "/", "http://site");
    let file = normalize(join(root, decodeURIComponent(pathname)));
    if (file !== root && !file.startsWith(root.endsWith(sep) ? root : root + sep)) file = root;
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) {
      answer.writeHead(404).end();
      return;
    }
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    answer.writeHead(200, { "content-type": type, "cache-control": "no-cache" });
    const isWorker = ask.headers["sec-fetch-dest"] === "worker";
    if (isWorker) answer.write(`${CLOCK}\n`);
    answer.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
