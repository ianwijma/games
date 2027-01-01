/**
 * A blow, a bullet or a car at a shop window, on paper: which windows break, in which of the shops round who plays, and who gets scared of
 * it. With a real street, a real mall and a friend who looks on: `room/glass.test.ts`.
 */
import { expect, test, vi } from "vitest";
import type { Indoors } from "../../play/indoors";
import type { Inside } from "../../shops/inside";
import { paneKey, panesNear } from "../../shops/inside/breaks";
import type { Point, Side } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import { cracks } from "./player";

/** In the front: a window of three metres, a wall, and a window of two. And one in the wall on the left. */
const WALLS: Side[] = [
  { a0: 1, a1: 4, b0: 0, b1: 0.2, glass: "f0" },
  { a0: 4, a1: 6, b0: 0, b1: 0.2 },
  { a0: 6, a1: 8, b0: 0, b1: 0.2, glass: "f1" },
  { a0: 0, a1: 0.2, b0: 2, b1: 5, glass: "l0" },
];

function start() {
  const taken = new Set<string>();
  /** Everything in the order in which it happens. */
  const log: string[] = [];
  const tearDown = vi.fn((key: string, ..._how: unknown[]) => {
    log.push(key);
    taken.add(key);
  });
  const shops = new Map<string, Inside>();
  /** A shop at a slant. What of it is a window, and which are close, the game itself works out. */
  const shop = (key: string, x: number, isMall = false) => {
    const unit = { key, x, y: 7, ux: 0.6, uy: -0.8, ...(isMall && { mall: {} }) } as Unit;
    const panic = vi.fn((..._all: unknown[]) => void log.push(`panic in ${key}`));
    const own = {
      ...{ unit, taken, panic, room: { walls: WALLS } },
      toRoom: (mx: number, my: number) => inUnit(unit, mx, my),
      toMap: (a: number, b: number) => onMapOf(unit, a, b),
      paneKey: (w: Side): string => paneKey(own as unknown as Inside, w),
      panesNear: (p: Point, reach: number) => panesNear(own as unknown as Inside, p, reach),
    };
    shops.set(key, own as unknown as Inside);
    return { own: own as unknown as Inside, panic, unit };
  };
  const foeIn = vi.fn((place: Inside) => ({ of: place.unit.key }));
  const me = {
    ...{ hall: null, inside: null, holes: { hole: null }, shops, foeIn, town: { tearDown } },
  } as unknown as {
    hall: object | null;
    inside: Inside | null;
    holes: { hole: Inside | null };
  };
  /** Something hits that spot, in the measures of that shop. */
  const hits = (u: Unit, a: number, b: number, reach: number) => {
    log.length = 0;
    const [x, y] = onMapOf(u, a, b);
    return cracks(me as unknown as Indoors, x, y, reach, 3, 4);
  };
  return { me, shop, hits, tearDown, foeIn, log, taken };
}
const near6 = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));

test("it breaks where it was hit, the glass flies on, and the shop is scared of that spot", () => {
  const { shop, hits, tearDown, log } = start();
  const { unit, panic } = shop("a", 30);
  expect(hits(unit, 3.5, -0.4, 0.5)).toBe(1);
  expect(tearDown.mock.calls).toEqual([
    ["glass:a:f0", ...near6(...onMapOf(unit, 3.5, 0)), 3, 4, "glass"],
  ]);
  // Nobody in there knows who it was.
  expect(panic.mock.calls).toEqual([[{ a: expect.closeTo(3.5, 6), b: 0 }, "blow", null, "runs"]]);
  expect(log).toEqual(["glass:a:f0", "panic in a"]);
  // It is gone now, and the wall beside it is no window.
  expect([hits(unit, 3.5, -0.4, 0.5), hits(unit, 5, -0.4, 0.5)]).toEqual([0, 0]);
});

test("every window within reach, and no other, each counted", () => {
  for (const [reach, names] of [
    [0.9, []],
    [1.1, ["glass:a:f0", "glass:a:f1"]],
    [5.2, ["glass:a:f0", "glass:a:f1", "glass:a:l0"]],
  ] as const) {
    const { shop, hits, tearDown } = start();
    const { unit, panic } = shop("a", 30);
    expect(hits(unit, 5, 0.1, reach)).toBe(names.length);
    expect(tearDown.mock.calls.map(([key]) => key)).toEqual(names);
    expect(panic).toHaveBeenCalledTimes(names.length);
  }
});

test("whoever is in there with them knows who did it, and in the shop next door nobody does", () => {
  const { me, shop, hits, foeIn } = start();
  const [a, b] = [shop("a", 30), shop("b", 30)];
  me.inside = b.own;
  expect(hits(a.unit, 2, 0.1, 0.5)).toBe(2);
  expect(a.panic.mock.calls[0]?.[2]).toBeNull();
  expect(b.panic.mock.calls[0]?.[2]).toEqual({ of: "b" });
  expect(foeIn.mock.calls).toEqual([[b.own]]);
});

test("of the floors of a mall only the one they are on, or the one they look into", () => {
  const { me, shop, hits, log, taken } = start();
  // All at the same spot, as floors are.
  const [low, high, street] = [shop("low", 30, true), shop("high", 30, true), shop("street", 30)];
  const broken = () => {
    taken.clear();
    hits(low.unit, 2, 0.1, 0.5);
    return log.filter((o) => o.startsWith("glass")).map((o) => o.split(":")[1]);
  };
  expect(broken()).toEqual(["street"]);
  me.inside = high.own;
  expect(broken()).toEqual(["high", "street"]);
  me.inside = low.own;
  expect(broken()).toEqual(["low", "street"]);
  // From the street, through a hole in the wall.
  Object.assign(me, { inside: null, holes: { hole: low.own } });
  expect(broken()).toEqual(["low", "street"]);
  expect(low.panic.mock.lastCall?.[2]).toBeNull();
  expect(street.panic).toHaveBeenCalledTimes(4);
});

test("what happens in a station stays there", () => {
  const { me, shop, hits, tearDown } = start();
  const { unit } = shop("a", 30);
  me.hall = {};
  expect([hits(unit, 2, 0.1, 9), tearDown.mock.calls]).toEqual([0, []]);
});
