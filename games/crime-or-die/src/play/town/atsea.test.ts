/**
 * What is in `piers.ts`, on the town alone: whether what somebody stands on is still there, a boat that is tied to nothing any more, and
 * somebody who drives through a food cart. The sea is made by hand: see `testsea.ts`. How a pier breaks is in `features/rafts/rules.test.ts`.
 */
import { expect, test, vi } from "vitest";
import type { Cart } from "../../shops/carts";
import { at, guest, start } from "./testsea";

vi.setConfig({ testTimeout: 60_000 });

test("somebody can stand on a ship and on a part of a pier, for as long as those are there", () => {
  const { town, rafts, floats } = start();
  const ship = {} as never;
  vi.spyOn(town.systems.ships, "decks", "get").mockReturnValue([{} as never, ship]);
  const [first, raft] = [floats(1, 2), floats(5, 10)];
  expect([ship, first, raft].map((on) => town.isAfloat(on))).toEqual([true, true, true]);
  rafts.drop(raft);
  expect([town.isAfloat(raft), town.isAfloat({} as never)]).toEqual([false, false]);
});

test("a boat that slips is nobody's any more, and all others stay tied up", () => {
  const { town, boat } = start();
  const tied = { x: 1, y: 2, rope: 0 };
  const [own, next] = [boat(5, 5, { moor: tied }), boat(9, 9, { moor: tied })];
  const [a, b, c] = [guest(), guest(), guest()];
  for (const [who, car] of [
    [a, own],
    [b, next],
    [c, own],
  ] as const) {
    town.systems.boats.moored.set(who, car);
  }
  town.slips(own);
  expect([...town.systems.boats.moored]).toEqual([[b, next]]);
  expect([own.moor, next.moor]).toEqual([null, tied]);
  // One that is on nobody's list, because whoever tied it up has another one by now.
  const first = boat(12, 12, { moor: tied });
  town.slips(first);
  expect([first.moor, [...town.systems.boats.moored]]).toEqual([null, [[b, next]]]);
});

test("somebody drives through a food cart: it pays once, and flies in three sorts of pieces", () => {
  const { town, flow, stands, log, listens } = start();
  const cart = { key: "9:9", ...at(3, 4) } as Cart;
  const { x, y, key } = cart;
  const by = guest();
  for (const name of ["rubble", "show", "flash"]) listens(town, name);
  listens(stands, "smashCart", ((k: string) => flow.carts.smashed.add(k)) as never);
  const breaks = [
    ["smashCart", key, x, y],
    ...["wood", "metal", "bags"].map((made) => [
      ...["show", { kind: "shatter", x, y, h: 0, vx: 5, vy: 6, made }],
    ]),
    ["flash", "shout", x, y],
  ];
  town.trample(cart, 5, 6, by);
  expect(log).toEqual([["rubble", by, "cart", 40, x, y], ...breaks]);
  log.length = 0;
  town.trample(cart, 5, 6, by);
  expect(log).toEqual(breaks);
  flow.carts.smashed.delete(key);
  log.length = 0;
  town.trample(cart, 5, 6);
  expect(log[0]).toEqual(["rubble", null, "cart", 40, x, y]);
  flow.carts.smashed.delete(key);
});
