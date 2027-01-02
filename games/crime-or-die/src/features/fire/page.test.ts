/**
 * Fire on a page: what somebody sets on fire goes up as a report, and not every tenth of a second again, and the water out of their own
 * engine is only to look at. What the owner's device does with it: `room/hear.test.ts`. What a page hears of fire: `room/pagehears.test.ts`.
 */
import { beforeEach, expect, test } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { withQuays } from "../../map/quays";
import type { Kerb } from "../../play/kerb";
import { HERE, near, pierCity, quiet } from "../../room/testnear";
import { Page } from "../../room/testroom";
import { packNear } from "../../room/wire";
import type { Walker } from "../../traffic/walker";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));
let page: Page;
beforeEach(() => {
  page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet({})).text, "", []);
});
/** All that went up so far. */
const sent = () => page.mirror.controls([60, 40]).r;
const somebody = (id: number) => ({ id, ...near(3, 4), h: 0 }) as unknown as Walker;
const tree = (key: string) => ({ key, what: "tree", ...near(5, 6), h: 0 }) as unknown as Kerb;

test("somebody in the flames burns on this page at once, for as long as the news takes, and goes up once in two seconds", () => {
  const { mirror, me } = page;
  const [one, two] = [somebody(2), somebody(7)];
  mirror.torch(one, 3, 4, me);
  expect([mirror.mess.burns(one), mirror.mess.burns(two)]).toEqual([true, false]);
  mirror.mess.now += 0.59;
  expect(mirror.mess.burns(one)).toBe(true);
  mirror.mess.now += 0.02;
  expect(mirror.mess.burns(one)).toBe(false);
  mirror.now += 1.99;
  mirror.torch(one, 5, 6, me);
  // Not again, and they do not burn by it either: that the owner's device says by now.
  expect(mirror.mess.burns(one)).toBe(false);
  mirror.torch(two, 7, 8, me);
  mirror.now += 0.02;
  mirror.torch(one, 9, 1, me);
  expect(sent()).toEqual([
    ["torch", 2, 3, 4],
    ["torch", 7, 7, 8],
    ["torch", 2, 9, 1],
  ]);
  // Who falls, and when, is not for a page.
  expect(mirror.torched.size).toBe(0);
});

test("a tree goes up once in two seconds too, and does not burn here before there is news of it", () => {
  const { mirror } = page;
  for (const key of ["thing:1", "thing:1", "thing:2"]) mirror.systems.fire.light(tree(key));
  // One of the jungle does not burn, so nobody hears of it.
  mirror.systems.fire.light({ ...tree("thing:3"), stays: true });
  mirror.now += 2.01;
  mirror.systems.fire.light(tree("thing:1"));
  expect(sent()).toEqual([
    ["light", "thing:1"],
    ["light", "thing:2"],
    ["light", "thing:1"],
  ]);
  expect(mirror.systems.fire.all).toEqual([]);
});

test("it remembers sixty of those, and then begins anew", () => {
  const { mirror } = page;
  for (let k = 0; k < 61; k++) expect(mirror.once(k)).toBe(true);
  // All of them are still known.
  expect([mirror.once(0), mirror.once(60)]).toEqual([false, false]);
  // One more, and the first ones are forgotten.
  expect([61, 0, 61].map((k) => mirror.once(k))).toEqual([true, true, false]);
});

test("the end of a flamethrower's flame goes up four times a second at most, wherever it is", () => {
  const { mirror } = page;
  const at = (dx: number) => [near(dx, 0).x, near(dx, 0).y] as const;
  mirror.kindles(...at(1));
  mirror.now += 0.24;
  mirror.kindles(...at(2));
  mirror.now += 0.02;
  mirror.kindles(...at(3));
  mirror.now += 0.2;
  mirror.kindles(...at(4));
  expect(sent()).toEqual([
    ["kindle", ...at(1)],
    ["kindle", ...at(3)],
  ]);
  expect(mirror.systems.fire.spread.all).toEqual([]);
});

test("the water of their own engine is only to look at: it puts nothing out here", () => {
  const { mirror } = page;
  const engine = mirror.free(vehicleOf("fire-engine"), [200, 30, 30], 0.5, HERE.x, HERE.y, 0.6);
  // Six metres before it, in the middle of the water.
  const [x, y] = [HERE.x + Math.cos(0.6) * 6, HERE.y + Math.sin(0.6) * 6];
  const own = {
    x,
    y,
    h: 0,
    since: 0,
    high: 4,
    size: 2,
    left: 30,
    water: 4,
    tree: tree("a"),
    car: null,
  };
  mirror.systems.fire.all.push(own);
  mirror.systems.shells.pools.push({ x, y, h: 0, left: 7, by: null, shop: 0, wide: 2.6 });
  const jet = mirror.systems.fire.spray(engine);
  expect(jet).toEqual(mirror.systems.fire.jetOf(engine));
  expect(Math.hypot(jet.tx - jet.x, jet.ty - jet.y)).toBeCloseTo(19, 6);
  expect([own.water, mirror.systems.shells.pools[0]?.left]).toEqual([4, 7]);
  expect(sent()).toEqual([]);
});

test("hoses are those of the last news, whoever asks", () => {
  const { mirror } = page;
  expect(mirror.systems.fire.hosesFor()).toEqual([]);
  const hoses = [{ line: [near(1, 1), near(2, 2)], spray: near(3, 3) }];
  page.hears(101, 101, packNear(quiet({ hoses })).text, "", []);
  const [hose] = mirror.systems.fire.hosesFor();
  expect(hose?.line).toHaveLength(2);
  expect(hose?.spray?.x).toBeCloseTo(near(3, 3).x, 1);
  // Nothing in the next message: then they are gone.
  page.hears(102, 102, packNear(quiet({})).text, "", []);
  expect(mirror.systems.fire.hosesFor()).toEqual([]);
});

test("where there is news of fire, a bottle that came down there is gone", () => {
  const { mirror } = page;
  const shell = (dx: number) => ({
    ...{ what: "bottle", ...near(dx, 0), h: 0, dir: 0, lies: 0, by: null, far: 0, gone: 0 },
    ...{ shop: 0, over: 0.1 },
  });
  mirror.systems.shells.all.push(...([5, 6.9, 7.3].map(shell) as never[]));
  const asked: unknown[] = [];
  const over = mirror.systems.shells.over.bind(mirror.systems.shells);
  mirror.systems.shells.over = (...all) => {
    asked.push(all.map((v) => Math.round(Number(v) * 10) / 10));
    over(...all);
  };
  const pool = { ...near(5, 0), h: 0, left: 6, wide: 2.6, mine: false };
  page.hears(101, 101, packNear(quiet({ pools: [pool] })).text, "", []);
  const { x, y } = near(5, 0);
  expect(asked).toEqual([[x, y, 2].map((v) => Math.round(v * 10) / 10)]);
});
