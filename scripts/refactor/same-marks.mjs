// Whether both maps still point out the same. For part F6 of the refactor of Crime or Die, that makes a mark one entry for the small and
// the big map.
//
//   node --max-semi-space-size=64 scripts/refactor/same-marks.mjs --base <folder> [names]
//
//   --base   Another checkout, with its own install: how it was. It has to have `draw/testpaper.ts`.
//   names    Only scenes that begin with one of these.
//
// It plays every scene on both sides, one side after the other. Every player has both maps open all the time: the real `Minimap` and
// `CityMap`, on a page without a browser. Twice a second both draw, the big one in turns from close by, from just below the height where the
// places go away, and from far above it. Of each picture this writes down:
//
//   - of the small map all that is drawn, line by line, but for the streets
//   - of the big map every mark in its order, with all that is in it, and every circle
//   - what each of them asked of the player and the town, every name once. So something that was looked up once and is asked every time now
//     is another picture. **How often it asks within one picture is not compared.**
//
// Each picture of each player is one number. The first one that is not the same is played again, and both are printed.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "../..");
/** Steps between two pictures: there are 60 in a second. */
const EVERY = 30;
/** Metres from the top to the bottom of the big map. */
const HEIGHTS = [700, 2990, 6000];
/** To read these is no question: what comes of it shows in the picture. */
const NOT_ASKED = new Set(["hero", "town", "focus"]);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: "string" },
    // For the processes that this one starts: which checkout to play, and which picture to print.
    play: { type: "string" },
    show: { type: "string" },
  },
});

/** Somebody who writes down what they are asked, and their town does so too. */
function asked(of, log, path = "") {
  let town;
  return new Proxy(of, {
    get(own, name) {
      const says = Reflect.get(own, name, own);
      if (typeof name !== "string") return says;
      if (!NOT_ASKED.has(name)) log.add(path + name);
      if (name === "town" && path === "") {
        town ??= asked(says, log, "town.");
        return town;
      }
      // In the test room friends have none: the page of a room gives them that.
      if (name === "friends") return says.map((f) => ({ colour: [10, 20, 30], ...f }));
      return typeof says === "function" ? (...all) => says.apply(own, all) : says;
    },
  });
}

/** A page without a browser: just enough for React, and a canvas of 700 by 350 that is on paper. */
function page(game) {
  const need = createRequire(join(game, "package.json"));
  const { JSDOM } = need("jsdom");
  const { window } = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: false });
  const { prototype } = window.HTMLCanvasElement;
  Object.defineProperty(prototype, "clientWidth", { value: 700 });
  Object.defineProperty(prototype, "clientHeight", { value: 350 });
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  for (const name of ["HTMLElement", "HTMLCanvasElement", "Element", "Node"]) {
    globalThis[name] = window[name];
  }
  return { need, prototype, body: window.document.body };
}

async function plays(root) {
  const game = join(root, "games/crime-or-die");
  const { need, prototype, body } = page(game);
  const { createServer } = await import(pathToFileURL(need.resolve("vite")).href);
  const server = await createServer({
    ...{ root: game, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const load = (file) => server.ssrLoadModule(`/src/${file}`);
  const { act, createElement } = await import(pathToFileURL(need.resolve("react")).href);
  const { createRoot } = await import(pathToFileURL(need.resolve("react-dom/client")).href);
  const { TestRoom } = await load("room/testroom.ts");
  const { Minimap } = await load("designer/minimap.tsx");
  const { CityMap } = await load("designer/citymap.tsx");
  const { BigMap } = await load("draw/bigmap.ts");
  const { Paper } = await load("draw/testpaper.ts");
  const { ALL, play } = await load("scenes/all.ts");

  let seen = null;
  BigMap.prototype.draw = function (...[, size, , me, pins, lines, way, later, hunt, areas]) {
    Object.assign(this, { size });
    seen = { map: this, says: { me, pins, lines, way, later, hunt, areas } };
    return false;
  };
  const squares = { paint: () => false };
  /** Both maps of one player, for as long as the scene plays. */
  function opens(world) {
    const log = new Set();
    const [me, paper] = [asked(world, log), new Paper()];
    prototype.getContext = () => paper.pen;
    // The small map has a timer and the big one asks for the next picture. Here both draw when this says so.
    const own = { small: null, big: null };
    const { setInterval: every, clearInterval: stops } = globalThis;
    globalThis.requestAnimationFrame = (call) => {
      own.big = call;
      return 1;
    };
    globalThis.cancelAnimationFrame = () => {};
    globalThis.setInterval = (call) => {
      own.small = call;
      return 0;
    };
    globalThis.clearInterval = () => {};
    const goal = { name: "Somewhere", x: world.hero.x + 300, y: world.hero.y - 40 };
    const waypoint = { goal, set() {} };
    const guide = { goal: null, way: [] };
    const leads = { waypoint, guide, transit: { goal: null, at: 0, journey: null }, going: null };
    const tree = createRoot(body.appendChild(document.createElement("div")));
    const small = createElement(Minimap, { world: me, squares, guide, waypoint, banks: true });
    const big = createElement(CityMap, { world: me, squares, leads });
    act(() => tree.render(createElement("div", null, small, big)));
    Object.assign(globalThis, { setInterval: every, clearInterval: stops });
    let first = [...log].sort();
    let [clock, turn] = [0, 0];
    const questions = () => {
      const all = [...log].sort();
      log.clear();
      return all;
    };
    log.clear();
    paper.read();
    return {
      /** What both of them show now. */
      look() {
        own.small();
        const one = [paper.read(), questions()];
        // The height is that of the turn before: the map only knows it after it was drawn once.
        clock += 1000;
        const draws = own.big;
        globalThis.requestAnimationFrame = (call) => {
          own.big = call;
          return 1;
        };
        act(() => draws(clock));
        const two = [seen.map.camera.height, seen.says, questions()];
        seen.map.camera.height = HEIGHTS[++turn % HEIGHTS.length];
        const opened = first;
        first = [];
        return { opened, small: one, big: two, marks: seen.says.pins.length };
      },
      closes: () => act(() => tree.unmount()),
    };
  }

  const [scene, at] = values.show?.split("@") ?? [];
  let [maps, codes, step] = [new Map(), [], 0];
  let many = { pictures: 0, marks: 0 };
  const { run } = TestRoom.prototype;
  TestRoom.prototype.run = function (time, each) {
    run.call(this, time, () => {
      each?.();
      if (++step % EVERY !== 0) return;
      for (const { id, world } of this.pages) {
        if (!world) continue;
        if (!maps.has(world)) maps.set(world, opens(world));
        const { marks, ...picture } = maps.get(world).look();
        many.pictures++;
        many.marks += marks;
        const text = JSON.stringify([id, picture]);
        if (at !== undefined && codes.length === Number(at)) {
          console.log(JSON.stringify([`step ${step}, ${id}`, picture]));
        }
        codes.push(createHash("sha1").update(text).digest("base64").slice(0, 10));
      }
    });
  };
  const wanted = ALL.filter(({ name }) =>
    scene
      ? name === scene
      : positionals.length === 0 || positionals.some((p) => name.startsWith(p)),
  );
  for (const one of wanted) {
    // As in play.mjs: without a pause every town stays in memory.
    await new Promise((done) => setImmediate(done));
    [maps, codes, step] = [new Map(), [], 0];
    many = { pictures: 0, marks: 0 };
    const film = play(one);
    for (const own of maps.values()) own.closes();
    if (!scene) {
      console.log(JSON.stringify({ name: one.name, many, codes, failed: film.failed ?? null }));
    }
  }
  await server.close();
}

function side(root, ...more) {
  const own = fileURLToPath(import.meta.url);
  const args = [
    "--max-semi-space-size=64",
    "--max-old-space-size=5000",
    own,
    "--play",
    root,
    ...more,
  ];
  const ran = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 1 << 29 });
  if (ran.status !== 0) throw new Error(`${root} did not play: ${ran.stderr}`.slice(0, 3000));
  return ran.stdout
    .split("\n")
    .filter((line) => /^[[{]/.test(line))
    .map((line) => JSON.parse(line));
}
/** The first place where two of these are not the same, and what stands there. */
function firstOther(a, b, path = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return { path, was: a, is: b };
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = firstOther(a[key], b[key], `${path}/${key}`);
    if (found) return found;
  }
  return { path, was: a, is: b };
}

function compares() {
  if (!values.base) throw new Error("Which checkout is the base?");
  const base = resolve(values.base);
  const [was, is] = [base, ROOT].map((root) => side(root, ...positionals));
  if (was.length === 0 || was.length !== is.length) {
    throw new Error(`${was.length} scenes on the base, and ${is.length} here`);
  }
  let others = 0;
  const all = { pictures: 0, marks: 0 };
  for (const [k, own] of is.entries()) {
    const old = was[k];
    if (old.name !== own.name) throw new Error(`${old.name} is ${own.name} here`);
    if (old.failed || own.failed) throw new Error(`${own.name} stops: ${old.failed ?? own.failed}`);
    for (const what of Object.keys(all)) all[what] += own.many[what];
    const at = own.codes.findIndex((code, n) => code !== old.codes[n]);
    if (at < 0 && own.codes.length === old.codes.length) continue;
    others++;
    console.log(`NOT THE SAME: ${own.name}, picture ${at}`);
    const [[a], [b]] = [base, ROOT].map((root) => side(root, "--show", `${own.name}@${at}`));
    console.log(`  ${JSON.stringify(firstOther(a, b))}`.slice(0, 2000));
  }
  console.log(
    others > 0
      ? `${others} of ${is.length} scenes are not the same`
      : `The same: ${all.pictures} pictures of each map in ${is.length} scenes, with ${all.marks} marks on the big one`,
  );
  if (others > 0) process.exitCode = 1;
}

if (values.play) await plays(resolve(values.play));
else compares();
