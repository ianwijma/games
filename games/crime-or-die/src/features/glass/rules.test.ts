/**
 * An explosion and the shop windows round it, on the town alone: which of them break and in what order, how far the glass flies and which
 * way, who is cut by it, and when a fire on the street goes in through a hole. The shops are made by hand and stand at a slant, so everything
 * is right before or right behind the point where it begins to count. With real shops, and with others who look on: `street.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { finderOf } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { hash, hashText, unit } from "../../map/num";
import { defaults } from "../../map/settings";
import type { Guest } from "../../play/guest";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { type Company, shopId } from "../../shops/company";
import { levelsOf } from "../../shops/floors";
import { type Piece, SORTS } from "../../shops/pieces";
import type { Room } from "../../shops/room";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import type { Walker } from "../../traffic/walker";
import { Glass } from "./rules";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const NOW = 50;
/** No shop lies along the map, or half of the sums would be about nothing. */
const TURNS = [0.6, 2.2, -1.9];
type Four = readonly [a0: number, a1: number, b0: number, b1: number];

const piece = (key: string, [a0, a1, b0, b1]: Four, more: Partial<Piece> = {}): Piece => ({
  ...{ key, a0, a1, b0, b1, kind: SORTS.wall, wall: true, outer: true },
  ...{ less: 0, high: 9, takes: Number.POSITIVE_INFINITY },
  ...more,
});
/** A pane of glass. `outer: false`: between two shops of a mall. */
const pane = (key: string, at: Four, more: Partial<Piece> = {}): Piece => {
  const [a0, a1, b0, b1] = at;
  return piece(`glass:${key}`, at, { kind: SORTS.glass, pane: { a0, a1, b0, b1 }, ...more });
};
/** In each of the walls of a shop of 10 by 12. The middle of every one is 0.1 from the outside. */
const [FRONT, LEFT, RIGHT, BACK]: [Four, Four, Four, Four] = [
  [2, 5, 0, 0.2],
  [0, 0.2, 3, 6],
  [9.8, 10, 3, 6],
  [2, 5, 11.8, 12],
];

/** Somebody in a shop. */
interface Body {
  a: number;
  b: number;
  down?: number;
  duty?: { here: boolean };
}
interface Making {
  pieces?: Piece[];
  /** Metres to the right of the first one, along the street. */
  along?: number;
  wide?: number;
  deep?: number;
  /** A safehouse. */
  den?: boolean;
  /** Turned another way than the first one. Then `at` says where its left corner is. */
  turn?: number;
  at?: { x: number; y: number };
  /** A floor of a mall. Only the one with number 0 has doors on the street. */
  level?: number;
}
/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, HERE);

/** Nobody around, and a town that writes down what it is asked. It is as new every time. */
function start(turn = 0.6) {
  vi.restoreAllMocks();
  const { town, flow } = TOWN;
  const { stands, systems } = town;
  const { spread } = systems.fire;
  town.now = NOW;
  town.friendlyFire = true;
  town.guests.length = 0;
  town.brawls.clear();
  stands.taken.clear();
  flow.people.walkers.length = 0;
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
  const units: Unit[] = [];
  const rooms = new Map<Unit, { room: Room; pieces: Piece[] }>();
  const dens = new Set<number>();
  const idOf = (u: Unit) => shopId(hashText(u.key));
  /** In the measures of a shop: a spot, and a way. */
  const wayIn = (x: number, y: number, u: Pick<Unit, "ux" | "uy"> = { ux, uy }) =>
    [x * u.ux + y * u.uy, y * u.ux - x * u.uy] as const;
  const spotIn = (u: Unit, x: number, y: number) => wayIn(x - u.x, y - u.y, u);

  const log: string[] = [];
  const gone: [key: string, x: number, y: number][] = [];
  const take = vi.spyOn(stands, "take").mockImplementation((key, x, y) => {
    log.push(`take ${key}`);
    stands.taken.add(key);
    gone.push([key, x, y]);
  });
  const torn = vi.spyOn(town, "tearDown").mockImplementation((key) => {
    log.push(`tear ${key}`);
    stands.taken.add(key);
  });
  const rubble = vi.spyOn(town, "rubble").mockImplementation(() => {});
  const cut = vi.spyOn(town, "cut").mockImplementation(() => {});
  const punch = vi.spyOn(town, "punch").mockImplementation((w) => {
    // Who falls can go off the list, and that skips nobody.
    flow.people.walkers.splice(flow.people.walkers.indexOf(w), 1);
    return true;
  });
  const catches = vi.spyOn(spread, "catches").mockImplementation(() => {});
  const light = vi.spyOn(spread, "light").mockImplementation(() => {});
  const burnsIn = vi.spyOn(spread, "burnsIn").mockReturnValue(false);

  vi.spyOn(stands, "roomIn").mockImplementation((u) => rooms.get(u) as never);
  vi.spyOn(stands, "isDen").mockImplementation((id) => dens.has(id));
  // As in the game: what has something within reach, and of a mall only the floor with the doors. And of a shop its number, on any floor.
  const within = (x: number, y: number, reach: number) =>
    units.filter((u) => {
      const [a, b] = spotIn(u, x, y);
      return Math.hypot(Math.max(0, -a, a - u.wide), Math.max(0, -b, b - u.deep)) < reach;
    });
  vi.spyOn(stands, "unitsNear").mockImplementation((x, y, reach) =>
    within(x, y, reach).filter((u) => !u.mall?.level),
  );
  vi.spyOn(stands, "unitOf").mockImplementation(
    (id, x, y) => within(x, y, 2).find((u) => idOf(u) === id) ?? null,
  );

  const shop = (key: string, making: Making = {}): Unit => {
    const { pieces = [pane(`${key}:f`, FRONT)], along = 0, wide = 10, deep = 12 } = making;
    const { at = { x: HERE.x + along * ux, y: HERE.y + along * uy }, level } = making;
    const way = making.turn ?? turn;
    const u = {
      ...{ key, ...at, ux: Math.cos(way), uy: Math.sin(way), wide, deep, house: { key } },
      ...(level !== undefined && { mall: { level } }),
    } as unknown as Unit;
    rooms.set(u, { room: { wide, deep } as Room, pieces });
    units.push(u);
    if (making.den) dens.add(idOf(u));
    return u;
  };
  const glass = new Glass(town);
  const me = { name: "me" } as unknown as Guest;
  /** Whose page knows who is in all of these shops. They are far away themselves. */
  const places = new Map<number, Company>();
  const empty = (id: number) => ({ id, people: [] }) as unknown as Company;
  const looksOn = { shop: 0, knows: (id: number) => places.get(id) ?? empty(id) };
  town.guests.push(looksOn as unknown as Guest);
  /** Who is in that shop. */
  const lives = (u: Unit, ...people: Body[]) => {
    const all = people.map((p) => ({ down: 0, ...p }));
    places.set(idOf(u), { id: idOf(u), people: all } as unknown as Company);
  };
  /** Something explodes at a spot in the measures of that shop, on the street. */
  const bang = (u: Unit, a: number, b: number, size = 8, by: Guest | null = me, car = false) => {
    const [x, y] = onMapOf(u, a, b);
    glass.blast(x, y, 0, size, by, car);
  };
  /** The same, in that shop itself. */
  const inside = (u: Unit, a: number, b: number, size = 8) => {
    const [x, y] = onMapOf(u, a, b);
    glass.blast(x, y, idOf(u), size, me);
  };
  /** What breaks from now on, and how it flies, in metres a second in the measures of that shop. */
  const flown = (u: Unit) =>
    torn.mock.calls
      .splice(0)
      .map(([key, x, y, vx, vy]) => ({ key, at: spotIn(u, x, y), way: wayIn(vx, vy, u) }));
  return {
    ...{ town, flow, stands, glass, me, units, log, gone, idOf, spotIn, wayIn },
    ...{ take, torn, rubble, cut, punch, catches, light, burnsIn },
    ...{ shop, lives, bang, inside, flown },
  };
}
type Start = ReturnType<typeof start>;
const near6 = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));
/** Seconds that a piece of glass is in the air: so many metres is so fast. */
const AIR = 0.55;
/** An explosion of 8 breaks glass up to 6 metres away. Two metres before it the glass flies 1 metre, and 0.55 for each of the 4 left. */
const INTO = 3.2;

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
