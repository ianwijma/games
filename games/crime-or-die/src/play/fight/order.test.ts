/**
 * All that one blow, one shot or one flame does, in one list with everything in it: what comes first, and that the second of two gets it too. The
 * other tests here ask for one kind of thing at a time, so they do not see that a window breaks a moment too late, or that a friend burns before
 * somebody who does not play.
 *
 * The list is that of the town on paper: `testfight.ts`.
 */
import { expect, test } from "vitest";
import { type ArmId, numberOfArm } from "../../people/arms";
import { paperFighter } from "../testfight";

type On = ReturnType<typeof paperFighter>;
/** One blow or shot of this, the way they look. All that came of it: what, and who or what it was about when that has a name. */
const does = (on: On, id: ArmId) => {
  on.holds(id);
  const { hero } = on;
  const dir = Math.atan2(hero.dy, hero.dx);
  Object.assign(on.fight, { blow: { t: 1, dir, side: 1, landed: false }, rests: 1 });
  on.heard();
  on.step();
  return on.heard();
};
/** In short: `punch left`. */
const brief = (all: ReturnType<On["heard"]>) =>
  all.map(([what, who]) => (typeof who === "string" ? `${what} ${who}` : what));
/** Before the window of a shop: in it, or on the street. They look through it. */
const atWindow = (on: On, plan: Parameters<On["shop"]>[0], b: number) => {
  const shop = on.shop(plan, { a: 10, b: 6, looks: b < 0 });
  const [x, y] = shop.toMap(10, b);
  const [dx, dy] = shop.wayOnMap(0, b < 0 ? 1 : -1);
  Object.assign(on.hero, { x, y, dx, dy });
  return shop;
};

test("a shotgun on somebody, and on the helicopter behind them: who stands on the street first", () => {
  const on = paperFighter();
  on.helicopters.flying = { x: 8, y: 0, h: 30, falls: null };
  on.walker("w", 3, 0.45);
  expect(brief(does(on, "shotgun"))).toEqual([...["because w", "punch w", "hit", "bang", "booms"]]);
});

test("a shotgun on two cars: each gets its own bullets, who sits in them first", () => {
  const on = paperFighter();
  for (const [name, y] of [
    ["left", -1.05],
    ["right", 1.05],
  ] as const) {
    on.car(name, 5, y, { long: 2, wide: 2 });
  }
  const all = does(on, "shotgun");
  // One of the seven goes between them.
  expect(brief(all)).toEqual([
    ...Array(6).fill("ping"),
    ...["shootsInto left", "shootsInto right", "dent left", "dent right", "bang", "booms"],
  ]);
  const many = all.flatMap(([what, , lines]) =>
    what === "shootsInto" ? [(lines as unknown[]).length] : [],
  );
  expect([many.reduce((a, b) => a + b, 0), Math.min(...many) > 1]).toEqual([6, true]);
  // As much as the bullets that it got.
  const much = all.flatMap(([what, , n]) => (what === "dent" ? [n] : []));
  expect(much).toEqual(many.map((n) => n * 5));
});

test("all bullets in one friend are one blow, seven times as hard, and it pushes the way of the first of them", () => {
  const on = paperFighter();
  on.friend("ann", 2, 0);
  const all = does(on, "shotgun");
  expect(brief(all)).toEqual(["strike ann", "flash shout", "bang", "booms"]);
  const way = on.fight.traces[0]?.dir ?? 9;
  const push = [Math.cos(way), Math.sin(way)].map((n) => expect.closeTo(n * 5, 6));
  expect(all[0]?.slice(2)).toEqual([63, ...push]);
});

test("fists on two cars: the first of the list that they reach, and not the closest", () => {
  const on = paperFighter();
  on.car("first", 2, 0, { long: 4, wide: 2 });
  on.car("closest", 1, 0, { long: 4, wide: 2 });
  expect(brief(does(on, "fists"))).toEqual(["dent first", "noise bump"]);
});

test("a bat on two friends and somebody who does not play: that one first, and then the closest friend", () => {
  const on = paperFighter();
  on.friend("bob", 1.2, 0);
  on.friend("ann", 1, 0);
  on.walker("w", 1.3, 0);
  expect(brief(does(on, "bat"))).toEqual([
    ...["because w", "punch w", "strike ann", "flash shout", "strike bob", "flash shout"],
    "noise whack",
  ]);
});

test("a flame on all there is: who does not play, friends, the bang, trees, and then a car", () => {
  const on = paperFighter();
  on.walker("w", 5, 0.8);
  on.friend("bob", 5, -0.8);
  on.friend("ann", 4, -0.8);
  for (const [name, x] of [
    ["tree 2", 5],
    ["tree 1", 4],
  ] as const) {
    on.kerb(name, on.near, "tree", x, 1.1);
  }
  on.car("c", 6, 0, { long: 1, wide: 1 });
  expect(brief(does(on, "flamer"))).toEqual([
    ...["torch w", "scald ann", "scald bob", "bang", "booms", "oil?"],
    ...["lights tree 1", "lights tree 2", "dent c"],
  ]);
});

test("friendly fire is asked at every blow, and so is what they hit with", () => {
  const on = paperFighter();
  on.friend("ann", 1, 0);
  expect(brief(does(on, "fists"))).toContain("strike ann");
  Object.assign(on.town, { friendlyFire: false });
  expect(brief(does(on, "fists"))).toEqual(["cracks"]);
  Object.assign(on.town, { friendlyFire: true });
  expect(brief(does(on, "fists"))).toContain("strike ann");
  on.me.friends = [];
  const w = on.walker("w", 1, 0);
  const why = (id: ArmId) => {
    const [because] = does(on, id);
    w.state = "walk";
    return because?.[2];
  };
  expect([why("fists"), why("bat"), why("fists"), why("sniper")]).toEqual([
    ...["blow", "swing", "blow", "shot"],
  ]);
  expect(on.fight.armed).toBe(numberOfArm("sniper"));
});

test("into a shop from the street: the second of its people burns too, and when both are there the closest first", () => {
  const plays = (spots: readonly (readonly [number, number])[]) => {
    const on = paperFighter();
    const shop = atWindow(on, { guests: 2 }, -2);
    for (const [k, [a, b]] of spots.entries()) {
      Object.assign(shop.people[k] as object, { a, b, down: 0 });
    }
    const all = does(on, "flamer");
    return all.flatMap(([what, , n]) => (what === "brawl" ? [n] : []));
  };
  expect(
    plays([
      [80, 14],
      [10.5, 3],
    ]),
  ).toEqual([1]);
  expect(
    plays([
      [10.5, 4],
      [9.5, 3],
    ]),
  ).toEqual([1, 0]);
});

test("through two windows in one line both break, the first one first", () => {
  const on = paperFighter();
  const inner = { a0: 0.3, a1: 19, b0: 4, b1: 4.3, glass: "1" };
  const shop = atWindow(on, { walls: [inner] }, -3);
  const all = does(on, "sniper");
  const deep = all.flatMap(([what, x, y]) =>
    what === "cracks" ? [shop.toRoom(x as number, y as number).b] : [],
  );
  expect(deep).toEqual([expect.closeTo(0, 6), expect.closeTo(4, 6)]);
  expect(brief(all).filter((one) => one.startsWith("tearDown"))).toHaveLength(2);
});

test("a shotgun out of a window: the first bullet breaks it, and the others find it open", () => {
  const on = paperFighter();
  const shop = atWindow(on, {}, 6);
  on.walker("w", ...shop.toMap(10, -2));
  const all = brief(does(on, "shotgun"));
  const [glass] = all.filter((one) => one.startsWith("tearDown"));
  expect(all).toEqual([
    ...["cracks", glass, "panic", "because w", "punch w"],
    ...["bang", "booms", "panic", "loud me", "offends shop"],
  ]);
});

test("a flame out of a window: that breaks before who walks there burns", () => {
  const on = paperFighter();
  const shop = atWindow(on, {}, 3);
  on.walker("w", ...shop.toMap(10, -2));
  const all = brief(does(on, "flamer"));
  const [glass] = all.filter((one) => one.startsWith("tearDown"));
  expect(all).toEqual([
    ...["cracks", glass, "panic", "torch w"],
    ...["bang", "booms", "panic", "loud me", "offends shop"],
  ]);
});
