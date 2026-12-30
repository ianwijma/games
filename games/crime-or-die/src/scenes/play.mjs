// Plays scenes from the command line, and keeps their films. How to use it: README.md.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createServer } from "vite";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    twice: { type: "boolean", default: false },
    reverse: { type: "boolean", default: false },
  },
});

const server = await createServer({
  root: resolve(dirname(fileURLToPath(import.meta.url)), "../.."),
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const { ALL, compareAll, isFine, play, short, tell, toLines, unused } =
  await server.ssrLoadModule("/src/scenes/all.ts");

const wanted = ALL.filter(
  ({ name }) => positionals.length === 0 || positionals.some((word) => name.startsWith(word)),
);
if (wanted.length === 0) {
  console.error(`No scene like that. There is: ${ALL.map((s) => s.name).join(", ")}`);
  process.exit(1);
}
if (values.out) mkdirSync(values.out, { recursive: true });

function film(scene, out) {
  const begun = performance.now();
  const own = play(scene);
  const took = (performance.now() - begun) / 1000;
  const text = toLines(own);
  if (out) writeFileSync(join(out, `${scene.name.replaceAll("/", "-")}.jsonl`), text);
  const last = own.prints.at(-1);
  const long = last ? JSON.parse(last).step / 60 : 0;
  const size = `${(text.length / 1e6).toFixed(1)} MB`;
  const length = `${long.toFixed(1)} seconds of the game in ${took.toFixed(1)}`;
  console.log(`${scene.name.padEnd(28)} ${short(text).padEnd(12)} ${length}, ${size}`);
  if (own.failed !== undefined) console.log(`  STOPPED. ${own.failed}`);
  return own;
}

const films = (values.reverse ? [...wanted].reverse() : wanted).map((s) => film(s, values.out));
let good = films.every((f) => f.failed === undefined);
if (values.twice) {
  const again = (values.reverse ? wanted : [...wanted].reverse()).map((s) => film(s));
  const verdicts = compareAll(films, again);
  for (const v of verdicts) console.log(tell(v));
  good &&= verdicts.every((v) => isFine(v));
}
// Only after all scenes: what moved may be there in one of them only.
const stale = positionals.length === 0 ? unused() : [];
if (stale.length > 0) {
  console.error(`MOVED in door.ts has rules that found nothing:\n  ${stale.join("\n  ")}`);
}
await server.close();
// With `--out` the one who compares says what is wrong with a scene: the base may not know a new one.
process.exit((good || values.out) && stale.length === 0 ? 0 : 1);
