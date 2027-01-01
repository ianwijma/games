/**
 * A bottle against the front of a shop, on the town alone: when it goes in through a window, and where it burns then. Everything stands right
 * before or right behind the point where it begins to count.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import type { Nearby } from "../../play/nearby";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { shopId } from "../../shops/company";
import type { Piece } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, HERE);

const PANE = { a0: 2, a1: 4, b0: 0, b1: 0.2 };
/** Shops of ten by twelve, turned like that, with that glass. The spot is in the measures of the first. */
function shops(turn: number, all: { key: string; pieces?: object[]; open?: boolean }[]) {
  vi.restoreAllMocks();
  const { town, me } = TOWN;
  town.stands.taken.clear();
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
  const units = all.map(({ key }) => ({ key, ...HERE, ux, uy, wide: 10, deep: 12 }) as Unit);
  const of = (u: Unit) => all[units.indexOf(u)];
  vi.spyOn(town, "nearTo").mockReturnValue({ doors: units } as unknown as Nearby);
  vi.spyOn(town.stands, "isOpen").mockImplementation((u) => Boolean(of(u)?.open));
  vi.spyOn(town.stands, "roomIn").mockImplementation((u) => {
    const { key, pieces = [{}] } = of(u) ?? { key: "" };
    const pane = { key: `glass:${key}`, ...PANE, pane: PANE, outer: true };
    return { pieces: pieces.map((p) => ({ ...pane, ...p })) as Piece[], room: null as never };
  });
  const torn = vi.spyOn(town, "tearDown").mockImplementation(() => {});
  const catches = vi.spyOn(town.systems.fire.spread, "catches").mockImplementation(() => {});
  const throws = (a: number, b: number, h = 0) => {
    torn.mockClear();
    catches.mockClear();
    const [x, y] = onMapOf(units[0] as Unit, a, b);
    town.systems.glass.throughWindow(x, y, h, me);
    return torn.mock.calls.map(([key]) => key);
  };
  /** Where in there it burns. */
  const burns = () =>
    catches.mock.calls.map(([x, y]) => {
      const [dx, dy] = [x - HERE.x, y - HERE.y];
      return [dx * ux + dy * uy, dy * ux - dx * uy];
    });
  return { town, me, torn, catches, throws, burns, units };
}
const near = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));

test("a bottle breaks the window it hits, and burns a step further in", () => {
  for (const turn of [0.6, 2.2, -1.9]) {
    const { town, me, torn, catches, throws, units, burns } = shops(turn, [{ key: "a" }]);
    const [u] = units as [Unit];
    expect(throws(3, -0.3, 0.9)).toEqual(["glass:a"]);
    // The middle of the pane, and not where the bottle was.
    const [x, y] = onMapOf(u, 3, 0.1);
    expect(torn.mock.calls).toEqual([["glass:a", ...near(x, y), 0, 0, "glass", me]]);
    const [ix, iy] = onMapOf(u, 3, 1.2);
    const shop = shopId(hashText("a"));
    expect(catches.mock.calls).toEqual([[...near(ix, iy), 0.9, shop, 6, me]]);
    // When it is broken already it only goes in.
    town.stands.taken.add("glass:a");
    expect([throws(3, -0.3), burns()]).toEqual([[], [near(3, 1.2)]]);
  }
});

test("only right at the glass, on every side of it, and not on another floor", () => {
  const { throws, catches } = shops(0.6, [{ key: "a" }]);
  for (const [a, b, h, many] of [
    [3, -0.55, 0, 1],
    [3, -0.65, 0, 0],
    [3, 0.75, 0, 1],
    [3, 0.85, 0, 0],
    [1.45, 0.1, 0, 1],
    [1.35, 0.1, 0, 0],
    [4.55, 0.1, 0, 1],
    [4.65, 0.1, 0, 0],
    // Past a corner of it both ways count together.
    [1.6, -0.4, 0, 1],
    [1.5, -0.4, 0, 0],
    [3, 0, 0.95, 1],
    [3, 0, 1.05, 0],
    [3, 0, -0.95, 1],
    [3, 0, -1.05, 0],
  ] as const) {
    expect([a, b, h, throws(a, b, h).length]).toEqual([a, b, h, many]);
    expect(catches).toHaveBeenCalledTimes(many);
  }
});

test("wherever the glass is, the fire stays 1.2 metres from every wall", () => {
  // As big as the shop and more, so any spot is at it.
  const all = { a0: -9, a1: 19, b0: -9, b1: 21 };
  const { throws, burns } = shops(2.2, [{ key: "a", pieces: [all] }]);
  for (const [a, b, spot] of [
    [-0.95, 6, [1.2, 6]],
    [10.95, 6, [8.8, 6]],
    [5, -0.95, [5, 1.2]],
    [5, 12.95, [5, 10.8]],
  ] as const) {
    expect(throws(a, b)).toHaveLength(1);
    expect(burns()).toEqual([near(...spot)]);
  }
  // And more than a metre from the shop it is not at that shop.
  for (const [a, b] of [
    [-1.05, 6],
    [11.05, 6],
    [5, -1.05],
    [5, 13.05],
  ] as const) {
    expect(throws(a, b)).toEqual([]);
  }
});

test("not through a wall, not through glass inside of it, and not into a shop that is open", () => {
  const wall = { key: "wall", pane: undefined };
  const inner = { key: "inner", outer: false };
  const { throws, catches } = shops(0.6, [{ key: "a", pieces: [wall, inner] }]);
  expect(throws(3, 0)).toEqual([]);
  expect(catches).not.toHaveBeenCalled();
  const more = shops(0.6, [
    { key: "a", open: true },
    { key: "b", pieces: [wall] },
    { key: "c", pieces: [wall, inner, {}] },
    { key: "d" },
  ]);
  // The first that has a window there, and no other.
  expect(more.throws(3, 0)).toEqual(["glass:c"]);
  expect(more.catches).toHaveBeenCalledOnce();
  vi.spyOn(more.town, "nearTo").mockReturnValue(null);
  expect(more.throws(3, 0)).toEqual([]);
});
