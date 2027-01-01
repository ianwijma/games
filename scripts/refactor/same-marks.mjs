// Whether both maps still point out the same. For part F6 of the refactor of Crime or Die, that makes a mark one entry for the small and
// the big map.
//
//   node --max-semi-space-size=64 scripts/refactor/same-marks.mjs --base <folder> [names]
//
//   --base   Another checkout, with its own install: how it was. It has to have `draw/testpaper.ts`.
//   names    Only scenes that begin with one of these.
//
// It plays every scene on both sides, one side after the other: see `shared/two-sides.mjs`. Every player has both maps open all the time:
// the real `Minimap` and `CityMap`, on a page without a browser. Twice a second both draw, the big one in turns from close by, from just
// below the height where the places go away, and from far above it. Of each picture this writes down:
//
//   - of the small map all that is drawn, line by line, but for the streets
//   - of the big map every mark in its order, with all that is in it, and every circle
//   - what each of them asked of the player and the town, every name once. So something that was looked up once and is asked every time now
//     is another picture. **How often it asks within one picture is not compared.**
//
// Each picture of each player is one number. The first one that is not the same is played again, and what is different is printed.
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { compares, opens, playsAll } from "./shared/two-sides.mjs";

/** Steps between two pictures: there are 60 in a second. */
const EVERY = 30;
/** Metres from the top to the bottom of the big map. */
const HEIGHTS = [700, 2990, 6000];
/** To read these is no question: what comes of it shows in the picture. */
const NOT_ASKED = new Set(["hero", "town", "focus"]);
/**
 * What moved into a system of the town, by the name that it had: on a base from before that it is the same question. Whoever moves something
 * that a map asks adds it here. Then only its name is not compared any more, and what comes of it still is.
 */
const MOVED = new Map(["flying", "closed", "strips"].map((was) => [`town.${was}`, "town.systems"]));

const { values, positionals: names } = parseArgs({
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
      if (!NOT_ASKED.has(name)) log.add(MOVED.get(path + name) ?? path + name);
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

async function plays(root) {
  const { window, load, act, createElement, createRoot, close } = await opens(root);
  const { prototype } = window.HTMLCanvasElement;
  Object.defineProperty(prototype, "clientWidth", { value: 700 });
  Object.defineProperty(prototype, "clientHeight", { value: 350 });
  const { Minimap } = await load("designer/minimap.tsx");
  const { CityMap } = await load("designer/citymap.tsx");
  const { BigMap } = await load("draw/bigmap.ts");
  const { Paper } = await load("draw/testpaper.ts");

  let seen = null;
  BigMap.prototype.draw = function (...[, size, , me, pins, lines, way, later, hunt, areas]) {
    Object.assign(this, { size });
    seen = { map: this, says: { me, pins, lines, way, later, hunt, areas } };
    return false;
  };
  const squares = { paint: () => false };
  /** Both maps of one player, for as long as the scene plays. */
  function mapsOf(world, banks) {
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
    const tree = createRoot(window.document.body.appendChild(document.createElement("div")));
    const small = createElement(Minimap, { world: me, squares, guide, waypoint, banks });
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
        return { opened, small: one, big: two };
      },
      closes: () => act(() => tree.unmount()),
    };
  }

  const maps = new Map();
  await playsAll({
    ...{ load, names, every: EVERY, show: values.show },
    sees({ world }) {
      // Every second player has no banks on the small map.
      if (!maps.has(world)) maps.set(world, mapsOf(world, maps.size % 2 === 0));
      return maps.get(world).look();
    },
    counts: ({ big: [, says] }) => ({ pictures: 1, marks: says.pins.length }),
    ends() {
      for (const own of maps.values()) own.closes();
      maps.clear();
    },
  });
  await close();
}

if (values.play) await plays(values.play);
else {
  compares({
    ...{ program: fileURLToPath(import.meta.url), base: values.base, names },
    tells: ({ pictures, marks }, scenes) =>
      `The same: ${pictures} pictures of each map in ${scenes} scenes, with ${marks} marks on the big one`,
  });
}
