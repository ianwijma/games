/**
 * An explosion and the shop windows round it, on the town alone: which of them break and in what order, how far the glass flies and which
 * way, and when a fire on the street goes in through a hole. The shops are made by hand and stand at a slant, so everything is right before
 * or right behind the point where it begins to count. Who is cut by it: `rules-hurt.test.ts`. With real shops, and with others who look on:
 * `street.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { finderOf } from "../../map/finder";
import { hash, unit } from "../../map/num";
import { levelsOf } from "../../shops/floors";
import type { Piece } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { Glass } from "./rules";
import {
  AIR,
  BACK,
  FRONT,
  INTO,
  LEFT,
  near6,
  pane,
  paneTown,
  piece,
  RIGHT,
  TURNS,
} from "./testpanes";

vi.setConfig({ testTimeout: 60_000 });

const { city, TOWN, start } = paneTown();
type Start = ReturnType<typeof start>;

// --- Which windows break ---

test("a window breaks for who did it, in its middle, and the glass flies straight in", () => {
  for (const turn of TURNS) {
    const { shop, bang, torn, flown, rubble, gone, me } = start(turn);
    const u = shop("a");
    bang(u, 3.5, -2);
    const [x, y] = onMapOf(u, 3.5, 0.1);
    const v = INTO / AIR;
    const way = near6(-Math.sin(turn) * v, Math.cos(turn) * v);
    expect(torn.mock.calls).toEqual([["glass:a:f", ...near6(x, y), ...way, "glass", me]]);
    expect(flown(u)).toEqual([{ key: "glass:a:f", at: near6(3.5, 0.1), way: near6(0, v) }]);
    // `tearDown` counts what it pays itself. And so many metres of glass lie in there from now on.
    expect(rubble).not.toHaveBeenCalled();
    expect(gone).toEqual([["blown:a:3", u.x, u.y]]);
  }
});

test("from three quarters of its size on nothing breaks, on no side and past no corner", () => {
  for (const [a, b, size, many] of [
    [3.5, -5.95, 8, 1],
    [3.5, -6.05, 8, 0],
    [3.5, -11.95, 16, 1],
    [3.5, -12.05, 16, 0],
    [-3.9, -0.1, 8, 1],
    [-4.1, -0.1, 8, 0],
    [10.9, -0.1, 8, 1],
    [11.1, -0.1, 8, 0],
    // Past a corner both ways count together: 3.6 and 4.8 is 6.
    [-1.58, -4.78, 8, 1],
    [-1.62, -4.82, 8, 0],
  ] as const) {
    const { shop, bang, torn } = start();
    bang(shop("a"), a, b, size);
    expect([a, b, size, torn.mock.calls.length]).toEqual([a, b, size, many]);
  }
});

test("not in a safehouse, not what is gone, and not what is no glass", () => {
  const { shop, bang, log, stands, flown } = start();
  const den = shop("den", { den: true });
  const u = shop("a", {
    pieces: [piece("wall:a", FRONT), pane("a:old", FRONT), pane("a:f", LEFT)],
  });
  stands.taken.add("glass:a:old");
  bang(u, 1, -1);
  expect(log.filter((o) => o.startsWith("tear"))).toEqual(["tear glass:a:f"]);
  expect(flown(den)).toHaveLength(1);
});

test("the closest window first, of all shops together, and only ten of them are seen", () => {
  const { shop, bang, torn, take, rubble, log, me, gone } = start();
  const row = (key: string) =>
    Array.from({ length: 7 }, (_, k) => pane(`${key}:${k}`, [k + 1, k + 1.9, 0, 0.2]));
  const b = shop("b", { pieces: row("b").reverse(), along: 10 });
  const a = shop("a", { pieces: row("a") });
  // At the seam between them, a bit more to the left.
  bang(a, 9.2, -1, 24);
  const order = ["a:6", "b:0", "a:5", "b:1", "a:4", "b:2", "a:3", "b:3", "a:2", "b:4"];
  expect(torn.mock.calls.map(([key]) => key)).toEqual(order.map((k) => `glass:${k}`));
  // The rest is gone too, and pays the same as it does in `tearDown`.
  const rest = ["a:1", "b:5", "a:0", "b:6"].map((k) => `glass:${k}`);
  expect(log.slice(10, 14)).toEqual(rest.map((k) => `take ${k}`));
  const spots = [onMapOf(a, 2.45, 0.1), onMapOf(b, 6.45, 0.1)];
  expect(gone.slice(0, 2)).toEqual(spots.map(([x, y], k) => [rest[k], ...near6(x, y)]));
  expect(rubble.mock.calls.slice(0, 2)).toEqual(
    spots.map(([x, y]) => [me, "glass", 5, ...near6(x, y)]),
  );
  expect(rubble).toHaveBeenCalledTimes(4);
  // And then both shops have glass on their floor, each once.
  expect(take.mock.calls.slice(4).map(([key]) => key.slice(0, 7))).toEqual(["blown:a", "blown:b"]);
});

test("glass between two shops of a mall only breaks from outside when that is open to the street", () => {
  const { shop, bang, inside, stands, flown } = start();
  const u = shop("a", { pieces: [pane("a:in", [3, 6, 2, 2.2], { outer: false })] });
  for (const [a, b] of [
    [4.5, -1],
    [4.5, 12.5],
    [-0.5, 2],
    [10.5, 2],
  ] as const) {
    bang(u, a, b, 20);
    expect(flown(u), `${a}, ${b}`).toEqual([]);
  }
  // In there nothing is in the way.
  inside(u, 4.5, 0.5);
  expect(flown(u)).toHaveLength(1);
  stands.taken.clear();
  // Somebody who blows something up on the street, inside of an open shop.
  bang(u, 4.5, 0.5);
  expect(flown(u)).toHaveLength(1);
  stands.taken.clear();
  stands.taken.add("front:a");
  bang(u, 4.5, -1, 20);
  // Away from the blast, as it has no side that is out.
  expect(flown(u)[0]?.way[1]).toBeGreaterThan(5);
  stands.taken.delete("glass:a:in");
  bang(u, 4.5, 12.5, 20);
  // To the front it is 2.1 metres, and it stays 0.6 from there.
  expect(flown(u)[0]?.way).toEqual(near6(0, -1.5 / AIR));
});

test("glass in a side wall between two shops has the room that is on the side it flies to", () => {
  for (const [a, into] of [
    [1, 9.9 - 3.1 - 0.5],
    [5.2, 2.5],
  ] as const) {
    const { shop, inside, flown } = start(2.2);
    const u = shop("a", { pieces: [pane("in", [3, 3.2, 4, 7], { outer: false })] });
    inside(u, a, 5.5, 40);
    expect(flown(u)[0]?.way).toEqual(near6((Math.sign(3.1 - a) * into) / AIR, 0));
  }
});

// --- How it flies ---

test("from aside the glass flies on the way it was hit, but always more in than along", () => {
  // Metres from the middle of the pane, along it and before it; the way it goes, along and in; and how far.
  for (const [along, out, da, db, into] of [
    [1, 3.1, 0.190005, 0.981783, 2.65],
    // So flat that it is held to 0.6.
    [3, 2.1, 0.633717, 0.773565, 2.925],
  ] as const) {
    for (const side of [1, -1]) {
      const { shop, bang, flown } = start(2.2);
      const u = shop("a", { pieces: [pane("front", FRONT)] });
      bang(u, 3.5 - side * along, 0.1 - out);
      const v = into / AIR;
      const [{ way } = { way: [] }] = flown(u);
      expect(way).toEqual([expect.closeTo(side * da * v, 3), expect.closeTo(db * v, 3)]);
    }
  }
});

test("through a window in every wall it goes in, as far as the blast had left", () => {
  for (const [at, [a, b], way] of [
    [FRONT, [3.5, -2], [0, 1]],
    [LEFT, [-2, 4.5], [1, 0]],
    [RIGHT, [12, 4.5], [-1, 0]],
    [BACK, [3.5, 14], [0, -1]],
  ] as const) {
    const { shop, bang, flown, gone } = start(-1.9);
    const u = shop("a", { pieces: [pane("one", at)] });
    bang(u, a, b);
    const v = INTO / AIR;
    expect(flown(u)[0]?.way).toEqual(near6(way[0] * v, way[1] * v));
    expect(gone.map(([key]) => key)).toEqual(["blown:a:3"]);
  }
});

test("in a wall at the side it goes along that wall too, and not along the front", () => {
  const { shop, bang, flown } = start(2.2);
  const u = shop("a", { pieces: [pane("left", LEFT)] });
  bang(u, -3, 3.5);
  const v = 2.65 / AIR;
  expect(flown(u)[0]?.way).toEqual([
    expect.closeTo(0.981783 * v, 3),
    expect.closeTo(0.190005 * v, 3),
  ]);
});

test("never further than the wall behind it, and never more than 12 metres", () => {
  for (const [at, [a, b], wide, deep, into] of [
    [FRONT, [3.5, -2], 10, 12, 11.3],
    [FRONT, [3.5, -2], 10, 30, 12],
    [LEFT, [-2, 4.5], 10, 30, 9.3],
    [LEFT, [-2, 4.5], 30, 12, 12],
    [RIGHT, [12, 4.5], 10, 30, 9.3],
    [BACK, [3.5, 14], 30, 12, 11.3],
    // A shop that is hardly deeper than its glass.
    [FRONT, [3.5, -2], 10, 1.2, 1],
  ] as const) {
    const { shop, bang, flown, gone } = start();
    const u = shop("a", { pieces: [pane("one", at)], wide, deep });
    bang(u, a, b, 40);
    expect([at, wide, deep, Math.hypot(...(flown(u)[0]?.way ?? [])) * AIR]).toEqual([
      ...[at, wide, deep],
      expect.closeTo(into, 6),
    ]);
    const deepest = Math.round(into);
    expect(gone.map(([key]) => key)).toEqual(deepest > 1 ? [`blown:a:${deepest}`] : []);
  }
});

test("on the other side of the building it only falls out of its frame", () => {
  const { shop, bang, flown, gone, cut, lives } = start();
  const u = shop("a", { pieces: [pane("back", BACK), pane("right", RIGHT), pane("left", LEFT)] });
  lives(u, { a: 3.5, b: 11.7 });
  const half = 0.5 / AIR;
  bang(u, 3.5, -2, 40);
  const ways = new Map(flown(u).map(({ key, way }) => [key, way]));
  expect(ways.get("glass:back")).toEqual(near6(0, -half));
  // It comes from the left, so on the right it would fly out: it falls in.
  expect(ways.get("glass:right")?.[0]).toBeLessThan(0);
  expect(Math.hypot(...(ways.get("glass:right") ?? []))).toBeCloseTo(half, 6);
  expect(Math.hypot(...(ways.get("glass:left") ?? []))).toBeCloseTo(half, 6);
  // Nobody finds it on the floor, and nobody is hurt.
  expect([gone, cut.mock.calls]).toEqual([[], []]);
});

/** A shop that lies along the map, in its corner: there half a metre is exactly that, without a last digit. */
const straight = (all: Start, pieces: Piece[]) =>
  Object.assign(all.shop("a", { pieces }), { x: 0, y: 0 });

test("exactly beside a window it only falls too", () => {
  const all = start(0);
  const u = straight(all, [pane("front", FRONT)]);
  all.bang(u, -1, 0.1);
  expect(Math.hypot(...(all.flown(u)[0]?.way ?? []))).toBeCloseTo(0.5 / AIR, 6);
});

test("exactly in line with glass in a shop it goes the way that is in from there", () => {
  // Half a metre before the middle of the shop, and past it.
  for (const [b, db] of [
    [5.4, 1],
    [6.4, -1],
  ] as const) {
    const all = start(0);
    const mid = (b + b + 0.2) / 2;
    const u = straight(all, [pane("in", [3, 6, b, b + 0.2], { outer: false })]);
    // One metre beside its middle, so as much along it as through it.
    all.inside(u, 3.5, mid);
    const v = (4.3 / AIR) * Math.SQRT1_2;
    expect(all.flown(u)[0]?.way).toEqual(near6(v, db * v));
    // And in the very middle of it only through it.
    all.stands.taken.clear();
    all.inside(u, 4.5, mid);
    expect(all.flown(u)[0]?.way).toEqual(near6(0, (db * 4.3) / AIR));
  }
  for (const [a, da] of [
    [4.4, 1],
    [5.4, -1],
  ] as const) {
    const all = start(0);
    const u = straight(all, [pane("in", [a, a + 0.2, 3, 6], { outer: false })]);
    all.inside(u, (a + a + 0.2) / 2, 4.5);
    expect(all.flown(u)[0]?.way).toEqual(near6((da * 4.3) / AIR, 0));
  }
});

test("only glass in the outside falls out of its frame, and only for who is out there", () => {
  const all = start(0);
  const u = straight(all, [pane("front", FRONT), pane("in", [3, 6, 2, 2.2], { outer: false })]);
  // In the shop, in line with the window: it flies in.
  all.inside(u, 1, 0.1);
  const [front] = all.flown(u).filter((o) => o.key === "glass:front");
  expect(Math.hypot(...(front?.way ?? []))).toBeCloseTo((1 + 0.55 * 5) / AIR, 6);
  // On the street, in line with the glass between two shops, when this one is open.
  all.stands.taken.clear();
  all.stands.taken.add("front:a");
  all.bang(u, -1, (2 + 2.2) / 2);
  const [inner] = all.flown(u).filter((o) => o.key === "glass:in");
  expect(Math.hypot(...(inner?.way ?? []))).toBeCloseTo((1 + 0.55 * 2) / AIR, 6);
});

test("right at the window it goes in too", () => {
  const { shop, bang, flown } = start();
  const u = shop("a");
  bang(u, 3.5, -0.3);
  expect(flown(u)[0]?.way).toEqual(near6(0, (1 + 0.55 * 5.7) / AIR));
});

test("of floors that lie above each other only the one where it happens", () => {
  const { shop, inside, flown, cut, lives } = start();
  const [low, high, top] = ["low", "high", "top"].map((key, level) => {
    const u = shop(key, { pieces: [pane(key, [3, 6, 5, 5.2], { outer: false })], level });
    lives(u, { a: 4.5, b: 6 });
    return u;
  }) as [Unit, Unit, Unit];
  inside(high, 4.5, 3);
  expect(flown(high).map(({ key }) => key)).toEqual(["glass:high"]);
  inside(top, 4.5, 3);
  inside(low, 4.5, 3);
  expect(flown(low).map(({ key }) => key)).toEqual(["glass:top", "glass:low"]);
  expect(cut).not.toHaveBeenCalled();
});

test("from the street only the floor with the doors: the town knows no other one there", () => {
  const { shop, bang, flown } = start();
  const floors = [0, 1, 2].map((level) =>
    shop(`${level}`, { pieces: [pane(`${level}`, FRONT)], level }),
  ) as [Unit, Unit, Unit];
  bang(floors[0], 3.5, -2, 40);
  expect(flown(floors[0]).map(({ key }) => key)).toEqual(["glass:0"]);
  // The same in real malls, or the paper would be easier than the game.
  vi.restoreAllMocks();
  const { stands } = TOWN.town;
  let many = 0;
  for (const h of finderOf(city).everyHouse()) {
    const [tower] = stands.unitsOf(h).filter((u) => u.mall && !u.mall.den);
    if (!tower?.mall || levelsOf(tower.mall).length < 2) continue;
    many++;
    const near = stands.unitsNear(...onMapOf(tower, tower.wide / 2, -2), 20);
    const own = near.filter((u) => u.house === tower.house && u.mall);
    expect(own.map((u) => u.mall?.level)).toEqual([0]);
  }
  expect(many).toBeGreaterThan(1);
});

test("how deep the glass lies: the deepest window of that shop, in whole metres, from two on", () => {
  for (const [out, names] of [
    // 1 metre and 0.55 for each that is left: 1.495 and 1.55.
    [5.1, []],
    [5, ["blown:a:2"]],
    [2, ["blown:a:3"]],
    [1, ["blown:a:4"]],
  ] as const) {
    const { shop, bang, gone } = start();
    const u = shop("a", { pieces: [pane("far", [8, 9, 0, 0.2]), pane("close", FRONT)] });
    bang(u, 3.5, -out);
    expect([out, gone.map(([key]) => key)]).toEqual([out, names]);
  }
});

test("in a shop the glass flies away from the blast, and only that of this shop", () => {
  const { shop, inside, flown, gone, cut, town, lives, glass } = start(2.2);
  const inner = pane("in", [3, 6, 5, 5.2], { outer: false });
  const u = shop("a", { pieces: [inner, pane("front", FRONT)] });
  lives(u, { a: 4.5, b: 6 });
  lives(shop("b", { along: 10 }), { a: 3.5, b: 1 });
  // 2 metres before the one between the shops: with 4 left it flies 3.2. Through the front it goes out, and there it has no room.
  inside(u, 4.5, 3);
  expect(flown(u)).toEqual([
    { key: "glass:in", at: near6(4.5, 5.1), way: near6(0, INTO / AIR) },
    { key: "glass:front", at: near6(3.5, 0.1), way: [expect.any(Number), expect.any(Number)] },
  ]);
  // What lies there and who is hurt, the page of who did it knows.
  expect([gone, cut.mock.calls]).toEqual([[], []]);
  town.stands.taken.clear();
  inside(u, 4.5, 7.2);
  expect(flown(u)[0]).toMatchObject({ key: "glass:in", way: near6(0, -INTO / AIR) });
  town.stands.taken.clear();
  inside(u, 3.5, 2.2);
  const [front] = flown(u).filter((o) => o.key === "glass:front");
  expect(front?.way).toEqual(near6(0, -1 / AIR));
  // A number that no shop here has.
  town.stands.taken.clear();
  glass.blast(u.x, u.y, 123_456, 8, null);
  expect(flown(u)).toEqual([]);
});

// --- Fire ---

/** The next throws of the dice, and how many there were. */
function dice({ glass }: Start, ...all: number[]) {
  return vi
    .spyOn(glass as unknown as { roll(): number }, "roll")
    .mockImplementation(() => all.shift() ?? 1);
}

test("a fire before a hole goes in there, 1.2 metres behind it, whatever wall it is in", () => {
  for (const [at, [a, b], [ia, ib]] of [
    [FRONT, [3.5, -1], [3.5, 1.3]],
    [LEFT, [-1, 4.5], [1.3, 4.5]],
    [RIGHT, [11, 4.5], [8.7, 4.5]],
    [BACK, [3.5, 13], [3.5, 10.7]],
  ] as const) {
    const all = start(2.2);
    const { shop, glass, stands, catches, light, me, idOf } = all;
    const u = shop("a", { pieces: [pane("one", at)] });
    dice(all, 0);
    stands.taken.add("glass:one");
    const [x, y] = onMapOf(u, a, b);
    glass.lights(x, y, 0.7, 4, me);
    const [ix, iy] = onMapOf(u, ia, ib);
    expect(catches.mock.calls).toEqual([[...near6(ix, iy), 0.7, idOf(u), 6, me]]);
    expect(light).not.toHaveBeenCalled();
  }
});

test("a big one throws in more than one spark", () => {
  for (const [reach, many] of [
    [8, 0],
    [8.5, 1],
    [20, 1],
  ] as const) {
    const all = start();
    const { shop, glass, stands, light, me, idOf } = all;
    const u = shop("a");
    dice(all, 0);
    stands.taken.add("glass:a:f");
    glass.lights(...onMapOf(u, 3.5, -1), 0.7, reach, me);
    const [ix, iy] = onMapOf(u, 3.5, 1.3);
    const spark = [...near6(ix, iy), 0.7, idOf(u), reach / 5, 0.35, me];
    expect(light.mock.calls).toEqual(many ? [spark] : []);
  }
});

test("how likely: three quarters right before the hole, and a quarter of that at the edge of its reach", () => {
  for (const [out, most, odds] of [
    [0, undefined, 0.75],
    [2, undefined, 0.75 * 0.625],
    [3.999, undefined, 0.75 * 0.25],
    [2, 0.01, 0.01 * 0.625],
  ] as const) {
    for (const [throws, many] of [
      [odds - 0.001, 1],
      [odds + 0.001, 0],
    ] as const) {
      const all = start();
      const { shop, glass, stands, catches } = all;
      const u = shop("a");
      dice(all, throws);
      stands.taken.add("glass:a:f");
      glass.lights(...onMapOf(u, 3.5, -out), 0, 4, null, most);
      expect([out, throws, catches.mock.calls.length]).toEqual([out, throws, many]);
    }
  }
});

test("only through a hole in the outside that is within reach, the closest one, and then it throws once", () => {
  const all = start();
  const { shop, glass, stands, catches, spotIn } = all;
  const u = shop("a", {
    pieces: [
      pane("far", [7, 9, 0, 0.2]),
      pane("close", [2, 4, 0, 0.2]),
      pane("last", [8.5, 9.5, 0, 0.2]),
      piece("wall:in", [0, 10, 0.2, 0.4], { outer: false }),
    ],
  });
  const thrown = dice(all, ...Array(9).fill(0));
  const tries = (a: number, b: number) => {
    catches.mockClear();
    thrown.mockClear();
    glass.lights(...onMapOf(u, a, b), 0, 4, null);
    return [thrown.mock.calls.length, catches.mock.calls.map(([x, y]) => spotIn(u, x, y))];
  };
  expect(tries(5, -1), "nothing is broken").toEqual([0, []]);
  stands.taken.add("wall:in");
  expect(tries(5, -1), "only inside").toEqual([0, []]);
  for (const key of ["glass:far", "glass:close", "glass:last"]) stands.taken.add(key);
  expect(tries(5, -1)).toEqual([1, [near6(3, 1.3)]]);
  expect(tries(6, -1)).toEqual([1, [near6(8, 1.3)]]);
  expect(tries(3, -3.95)).toEqual([1, [near6(3, 1.3)]]);
  expect(tries(3, -4.05)).toEqual([0, []]);
});

test("every shop round it has its own throw, in their order, and a safehouse none", () => {
  const all = start();
  const { shop, glass, stands, catches, idOf } = all;
  const [u, , v, w] = [
    shop("a", { pieces: [pane("a", [8, 9.9, 0, 0.2])] }),
    shop("den", { pieces: [pane("den", FRONT)], den: true, along: 10 }),
    shop("b", { pieces: [pane("b", [0.1, 2, 0, 0.2])], along: 10 }),
    shop("c", { pieces: [pane("c", [0.1, 2, 0, 0.2])], along: 10 }),
  ];
  for (const key of ["a", "den", "b", "c"]) stands.taken.add(`glass:${key}`);
  const thrown = dice(all, 0, 0.99, 0);
  glass.lights(...onMapOf(u, 10, -1), 0, 4, null);
  expect(thrown).toHaveBeenCalledTimes(3);
  expect(catches.mock.calls.map(([, , , id]) => id)).toEqual([idOf(u), idOf(w)]);
  expect(idOf(v)).not.toBe(idOf(w));
});

test("a wreck does not light a building that burns already, and an explosion does", () => {
  for (const [most, many] of [
    [0.01, 0],
    [0.75, 1],
    [undefined, 1],
  ] as const) {
    const all = start();
    const { shop, glass, stands, catches, burnsIn } = all;
    const [u, v] = [shop("a"), shop("b")];
    stands.taken.add("glass:a:f");
    stands.taken.add("glass:b:f");
    burnsIn.mockImplementation((h) => h === u.house);
    const thrown = dice(all, 0, 0);
    glass.lights(...onMapOf(u, 3.5, -1), 0, 4, null, most);
    // The other building does not burn.
    expect(thrown).toHaveBeenCalledTimes(many + 1);
    expect(catches.mock.calls.at(-1)?.[3]).toBe(all.idOf(v));
  }
});

test("its dice are its own, one after the other, and every town begins at the first", () => {
  const all = start();
  const { shop, town, stands, catches } = all;
  const u = shop("a");
  stands.taken.add("glass:a:f");
  const odds = 0.75 * (0.25 + 0.75 * 0.75);
  const expected = Array.from({ length: 40 }, (_, k) => unit(hash(k, 31, 7, 613)) < odds);
  // Two at the same time, in turns.
  const both = [new Glass(town), new Glass(town)] as const;
  const lit = expected.map(() =>
    both.map((glass) => {
      catches.mockClear();
      glass.lights(...onMapOf(u, 3.5, -1), 0, 4, null);
      return catches.mock.calls.length === 1;
    }),
  );
  expect(lit).toEqual(expected.map((is) => [is, is]));
  expect(new Set(expected).size).toBe(2);
});

test("every town looks at its fires by its own clock", () => {
  const { town } = start();
  const both = [new Glass(town), new Glass(town)] as const;
  const looks = both.map((one) => vi.spyOn(one, "lights").mockImplementation(() => {}));
  const fires = [{ x: 1, y: 2, h: 0, by: null }];
  both[0].litBy(0.25, fires);
  both[1].litBy(0.25, fires);
  expect(looks.map((o) => o.mock.calls.length)).toEqual([0, 0]);
  both[0].litBy(0.25, fires);
  expect(looks.map((o) => o.mock.calls.length)).toEqual([1, 0]);
});

test("whatever burns on the street is looked at twice a second, every one of them", () => {
  const all = start();
  const { glass, me } = all;
  const lights = vi.spyOn(glass, "lights").mockImplementation(() => {});
  const fires = [
    { x: 1, y: 2, h: 0.5, by: me },
    { x: 3, y: 4, h: 0, by: null },
  ];
  const both = [
    [1, 2, 0.5, 3.4, me, 0.01],
    [3, 4, 0, 3.4, null, 0.01],
  ];
  glass.litBy(0.25, fires);
  expect(lights).not.toHaveBeenCalled();
  glass.litBy(0.25, fires);
  expect(lights.mock.calls).toEqual(both);
  glass.litBy(0.375, fires);
  expect(lights).toHaveBeenCalledTimes(2);
  glass.litBy(0.25, fires);
  expect(lights.mock.calls).toEqual([...both, ...both]);
  // It begins to count again from there, and not from when it was due.
  glass.litBy(0.375, fires);
  expect(lights).toHaveBeenCalledTimes(4);
  glass.litBy(0.125, fires);
  expect(lights).toHaveBeenCalledTimes(6);
});
