/** Who stands behind a window that breaks: how hard they are cut, which way they are pushed, and who did it. See `rules.test.ts`. */
import { expect, test, vi } from "vitest";
import { hash, unit } from "../../map/num";
import type { Guest } from "../../play/guest";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import type { Walker } from "../../traffic/walker";
import {
  AIR,
  BACK,
  type Body,
  FRONT,
  INTO,
  LEFT,
  NOW,
  near6,
  pane,
  paneTown,
  piece,
  RIGHT,
  TURNS,
} from "./testpanes";

vi.setConfig({ testTimeout: 60_000 });

const { start } = paneTown();
type Start = ReturnType<typeof start>;

// --- Who stands behind it ---

/** Somebody who plays, at that spot in a shop. */
function player({ idOf }: Start, u: Unit, a: number, b: number, shop = idOf(u)) {
  const [x, y] = onMapOf(u, a, b);
  const mugged = vi.fn();
  return { guest: { shop, hero: { x, y }, mugged } as unknown as Guest, mugged };
}
/** Of the 100 that somebody can take: what the glass of an explosion of 8 does right behind the window. */
const MOST = 120 * (0.7 + 8 / 40);
/** How the glass pushed the one who was cut first. */
const pushed = ({ cut, wayIn }: Pick<Start, "cut" | "wayIn">) => {
  const [, , , blow] = cut.mock.calls[0] ?? [];
  return wayIn(blow?.vx ?? 0, blow?.vy ?? 0);
};
/** Some are lucky. */
const luck = (id: number, n: number) => 0.75 + 0.5 * unit(hash(id, n, 3, 19));

test("who stands behind a window is cut, less when they are further in, and pushed away from it", () => {
  for (const turn of TURNS) {
    const { shop, bang, lives, cut, me, idOf, wayIn } = start(turn);
    const u = shop("a");
    const id = idOf(u);
    lives(u, { a: 3.5, b: 0.9 }, { a: 3.5, b: 1.7 });
    bang(u, 3.5, -2);
    expect(cut).toHaveBeenCalledTimes(2);
    for (const [n, part] of [
      [0, 0.75],
      [1, 0.5],
    ] as const) {
      const [place, who, much, blow, by] = cut.mock.calls[n] ?? [];
      expect([place?.id, who, by]).toEqual([id, n, me]);
      expect(blow).toMatchObject({ hurts: true, burns: false });
      expect(much).toBeCloseTo(MOST * part * luck(id, n), 6);
      const way = wayIn(blow?.vx ?? 0, blow?.vy ?? 0);
      expect(way).toEqual(near6(0, 1.5 + (4 * MOST * part) / 150));
    }
  }
});

test("only who is right behind it: not before it, not past where the glass comes, and not beside it", () => {
  // The glass flies 3.2 metres from 0.1, and is 3 metres wide. Further in it spreads: 0.3 for every metre.
  for (const [a, b, isCut] of [
    [3.5, -0.25, true],
    [3.5, -0.35, false],
    [3.5, 2.6, true],
    [3.5, 3.35, false],
    [1.75, 0.1, true],
    [1.65, 0.1, false],
    [5.25, 0.1, true],
    [5.35, 0.1, false],
    [5.55, 1.1, true],
    [5.65, 1.1, false],
    [1.45, 1.1, true],
    [1.35, 1.1, false],
  ] as const) {
    const all = start();
    const u = all.shop("a");
    const { guest, mugged } = player(all, u, a, b);
    all.town.guests.push(guest);
    all.bang(u, 3.5, -2);
    expect([a, b, mugged.mock.calls.length]).toEqual([a, b, isCut ? 1 : 0]);
  }
});

test("right at the glass it is as bad as it gets, also a bit before it", () => {
  const all = start();
  const u = all.shop("a");
  const [there, before] = [player(all, u, 3.5, 0.1), player(all, u, 3.5, -0.2)];
  all.town.guests.push(there.guest, before.guest);
  // So small that it stays under the most that it can do to them.
  all.bang(u, 3.5, -1, 2);
  const much = (120 * (0.7 + 2 / 40)) / 2;
  for (const { mugged } of [there, before]) expect(mugged.mock.calls[0]?.[0]).toBeCloseTo(much, 6);
});

test("through the window of a side wall it cuts who stands behind that one", () => {
  for (const [at, [a, b], [pa, pb], way] of [
    [LEFT, [-2, 4.5], [1.7, 4.5], [1, 0]],
    [RIGHT, [12, 4.5], [8.3, 4.5], [-1, 0]],
    [BACK, [3.5, 14], [3.5, 10.3], [0, -1]],
  ] as const) {
    const { shop, bang, lives, cut, wayIn } = start(2.2);
    const u = shop("a", { pieces: [pane("one", at)] });
    // The second one stands beside where it comes in: half of the pane, 0.3, and 0.3 for each of the 1.6 metres.
    const off = 1.5 + 0.3 + 0.48;
    const beside = (by: number) => (way[0] === 0 ? { a: pa + by, b: pb } : { a: pa, b: pb + by });
    lives(u, beside(0), beside(off + 0.05), beside(off - 0.05), beside(-off + 0.05));
    bang(u, a, b);
    expect(cut.mock.calls.map(([, n]) => n)).toEqual([0, 2, 3]);
    const push = 1.5 + (4 * MOST) / 2 / 150;
    expect(pushed({ cut, wayIn })).toEqual(near6(way[0] * push, way[1] * push));
  }
});

test("the glass of two windows adds up, and pushes the way of both, but never harder than 5.5", () => {
  const { shop, bang, lives, cut, idOf, wayIn } = start(-1.9);
  const pieces = [pane("front", [0.5, 2.5, 0, 0.2]), pane("left", [0, 0.2, 0.5, 2.5])];
  const u = shop("a", { pieces, wide: 12 });
  lives(u, { a: 3, b: 3 });
  // As far from both, so what they do is the same.
  bang(u, -2, -2, 40);
  expect(cut).toHaveBeenCalledOnce();
  const [, , much = 0] = cut.mock.calls[0] ?? [];
  const [va, vb] = pushed({ cut, wayIn });
  expect(Math.hypot(va, vb)).toBeCloseTo(5.5, 6);
  expect(va).toBeCloseTo(vb, 6);
  // More than one window does at its worst.
  expect(much / luck(idOf(u), 0)).toBeGreaterThan(120 * (0.7 + 40 / 40));
});

test("glass that does not come that far takes nothing off what another window does", () => {
  const all = start();
  const { shop, bang, stands, town } = all;
  // The second one has hardly any room before the wall, so its glass comes one metre far.
  const second = pane("in", [8.8, 9, 1, 3], { outer: false });
  const u = shop("a", { pieces: [pane("front", [5.5, 8.5, 0, 0.2]), second] });
  stands.taken.add("front:a");
  const { guest, mugged } = player(all, u, 9.6, 3.2);
  town.guests.push(guest);
  bang(u, 7, -2, 12);
  expect(mugged.mock.calls[0]?.[0]).toBeCloseTo(60 * (1 - 3.1 / 4.85), 6);
});

test("a wall in between keeps it off, as long as it stands. Glass and a shelf do not", () => {
  const wall = piece("wall:in", [0, 10, 1, 1.2], { outer: false });
  for (const [what, between, isGone, isCut] of [
    ["a wall", wall, false, false],
    ["one that is gone", wall, true, true],
    ["glass", pane("in", [0, 10, 1, 1.2], { outer: false }), false, true],
    ["a shelf", { ...wall, wall: false }, false, true],
    ["one beside them", piece("wall:in", [3.7, 10, 1, 1.2]), false, true],
    ["one behind them", piece("wall:in", [0, 10, 1.8, 2]), false, true],
    // The glass begins 0.4 further in.
    ["one right at the window", piece("wall:in", [0, 10, 0.25, 0.45]), false, true],
    ["one a bit further", piece("wall:in", [0, 10, 0.45, 0.55]), false, false],
    ["the end of one", piece("wall:in", [3.45, 3.55, 0.8, 1.4]), false, false],
  ] as const) {
    const { shop, bang, lives, cut, stands } = start();
    const u = shop("a", { pieces: [pane("front", FRONT), between] });
    if (isGone) stands.taken.add(between.key);
    lives(u, { a: 3.5, b: 1.6 });
    bang(u, 3.5, -2);
    expect([what, cut.mock.calls.length]).toEqual([what, isCut ? 1 : 0]);
  }
});

test("a wall beside the way of the glass of a side window is not in between either", () => {
  for (const [at, isCut] of [
    [[1, 1.2, 0, 12], false],
    [[1, 1.2, 4.7, 12], true],
    // Here too it begins 0.4 further in.
    [[0.25, 0.45, 0, 12], true],
    [[0.45, 0.55, 0, 12], false],
  ] as const) {
    const { shop, bang, lives, cut } = start();
    const u = shop("a", { pieces: [pane("left", LEFT), piece("wall:in", at, { outer: false })] });
    lives(u, { a: 1.6, b: 4.5 });
    bang(u, -2, 4.5);
    expect(cut).toHaveBeenCalledTimes(isCut ? 1 : 0);
  }
});

test("who lies there, is at home or was knocked out before feels nothing, and others keep their number", () => {
  const { shop, bang, town, lives, cut, idOf } = start();
  const u = shop("a");
  const at = { a: 3.5, b: 0.9 };
  const [away, here] = [false, true].map((isHere) => ({ ...at, duty: { here: isHere } }));
  lives(u, { ...at, down: 0.1 }, away as Body, at, here as Body, at);
  const id = idOf(u);
  const floored = { bruises: 0, struck: 0, paid: 0, floored: 0 };
  town.brawls.set(`${id}:2`, { ...floored, until: NOW + 1 });
  town.brawls.set(`${id}:4`, { ...floored, until: NOW - 1 });
  bang(u, 3.5, -2);
  expect(cut.mock.calls.map(([, n]) => n)).toEqual([3, 4]);
});

test("less than 15 they do not feel, and for people in a shop their luck counts in that", () => {
  const all = start();
  const { shop, bang, town, lives, cut, punch, flow, idOf } = all;
  const u = shop("a");
  const id = idOf(u);
  /** As far in as where it does so much. */
  const where = (much: number) => 0.1 + INTO * (1 - much / MOST);
  const people = [0, 1, 2, 3].flatMap((k) => {
    const own = [2 * k, 2 * k + 1].map((n) => luck(id, n));
    return [
      { a: 3.5, b: where(15.1 / (own[0] as number)) },
      { a: 3.5, b: where(14.9 / (own[1] as number)) },
    ];
  });
  lives(u, ...people);
  const walkers = [15.1, 14.9].map((much) => passer(all, u, 3.5, where(much)));
  const players = [15.1, 14.9].map((much) => player(all, u, 3.5, where(much)));
  flow.people.walkers.push(...walkers);
  town.guests.push(...players.map((p) => p.guest));
  bang(u, 3.5, -2);
  expect(cut.mock.calls.map(([, n]) => n)).toEqual([0, 2, 4, 6]);
  expect(punch.mock.calls.map(([w]) => walkers.indexOf(w))).toEqual([0]);
  expect(players.map(({ mugged }) => mugged.mock.calls.length)).toEqual([1, 0]);
});

/** Somebody from the street who is in that shop, such as an officer. */
function passer({ idOf }: Start, u: Unit, a: number, b: number, id = idOf(u)): Walker {
  const [x, y] = onMapOf(u, a, b);
  return { x, y, indoors: id === 0 ? undefined : { id, level: 0 } } as unknown as Walker;
}

test("who came in from the street is cut without luck, and nobody in another shop or on the street", () => {
  const all = start(2.2);
  const { shop, bang, flow, punch, me, wayIn, idOf } = all;
  const u = shop("a");
  const two = [passer(all, u, 3.5, 1.7), passer(all, u, 3.5, 1.7)];
  flow.people.walkers.push(
    ...[passer(all, u, 3.5, 1.7, 0), ...two, passer(all, u, 3.5, 1.7, idOf(u) + 1)],
  );
  bang(u, 3.5, -2);
  expect(punch.mock.calls.map(([w]) => w)).toEqual(two);
  const [, much, vx, vy, by, hurts] = punch.mock.calls[0] ?? [];
  expect([much, by, hurts]).toEqual([expect.closeTo(MOST / 2, 6), me, true]);
  expect(wayIn(vx as number, vy as number)).toEqual(near6(0, 1.5 + (4 * MOST) / 2 / 150));
});

test("who plays takes half of it and at most 60, in that shop only, and not who stands before it", () => {
  const all = start(2.2);
  const { shop, bang, town, wayIn, idOf } = all;
  const u = shop("a");
  const [far, close] = [player(all, u, 3.5, 1.7), player(all, u, 3.5, 0.2)];
  const [out, other] = [player(all, u, 3.5, 1.7, 0), player(all, u, 3.5, 1.7, idOf(u) + 1)];
  town.guests.push(...[out, far, other, close].map((p) => p.guest));
  bang(u, 3.5, -2, 8);
  const [much, vx, vy, how] = far.mugged.mock.calls[0] ?? [];
  expect([much, how]).toEqual([expect.closeTo(MOST / 4, 6), "blast"]);
  expect(wayIn(vx, vy)).toEqual(near6(0, 1.5 + (4 * MOST) / 2 / 150));
  expect(close.mugged.mock.calls[0]?.[0]).toBeCloseTo((MOST / 2) * (1 - 0.1 / INTO), 6);
  expect([out, other].map((p) => p.mugged.mock.calls.length)).toEqual([0, 0]);
  town.stands.taken.clear();
  bang(u, 3.5, -2, 40);
  expect(close.mugged.mock.calls[1]?.[0]).toBe(60);
});

test("without friendly fire it only hurts who did it, but a car that explodes hurts everybody", () => {
  for (const [friendly, car, both] of [
    [true, false, true],
    [false, false, false],
    [false, true, true],
  ] as const) {
    const all = start();
    const { shop, bang, town } = all;
    const u = shop("a");
    town.friendlyFire = friendly;
    const [own, friend] = [player(all, u, 3.5, 1), player(all, u, 3.5, 1)];
    town.guests.push(own.guest, friend.guest);
    bang(u, 3.5, -2, 8, own.guest, car);
    expect(own.mugged).toHaveBeenCalledOnce();
    expect(friend.mugged).toHaveBeenCalledTimes(both ? 1 : 0);
  }
  // A bang that says nothing about a car was a weapon.
  const all = start();
  const u = all.shop("a");
  all.town.friendlyFire = false;
  const { guest, mugged } = player(all, u, 3.5, 1);
  all.town.guests.push(guest);
  const [x, y] = onMapOf(u, 3.5, -2);
  all.glass.blast(x, y, 0, 8, all.me);
  expect(mugged).not.toHaveBeenCalled();
});

test("without friendly fire a blast of nobody hurts who plays all the same, and so does one of the army", () => {
  const army = { name: "army", police: true } as unknown as Guest;
  for (const [by, hurts] of [
    [null, true],
    [army, true],
    [{ name: "ann" } as unknown as Guest, false],
  ] as const) {
    const all = start();
    const u = all.shop("a");
    all.town.friendlyFire = false;
    const { guest, mugged } = player(all, u, 3.5, 1);
    all.town.guests.push(guest);
    all.bang(u, 3.5, -2, 8, by);
    expect(mugged).toHaveBeenCalledTimes(hurts ? 1 : 0);
  }
});

test("two shops that stand another way: the glass of each flies into its own, and pushes that way", () => {
  for (const turn of TURNS) {
    const all = start(turn);
    const { shop, bang, lives, torn, cut, wayIn, spotIn, idOf } = all;
    const u = shop("a");
    // On the other side of the crossing: as straight before its window as before that of the first, and a metre further away.
    const own = { ux: Math.cos(turn + 2.4), uy: Math.sin(turn + 2.4) };
    const [x, y] = onMapOf(u, 3.5, -2);
    const at = { x: x - 3.5 * own.ux - 3 * own.uy, y: y - 3.5 * own.uy + 3 * own.ux };
    const v = shop("b", { turn: turn + 2.4, at });
    expect(spotIn(v, x, y)).toEqual(near6(3.5, -3));
    for (const one of [u, v]) lives(one, { a: 3.5, b: 1 });
    bang(u, 3.5, -2, 12);
    expect(torn.mock.calls.map(([key]) => key)).toEqual(["glass:a:f", "glass:b:f"]);
    expect(cut.mock.calls.map(([place]) => place.id)).toEqual([idOf(u), idOf(v)]);
    // 9 metres of reach: with 7 left it flies 4.85, and with 6 left 4.3.
    for (const [k, one, into] of [
      [0, u, 4.85],
      [1, v, 4.3],
    ] as const) {
      const [, , , vx = 0, vy = 0] = torn.mock.calls[k] ?? [];
      expect(wayIn(vx, vy, one)).toEqual(near6(0, into / AIR));
      const [, , , blow] = cut.mock.calls[k] ?? [];
      const much = 120 * (0.7 + 12 / 40) * (1 - 0.9 / into);
      expect(wayIn(blow?.vx ?? 0, blow?.vy ?? 0, one)).toEqual(near6(0, 1.5 + (4 * much) / 150));
    }
  }
});

test("every explosion is of who caused that one, and not of who caused the last", () => {
  const all = start();
  const { shop, bang, lives, torn, cut, rubble } = all;
  const row = (key: string) =>
    Array.from({ length: 12 }, (_, k) => pane(`${key}:${k}`, [k / 2 + 1, k / 2 + 1.4, 0, 0.2]));
  const guests = ["ann", "bob"].map((name) => ({ name }) as unknown as Guest);
  for (const [k, by] of [...guests, null].entries()) {
    for (const spy of [torn, cut, rubble]) spy.mockClear();
    const u = shop(`${k}`, { pieces: row(`${k}`), along: 40 * k });
    lives(u, { a: 3.5, b: 0.6 });
    bang(u, 3.5, -1, 12, by);
    expect(torn.mock.calls.map((o) => o[6])).toEqual(Array(10).fill(by));
    expect(rubble.mock.calls.map(([who]) => who)).toEqual([by, by]);
    expect(cut.mock.calls.map((o) => o[4])).toEqual([by]);
  }
});

test("two shops at once: each has its own people, its own glass and its own depth", () => {
  const all = start(-1.9);
  const { shop, bang, town, lives, cut, gone, idOf } = all;
  const [u, v] = [shop("a", { pieces: [pane("a", [6, 9, 0, 0.2])] }), shop("b", { along: 10 })];
  const [ann, bob] = [player(all, u, 7.5, 1), player(all, v, 3.5, 1)];
  // What is behind the window of one is not behind that of the other, also not in the measures of that one.
  for (const one of [u, v]) lives(one, { a: 7.5, b: 1 }, { a: 3.5, b: 1 });
  town.guests.push(ann.guest, bob.guest);
  bang(u, 8, -1, 12);
  expect(cut.mock.calls.map(([place, n]) => [place.id, n])).toEqual([
    [idOf(u), 0],
    [idOf(v), 1],
  ]);
  for (const { mugged } of [ann, bob]) expect(mugged).toHaveBeenCalledOnce();
  // 9 metres of reach. One is a metre away, the other 4.1 along and 1 before it.
  expect(gone.map(([key]) => key)).toEqual(["blown:a:5", "blown:b:4"]);
});

test("a second explosion in the same step only has what the first one left", () => {
  const { shop, bang, lives, cut, torn } = start();
  const u = shop("a", { pieces: [pane("left", [1, 3, 0, 0.2]), pane("right", [7, 9, 0, 0.2])] });
  lives(u, { a: 2, b: 0.6 }, { a: 8, b: 0.6 });
  bang(u, 2, -1, 4);
  expect([torn.mock.calls.map(([key]) => key), cut.mock.calls.map(([, n]) => n)]).toEqual([
    ["glass:left"],
    [0],
  ]);
  bang(u, 5, -1, 12);
  // Through a window that was out already no glass comes any more.
  expect([torn.mock.calls.map(([key]) => key), cut.mock.calls.map(([, n]) => n)]).toEqual([
    ["glass:left", "glass:right"],
    [0, 1],
  ]);
  bang(u, 5, -1, 12);
  expect([torn.mock.calls.length, cut.mock.calls.length]).toEqual([2, 2]);
});
