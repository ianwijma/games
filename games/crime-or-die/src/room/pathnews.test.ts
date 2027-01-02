/**
 * What changed on a land, from the owner's device to the pages: who hears what, and when. It goes through `area` and `cache` of the game, as
 * the runtime calls them. On the whole runtime: the last test of `runtime.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { SQUARE } from "../map/land";
import { landsOf } from "../map/lands";
import { WILD, way, wildMaker } from "../play/testwild";
import type { LiveCity } from "./city";
import { game } from "./game";
import type { Head } from "./head";
import { NEAR } from "./pathnews";
import { Page } from "./testroom";
import { openSea, pose } from "./testsea";
import { NEUTRAL, type Report } from "./wire";
import { isReport } from "./wire/report";

/** What the runtime takes for one player at a time, and the most that one message may be: `AREA_WINDOW_BYTES` and `AREA_PIECE_BYTES`. */
const [BUDGET, MOST] = [16_384, 8_192];
const { middle } = WILD;

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const world = must(game.world);

/** Ann and Bo on that land, five metres from each other, and a page for each. */
function onWild() {
  const sea = openSea();
  const { live, ann, bo } = sea;
  landsOf(live.city).join(WILD, wildMaker);
  Object.assign(ann.hero, { x: middle.x, y: middle.y });
  Object.assign(bo.hero, { x: middle.x + 5, y: middle.y });
  return { live, ann, bo, a: listens(live, "ann"), b: listens(live, "bo") };
}
/** The page of somebody, with what came in. */
function listens(live: LiveCity, id: string) {
  const { mirror } = new Page(id, live.city);
  const cache = world.cache.create();
  /** All that goes to them now, as text. */
  const hears = (budget = BUDGET): string[] => {
    const sent = world.area(live, {} as Head, id, null, budget).map((d) => JSON.stringify(d));
    for (const text of sent) world.cache.apply(cache, JSON.parse(text));
    mirror.missed(cache);
    return sent;
  };
  return { mirror, cache, hears };
}
const cutsAll = ({ town }: LiveCity, all: readonly [number, number][], wide = 3) => {
  for (const [x, y] of all) town.paths.cut(x, y, wide);
};

test("20 km of path: who joins gets those around them in one message", () => {
  const { live, a } = onWild();
  const all = way(20_000);
  cutsAll(live, all);
  // All of it is on the land.
  for (const [x, y] of all) expect(live.town.paths.isCut(x, y)).toBe(true);
  const [first, list, ...more] = a.hears();
  expect(more).toEqual([]);
  expect(JSON.parse(must(list))).toEqual({ at: 0, of: 0, keys: [] });
  const { paths, anew } = JSON.parse(must(first));
  expect(anew).toBe(true);
  expect(must(first).length).toBeLessThan(3000);
  // Exactly those within that distance, and the closest first.
  const off = (v: number) => Math.max(0, v * SQUARE, -(v + 1) * SQUARE);
  const far = (paths as [string, number, number][]).map(([, i, j]) => Math.hypot(off(i), off(j)));
  expect(far).toEqual([...far].sort((p, q) => p - q));
  expect(Math.max(...far)).toBeLessThanOrEqual(NEAR);
  const pieces = [...live.town.paths.patches()];
  expect(paths.length).toBe(pieces.filter(({ i, j }) => Math.hypot(off(i), off(j)) <= NEAR).length);
  expect(pieces.length).toBeGreaterThan(100);
  // On that page it is cut in the same places.
  for (const [x, y] of all) {
    const isNear = Math.hypot(x - middle.x, y - middle.y) < NEAR;
    if (isNear) expect(a.mirror.paths.isCut(x, y)).toBe(true);
  }
  // As the list of today: a name of ten letters and its place, for every dot of the whole land.
  const dots = pieces.reduce((sum, { dots: d }) => sum + d.length, 0);
  const asList = dots * JSON.stringify(["wild:12345", "50412.3", "-1234.5"]).length;
  expect(asList / must(first).length).toBeGreaterThan(100);
});

describe("after that", () => {
  test("they only hear what is new, in a few letters", () => {
    const { live, a } = onWild();
    cutsAll(live, way(400));
    a.hears();
    expect(a.hears()).toEqual([]);
    live.town.paths.cut(middle.x - 20, middle.y - 20, 3);
    const [news, ...more] = a.hears();
    expect(more).toEqual([]);
    expect(must(news).length).toBeLessThan(60);
    expect(a.mirror.paths.isCut(middle.x - 20, middle.y - 20)).toBe(true);
    expect(a.hears()).toEqual([]);
  });

  test("who was away from there hears what was cut in the meantime, once they come back", () => {
    const { live, ann, a } = onWild();
    const [x, y] = [middle.x + 30, middle.y + 30];
    live.town.paths.cut(x, y, 3);
    a.hears();
    ann.hero.x = middle.x + 3000;
    live.town.paths.cut(x + 20, y, 3);
    expect(a.hears()).toEqual([]);
    expect(a.mirror.paths.isCut(x + 20, y)).toBe(false);
    ann.hero.x = middle.x;
    expect(a.hears()).toHaveLength(1);
    expect([x, x + 20].map((at) => a.mirror.paths.isCut(at, y))).toEqual([true, true]);
  });

  test("with little room the rest comes later, and nothing gets lost", () => {
    const { live, a } = onWild();
    // A forest that is full of holes: the worst there is.
    for (let dx = -500; dx < 500; dx += 4) {
      for (let dy = -500; dy < 500; dy += 4) live.town.paths.cut(middle.x + dx, middle.y + dy, 0);
    }
    for (let k = 0; k < 40; k++) live.town.paths.lose(`thing:${k}`, middle.x + 9, middle.y + 9);
    let times = 0;
    for (let sent = a.hears(2000); sent.length > 0; sent = a.hears(2000)) {
      // With what the runtime puts around it: see `relayMessageBytes`.
      for (const text of sent) expect(text.length).toBeLessThan(MOST - 250);
      times++;
    }
    expect(times).toBeGreaterThan(5);
    const here = live.town.paths.near(middle.x, middle.y, NEAR);
    for (const { land, i, j, dots, lost } of here) {
      const own = a.mirror.paths.patch(land, i, j);
      expect(own.dots.length).toBe(dots.length);
      expect(own.lost).toEqual(lost);
    }
  });
});

describe("what a page cuts itself", () => {
  test("is cut there at once, and a moment later for the others", () => {
    const { live, a, b } = onWild();
    for (const page of [a, b]) page.hears();
    const [x, y] = [middle.x + 2, middle.y + 1];
    a.mirror.paths.cut(x, y, 3);
    a.mirror.paths.cut(x, y, 3);
    expect(a.mirror.paths.isCut(x, y)).toBe(true);
    expect(a.mirror.reports).toEqual([["path", x, y, 3]]);
    const r = JSON.parse(JSON.stringify(a.mirror.reports)) as Report[];
    const p = pose({ x: middle.x, y: middle.y });
    live.step([{ id: "ann", controls: { ...NEUTRAL, p, n: 1, r } }]);
    expect(live.town.paths.isCut(x, y)).toBe(true);
    b.hears();
    expect(b.mirror.paths.isCut(x, y)).toBe(true);
    // Who heard it from the owner's device does not say it again.
    expect(b.mirror.reports).toEqual([]);
  });

  test("never says that it is wider than the owner's device believes, or all they say after it would be refused too", () => {
    const { a } = onWild();
    a.mirror.paths.cut(middle.x, middle.y, 40);
    expect(a.mirror.reports).toEqual([["path", middle.x, middle.y, 12]]);
    expect(a.mirror.reports.every(isReport)).toBe(true);
    expect(a.mirror.paths.isCut(middle.x + 9, middle.y)).toBe(false);
  });
});

test("dense forest that is cut is as open as the rest of it, for who walks and who drives", () => {
  const { live, a } = onWild();
  const { ground, paths } = live.town;
  const [x, y] = [middle.x + 40, middle.y];
  expect(ground.at(x, y).most).toBe(2);
  paths.cut(x, y, 3);
  expect(ground.at(x, y).most).toBeUndefined();
  expect(ground.at(x + 10, y).most).toBe(2);
  a.hears();
  expect(a.mirror.ground.at(x, y).most).toBeUndefined();
});

describe("when it begins again", () => {
  test("a page forgets what the owner's device does not know, such as after a save", () => {
    const { live, a } = onWild();
    const { paths, stands } = live.town;
    const [x, y] = [middle.x + 9, middle.y];
    paths.cut(x, y, 3);
    stands.take("thing:7", x, y);
    a.hears();
    expect(a.mirror.stands.taken.has("thing:7")).toBe(true);
    expect(a.mirror.names.size).toBe(0);
    paths.clear();
    world.areaReset(live, "ann");
    expect(a.hears()[0]).toBe('{"paths":[],"anew":true}');
    expect(a.mirror.paths.isCut(x, y)).toBe(false);
    expect(a.mirror.stands.taken.has("thing:7")).toBe(false);
  });

  test("and the same pieces come again when it does know them", () => {
    const { live, a } = onWild();
    cutsAll(live, way(300));
    const before = a.hears();
    world.areaReset(live, "ann");
    expect(a.hears()).toEqual(before);
    for (const [x, y] of way(300)) expect(a.mirror.paths.isCut(x, y)).toBe(true);
  });

  test("overnight everything is whole again", () => {
    const { live, ann, a } = onWild();
    live.town.paths.cut(middle.x, middle.y, 3);
    a.hears();
    live.dawn();
    expect(live.guests.get("ann")).not.toBe(ann);
    a.hears();
    expect(live.town.paths.isCut(middle.x, middle.y)).toBe(false);
    expect(a.mirror.paths.isCut(middle.x, middle.y)).toBe(false);
  });
});

test("in a world without a land nobody hears anything of it, and the list of the city goes as it did", () => {
  const { live } = openSea();
  const { hears, cache } = listens(live, "ann");
  expect(hears()).toEqual(['{"at":0,"of":0,"keys":[]}']);
  live.town.stands.take("thing:3", 10, 20);
  expect(live.log).toEqual([["thing:3", 10, 20]]);
  expect(hears()).toEqual(['{"at":0,"of":1,"keys":["thing:3","10","20"]}']);
  expect(cache.paths).toEqual([]);
});

test("a damaged message is refused as a whole", () => {
  const cache = world.cache.create();
  const good = ["wild", 0, 0, "", []];
  for (const bad of [
    null,
    ["wild", 0, 0, ""],
    ["wild", 0.5, 0, "", []],
    ["wild", 0, 0, "??", []],
    ["wild", 0, 0, "", [7, 1, 2]],
    ["wild", 0, 0, "", ["thing:1", "1", 2]],
  ]) {
    expect(() => world.cache.apply(cache, { paths: [good, bad] })).toThrow();
  }
  expect(cache.paths).toEqual([]);
});
