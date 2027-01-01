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
    // `2/3`: every third scene, from the second one. For processes side by side that share the scenes.
    part: { type: "string", default: "1/1" },
    // Only prints the names of the scenes in this folder next to `scenes`. For scenes-compare.mjs: the list of the base itself.
    names: { type: "string" },
  },
});
const [part, parts] = values.part.split("/").map(Number);
if (!(part >= 1 && part <= parts)) throw new Error(`There is no part ${values.part}`);

const server = await createServer({
  root: resolve(dirname(fileURLToPath(import.meta.url)), "../.."),
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});
if (values.names) {
  const other = await server.ssrLoadModule(`/src/${values.names}/all.ts`);
  await server.close();
  console.log(JSON.stringify(other.ALL.map((s) => s.name)));
  process.exit(0);
}
const { ALL, compareAll, filesOf, isFine, play, short, tell, toLines, unused } =
  await server.ssrLoadModule("/src/scenes/all.ts");
const files = filesOf(ALL.map((s) => s.name));

const wanted = ALL.filter(
  ({ name }) => positionals.length === 0 || positionals.some((word) => name.startsWith(word)),
);
if (wanted.length === 0) {
  console.error(`No scene like that. There is: ${ALL.map((s) => s.name).join(", ")}`);
  process.exit(1);
}
const mine = wanted.filter((_, k) => k % parts === part - 1);
if (values.out) mkdirSync(values.out, { recursive: true });

async function film(scene, out) {
  // A pause before every scene: whatever the game has a `WeakRef` to stays in memory until JavaScript had one. Without it all towns
  // of all scenes do, and after about 17 scenes that is 4 GB.
  await new Promise((done) => setImmediate(done));
  const begun = performance.now();
  const own = play(scene);
  const took = (performance.now() - begun) / 1000;
  const text = toLines(own);
  if (out) writeFileSync(join(out, files[scene.name]), text);
  const last = own.prints.at(-1);
  const long = last ? JSON.parse(last).step / 60 : 0;
  const size = `${(text.length / 1e6).toFixed(1)} MB`;
  const length = `${long.toFixed(1)} seconds of the game in ${took.toFixed(1)}`;
  console.log(`${scene.name.padEnd(28)} ${short(text).padEnd(12)} ${length}, ${size}`);
  if (own.failed !== undefined) console.log(`  STOPPED. ${own.failed}`);
  // All films together are hundreds of megabytes. Only `--twice` needs them again.
  return values.twice ? own : { ...own, prints: [] };
}

async function filmAll(scenes, out) {
  const all = [];
  for (const scene of scenes) all.push(await film(scene, out));
  return all;
}

const films = await filmAll(values.reverse ? [...mine].reverse() : mine, values.out);
let good = films.every((f) => f.failed === undefined);
if (values.twice) {
  const again = await filmAll(values.reverse ? mine : [...mine].reverse());
  const verdicts = compareAll(films, again);
  for (const v of verdicts) console.log(tell(v));
  good &&= verdicts.every((v) => isFine(v));
}
// Only after all scenes: what moved may be there in one of them only.
const stale = positionals.length === 0 ? unused() : [];
// Another part may have it. So then this is no error yet: who puts the parts together sees what none of them found.
const shared = parts > 1 && values.out !== undefined;
if (!shared && stale.length > 0) {
  console.error(`MOVED in shape.ts has rules that found nothing:\n  ${stale.join("\n  ")}`);
}
await server.close();
if (values.out) {
  // The very last thing. Without it this process did not come to its end, and its films do not count.
  const scenes = Object.fromEntries(mine.map(({ name }) => [name, files[name]]));
  const record = JSON.stringify({ parts, scenes, unused: stale });
  writeFileSync(join(values.out, `part-${part}.json`), record);
}
// With `--out` the one who compares says what is wrong with a scene: the base may not know a new one.
process.exit((good || values.out) && (shared || stale.length === 0) ? 0 : 1);
