// Measures what a scene costs: before it begins, for each second of the game, and in bytes. What came out: cost.md.
//
//   node --max-semi-space-size=64 src/scenes/cost.mjs [--rounds 2] [--seconds 6] [--json]
//
// No test runs this, and `chase` reaches into the police of the town: a move there can break it, and nobody notices until it is run.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { createServer } from "vite";

const { values } = parseArgs({
  options: {
    rounds: { type: "string", default: "2" },
    // As in cost.md. A town fills up while it plays, so with more seconds each of them is bigger.
    seconds: { type: "string", default: "6" },
    json: { type: "boolean", default: false },
  },
});
const seconds = Number(values.seconds);
/** How long something takes, in seconds. */
function timed(run) {
  const begun = performance.now();
  const out = run();
  return [(performance.now() - begun) / 1000, out];
}

const server = await createServer({
  root: resolve(dirname(fileURLToPath(import.meta.url)), "../.."),
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const { cityOf, EMPTY, PLAIN, Stage } = await server.ssrLoadModule("/src/scenes/kit.ts");
const door = await server.ssrLoadModule("/src/scenes/door.ts");
/** From the start of Node until the first scene can begin. */
const load = performance.now() / 1000;

const walk = (on) => {
  for (const n of on.room.pages.keys()) on.wish(n, { toward: n, push: 0.6 });
};
/** The police look for everybody, and everybody drives. About the most that happens in a scene. */
const chase = (on) => {
  on.room.live.police = "normal";
  for (const n of on.room.pages.keys()) {
    on.town.police.accuse(on.guest(n), 3);
    const car = on.car("merrow", on.spot.x + 6 + n * 8, on.spot.y);
    on.put(n, car.x, car.y + car.wide / 2 + 0.6);
  }
  on.run(0.5);
  for (const n of on.room.pages.keys()) {
    on.does(n, "Steal Merrow");
    on.wish(n, { gas: 1 });
  }
};
const quiet = { ...PLAIN, ...EMPTY };
const KINDS = [
  { name: "empty", players: 1, world: quiet, does: walk },
  { name: "empty", players: 3, world: quiet, does: walk },
  { name: "traffic", players: 1, world: PLAIN, does: walk },
  { name: "traffic", players: 3, world: PLAIN, does: walk },
  { name: "chase", players: 3, world: PLAIN, does: chase },
  { name: "traffic", players: 1, world: PLAIN, does: walk, warm: true },
  { name: "traffic", players: 3, world: PLAIN, does: walk, warm: true },
];

const [city] = timed(() => cityOf(PLAIN));
const rows = [];
for (let round = 1; round <= Number(values.rounds); round++) {
  for (const { does, ...kind } of KINDS) {
    // Without a pause every town before this one stays in memory: the game has a `WeakRef` to it.
    await new Promise((done) => setImmediate(done));
    const [before, on] = timed(() => new Stage(kind, door));
    does(on);
    // How much of it goes to the fingerprints.
    let prints = 0;
    const print = on.print.bind(on);
    on.print = () => {
      prints += timed(print)[0];
    };
    const from = on.prints.length;
    const [took] = timed(() => on.run(seconds));
    const text = on.prints.slice(from).join("\n");
    const [zip, small] = timed(() => gzipSync(text));
    const each = (n) => +(n / seconds).toFixed(4);
    rows.push({
      ...{ round, name: kind.name, pages: kind.players, warm: kind.warm ?? false },
      ...{ before: +before.toFixed(2), second: each(took), print: each(prints), zip: each(zip) },
      ...{ mb: each(text.length / 1e6), mbZip: each(small.length / 1e6) },
    });
  }
}
await server.close();
const memory = Math.round(process.resourceUsage().maxRSS / 1024);
const all = { node: process.version, load: +load.toFixed(2), city: +city.toFixed(2), memory, rows };
if (values.json) console.log(JSON.stringify(all));
else {
  console.log(
    `Loaded in ${all.load} s, a city takes ${all.city} s, at most ${memory} MB of memory`,
  );
  // before: seconds until the scene begins. All others: for each second of the game.
  console.table(rows);
}
