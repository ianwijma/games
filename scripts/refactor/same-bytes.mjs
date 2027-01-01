// Whether every byte between a page and the owner's device is still the same. Out of part N1 of the refactor of Crime or Die, that cut the
// wire in parts.
//
//   node --max-semi-space-size=64 scripts/refactor/same-bytes.mjs --base <commit> [names]
//
//   --base   The commit to compare with, such as origin/develop. It needs no checkout.
//   --long   The bots and the long evening, in place of the short scenes.
//   --plant  One mistake in the new side, in memory, to see that this can be red:
//            '{"file":"room/wire/player.ts","from":"w.u8(near.helped);","to":"w.u8(near.helped + 1);"}'
//   names    Only scenes that begin with one of these.
//
// It plays the scenes once, on the code of now, and gives everything that goes over the wire to two whole wires: the one of now and the one
// of that commit. All the rest of the game is there once, so both know the same people, cars and rules. What it compares:
//
//   - the message for one player: packed and read, whole and with room for 700 and for 300 bytes only
//   - what a page says: packed, and read as the town does. Every tenth one also damaged, at each of its places
//   - where everybody is: packed and read
//
// **It looks at the bytes, and not at who fills them in or takes them in,** so not at `near` and `hear` of a part. The scenes see those.
//
// What belongs to a wire is in `OWN`. Who puts bytes in a file that is not there compares the new code with itself, and that is always the
// same. An old file that takes a value from a file that is gone stops it: then put that file in `OWN` too, and where its code is now, as
// `play/shells.ts` and `play/flying.ts` of part X19. Or compare with a commit that is closer by.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "../..");
const GAME = join(ROOT, "games/crime-or-die");
const OWN =
  /\/src\/(?:room\/(?:bytes|wire|parts|wire\/\w+)|features\/\w+\/wire[\w-]*|play\/(?:shells|flying))\.ts$/;
/** Something odd for every place of what a page says. */
const ODD = [null, "x", "", true, -1, 0.5, 1e12, [], {}];

const { values, positionals: names } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: "string" },
    long: { type: "boolean", default: false },
    plant: { type: "string" },
  },
});
if (!values.base) throw new Error("Say with --base which commit to compare with");
const git = (...args) => execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8" });
const SIDES = { was: git("rev-parse", "--verify", `${values.base}^{commit}`).trim(), is: null };
const plant = values.plant && JSON.parse(values.plant);

const sideIn = (id) => /\?side=(\w+)$/.exec(id ?? "")?.[1];
const loaded = { was: [], is: [] };
let isPlanted = false;
function textOf(side, file) {
  const commit = SIDES[side];
  const text = commit
    ? git("show", `${commit}:${file.slice(ROOT.length + 1)}`)
    : readFileSync(file, "utf8");
  if (!plant || side !== "is" || file !== join(GAME, "src", plant.file)) return text;
  if (text.split(plant.from).length !== 2) throw new Error(`Not there once: ${plant.from}`);
  const other = text.replace(plant.from, () => plant.to);
  if (other === text) throw new Error(`That changes nothing: ${plant.from}`);
  console.log(`PLANTED: ${plant.from} => ${plant.to}`);
  isPlanted = true;
  return other;
}

const { createServer } = await import(
  pathToFileURL(createRequire(join(GAME, "package.json")).resolve("vite")).href
);
const server = await createServer({
  ...{ root: GAME, configFile: false, logLevel: "error", appType: "custom" },
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
  plugins: [
    {
      name: "sides",
      enforce: "pre",
      resolveId(source, importer) {
        const side = sideIn(source) ?? sideIn(importer);
        if (!side) return null;
        if (sideIn(source)) return `${join(GAME, source.split("?")[0])}?side=${side}`;
        if (!source.startsWith(".")) return null;
        const file = `${resolve(importer.split("?")[0], "..", source)}.ts`;
        // A file of the old wire has a side too, also when it is not there any more.
        return OWN.test(file) ? `${file}?side=${side}` : file;
      },
      load(id) {
        const side = sideIn(id);
        const file = id.split("?")[0];
        if (side) {
          loaded[side].push(file.slice(GAME.length + 5));
          return textOf(side, file);
        }
        if (!OWN.test(file)) return null;
        // The wire that the game itself plays with tells what goes through it.
        return readFileSync(file, "utf8").replace(
          /^export function (packNear|packControls|parseControls|packSeats)\((\w+)[^{]*\{\n/gm,
          (all, name, given) => `${all}  (globalThis as any).heard?.("${name}", ${given});\n`,
        );
      },
    },
  ],
});
const [was, is] = await Promise.all(
  ["was", "is"].map((side) => server.ssrLoadModule(`/src/room/wire.ts?side=${side}`)),
);
if (was.packNear === is.packNear) throw new Error("That is twice the same wire");
if (plant && !isPlanted) throw new Error(`The new side does not load ${plant.file}`);
console.log("The old side:", loaded.was.sort().join(" "));
console.log("The new side:", loaded.is.sort().join(" "));

const seen = { near: 0, bytes: 0, cut: 0, controls: 0, damaged: 0, refused: 0, seats: 0, wrong: 0 };
/** In how many messages each part of one was. */
const full = {};
const kinds = new Set();
/** Both answers have to be the same, and as text with every name in the same order. */
function same(a, b, what) {
  if (JSON.stringify(a) === JSON.stringify(b) && isDeepStrictEqual(a, b)) return;
  if (seen.wrong++ < 4) console.log(`NOT THE SAME: ${what}`, a, b);
}

/** The same thing with something odd at each of its places, one at a time. */
function* damaged(v) {
  if (typeof v !== "object" || v === null) return;
  for (const key of Object.keys(v)) {
    const put = (one) => {
      const copy = Array.isArray(v) ? [...v] : { ...v };
      copy[key] = one;
      return copy;
    };
    for (const odd of ODD) yield put(odd);
    for (const inner of damaged(v[key])) yield put(inner);
    if (Array.isArray(v)) yield v.filter((_, i) => String(i) !== key);
    else yield Object.fromEntries(Object.entries(v).filter(([k]) => k !== key));
  }
}
function parses(raw) {
  const [a, b] = [was.parseControls(raw), is.parseControls(raw)];
  same(a, b, "parseControls");
  if (a === null) seen.refused++;
}
const HEARS = {
  packNear(one) {
    // Also so short that not everything fits: then the counts and the shares matter.
    for (const most of [undefined, 700, 300]) {
      const [a, b] = [was.packNear(one, most), is.packNear(one, most)];
      same(a, b, "packNear");
      same(was.readNear(a.text), is.readNear(b.text), "readNear");
      seen.near++;
      seen.bytes += a.text.length;
      if (["cars", "bodies", "walkers"].some((k) => a[k] < one[k].length)) seen.cut++;
    }
    for (const [k, v] of Object.entries(one)) {
      const has = Array.isArray(v) ? v.length > 0 : v !== null && v !== 0 && v !== false;
      if (has) full[k] = (full[k] ?? 0) + 1;
    }
  },
  packControls: (given) => same(was.packControls(given), is.packControls(given), "packControls"),
  packSeats(given) {
    const text = was.packSeats(given);
    same(text, is.packSeats(given), "packSeats");
    same(was.readSeats(text), is.readSeats(text), "readSeats");
    seen.seats++;
  },
  parseControls(given) {
    parses(given);
    const isNew = given?.r?.some?.(([kind]) => !kinds.has(kind) && kinds.add(kind));
    if (seen.controls++ % 10 !== 0 && !isNew) return;
    for (const one of damaged(given)) {
      parses(one);
      seen.damaged++;
    }
  },
};
globalThis.heard = (name, given) => HEARS[name](given);

const wanted = ({ name }) => names.length === 0 || names.some((n) => name.startsWith(n));
let played = 0;
let stopped = 0;
const ends = (name, failed) => {
  played++;
  if (!failed) return;
  stopped++;
  console.log(`${name} STOPPED: ${failed}`);
};
if (values.long) {
  const { LONGS, playLong } = await server.ssrLoadModule("/src/scenes/long.ts");
  for (const scene of LONGS.filter(wanted)) {
    const { failed } = await playLong(scene, { looks: false });
    ends(scene.name, failed);
  }
} else {
  const { ALL, play } = await server.ssrLoadModule("/src/scenes/all.ts");
  for (const scene of ALL.filter(wanted)) {
    // As in scenes/play.mjs: without a pause every town stays in memory.
    await new Promise((done) => setImmediate(done));
    ends(scene.name, play(scene).failed);
  }
}
await server.close();
console.log(`${played} scenes: ${JSON.stringify(seen)}`);
console.log("In how many messages each was:", JSON.stringify(full));
console.log(`${kinds.size} kinds of report: ${[...kinds].sort().join(" ")}`);
const isSame = seen.wrong === 0 && stopped === 0 && seen.near > 0;
console.log(isSame ? "The same: every byte" : "NOT THE SAME, or nothing was compared");
process.exit(isSame ? 0 : 1);
