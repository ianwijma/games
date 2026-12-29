// Writes the sketches of real places that the live maps on the page open. Usage: node save-maps.mjs <repo> <out dir>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [repo, out] = process.argv.slice(2);
const root = join(repo, "games/crime-or-die");
const { createServer } = await import(
  pathToFileURL(createRequire(join(root, "package.json")).resolve("vite")).href
);
const server = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const { sketchOf } = await server.ssrLoadModule("/src/sketch/index.ts");
const PLACES = {
  amsterdam: ["Amsterdam", 52.3702, 4.8952, 2.4, "map5"],
  paris: ["Paris", 48.8606, 2.2945, 2.6, "map5"],
  tokyo: ["Tokyo", 35.6586, 139.7454, 2, "map5"],
  giza: ["Giza", 29.9765, 31.133, 2.2, "map5"],
  iguazu: ["Iguazú Falls", -25.69, -54.441, 3.4, "map5"],
  everest: ["Mount Everest", 27.9881, 86.925, 30, "map4"],
  hawaii: ["Hawaii", 19.6, -155.5, 150, "map5"],
};
mkdirSync(out, { recursive: true });
for (const [file, [name, lat, lon, km, kind]] of Object.entries(PLACES)) {
  const base = join(homedir(), `.cache/crime-map/osm/${lat},${lon},${km * 1000}`);
  const read = (what) => JSON.parse(readFileSync(`${base}-${what}.json`, "utf8"));
  const place = {
    name,
    lat,
    lon,
    width: km * 1000,
    height: km * 1000,
    stretch: Math.min(1.3, 9 / km),
  };
  const text = JSON.stringify(sketchOf(place, read(kind), read("land")));
  writeFileSync(join(out, `${file}.json`), text);
  console.log(file, Math.round(text.length / 1024), "KB");
}
await server.close();
