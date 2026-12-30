// Plays scenes from the command line, and keeps their films. How to use it: README.md.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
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
const { ALL, compareAll, DOOR, play, short, tell } =
  await server.ssrLoadModule("/src/scenes/all.ts");

const wanted = ALL.filter(
  ({ name }) => positionals.length === 0 || positionals.some((word) => name.startsWith(word)),
);
if (wanted.length === 0) {
  console.error(`No scene like that. There is: ${ALL.map((s) => s.name).join(", ")}`);
  process.exit(1);
}

/** The films in the order of the lists, in whichever order they are played. */
function reel(reverse) {
  const films = new Map();
  for (const scene of reverse ? [...wanted].reverse() : wanted) {
    const begun = performance.now();
    const film = play(scene);
    const took = (performance.now() - begun) / 1000;
    films.set(scene.name, film);
    const print = short(JSON.stringify(film.seconds));
    const speed = (film.seconds.length / took).toFixed(1);
    const length = `${film.seconds.length} seconds of the game in ${took.toFixed(1)}`;
    console.log(`${scene.name.padEnd(28)} ${print.padEnd(12)} ${length} (${speed}x)`);
    if (film.failed !== undefined) console.log(`  STOPPED. ${film.failed}`);
  }
  return { door: DOOR, films: wanted.map((s) => films.get(s.name)) };
}

const own = reel(values.reverse);
if (values.out) writeFileSync(values.out, JSON.stringify(own));
let good = own.films.every((f) => f.failed === undefined);
if (values.twice) {
  const verdicts = compareAll(own, reel(!values.reverse));
  for (const v of verdicts) console.log(tell(v));
  good &&= verdicts.every((v) => v.says === "same");
}
await server.close();
// With `--out` the one who compares says what is wrong: the base may not know a new scene.
process.exit(good || values.out ? 0 : 1);
