/**
 * The decks of ships and ferries, on paper: which ones are there, what stands on them and goes along, how somebody gets on board, and how one
 * comes off its round and goes back to it. See `testships.ts`. In a real city: `sailing.test.ts`, and in `play/` `decks.test.ts` and
 * `ferrytaken.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { colourOf, vehicleOf } from "../../drive/vehicles";
import { planOf } from "../../play/decks";
import type { Loose } from "../../play/loose";
import { skipper } from "../../play/riders";
import { BREAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { LADDER, SHIP, type Vessel } from "../../play/vessel";
import { CRAFT, LIES, RAMP, type Sailing } from "../../traffic/ferries";
import type { Walker } from "../../traffic/walker";
import { paperShips, straight } from "./testships";

type Sea = ReturnType<typeof paperShips>;
/** Which way most things here lie: no sine or cosine of it is 0 or 1. */
const DIR = -2.2;
const near = (all: readonly number[]) => all.map((n) => expect.closeTo(n, 6));
/** From metres of something that lies there to the map. */
const on = (x: number, y: number, dir: number, a: number, b: number): [number, number] => [
  x + Math.cos(dir) * a - Math.sin(dir) * b,
  y + Math.sin(dir) * a + Math.cos(dir) * b,
];
/** A ferry that lies or sails there, whatever the clock says. It lies at the first landing with its ramp down, when nothing else is said. */
const sailing = (n: number, more: Partial<Sailing> = {}): Sailing => ({
  ...{ n, x: 0, y: 0, dir: 0, v: 0, at: 0, to: 1, left: 20 },
  ...more,
});
const ferry = (sea: Sea, n: number, more: Partial<Sailing> = {}) =>
  sea.timetable.set(n, () => sailing(n, more));
/** A ship that broke in two: so far down is it then. */
const broken = (car: Loose) => ({ damage: 100, fuse: -2, sunk: BREAKS / sinksFor(car) + 1e-6 });
const middles = (sea: Sea) => sea.stands.floating.map((w) => [w.x, w.y]);

describe("which decks there are", () => {
  test("that of every big boat, and of no small boat or car", () => {
    const sea = paperShips();
    const all = ["splashback", "debtor", "merrow", "tax-haven", "dead-weight"].map((name, k) =>
      sea.boat(name, k * 200, 0),
    );
    expect(sea.ships.all).toEqual([]);
    sea.ships.begin();
    expect(sea.ships.all.map((v) => v.car)).toEqual([all[1], all[3], all[4]]);
    expect(sea.ships.decks).toEqual(sea.ships.all);
    expect(sea.ships.of(all[1] as Loose)).toBe(sea.ships.all[0]);
    expect(sea.ships.of(all[0] as Loose)).toBeNull();
    // The same one for as long as it is there.
    const [first] = sea.ships.all;
    sea.ships.begin();
    expect(sea.ships.all[0]).toBe(first);
  });

  test("not of one that is gone, that broke, or that goes down", () => {
    const sea = paperShips();
    const [ship, yacht, barge] = [
      ...[sea.boat("debtor", 0, 0), sea.boat("tax-haven", 300, 0), sea.boat("dead-weight", 600, 0)],
    ] as [Loose, Loose, Loose];
    const all = () => {
      sea.ships.begin();
      return sea.ships.all.map((v) => v.car);
    };
    all();
    Object.assign(ship, { ...broken(ship), sunk: BREAKS / sinksFor(ship) - 1e-6 });
    Object.assign(yacht, { damage: 100, fuse: -1 });
    expect(all()).toEqual([ship, yacht, barge]);
    Object.assign(ship, broken(ship));
    expect(all()).toEqual([yacht, barge]);
    yacht.fuse = -2;
    expect(all()).toEqual([barge]);
    sea.town.remove(barge);
    expect(all()).toEqual([]);
  });

  test("the blood on one that is lost goes with it, and no other", () => {
    const sea = paperShips();
    const { car } = sea.ship(40, -30, DIR);
    const at = (a: number, b: number, h: number = SHIP.deck) => {
      const [x, y] = on(40, -30, DIR, a, b);
      return { x, y, h };
    };
    const [inside, edge, beside, below] = [
      ...[at(3, 2), at(0, SHIP.wide / 2 + 0.95), at(0, SHIP.wide / 2 + 1.05), at(3, 2, 0)],
    ];
    const { stains } = sea.mess;
    stains.push(...([inside, edge, beside, below] as typeof stains));
    sea.ships.begin();
    expect(stains).toHaveLength(4);
    Object.assign(car, broken(car));
    sea.ships.begin();
    // The same list: others hold on to it.
    expect(sea.town.mess.stains).toBe(stains);
    expect(stains).toEqual([beside, below]);
    // One that is only taken away leaves it where it is.
    const other = paperShips();
    const two = other.ship();
    other.mess.stains.push({ x: 0, y: 0, h: SHIP.deck });
    other.town.remove(two.car);
    other.ships.begin();
    expect(other.mess.stains).toHaveLength(1);
  });

  test("where it is now, with all that stands on it, and without its railing when it burns", () => {
    const sea = paperShips();
    const { car, vessel } = sea.ship(0, 0, DIR);
    const before = middles(sea);
    expect(sea.stands.floating).toEqual(vessel.walls);
    Object.assign(car, { x: 12, y: -7 });
    sea.ships.begin();
    expect(vessel.deck).toMatchObject({ x: 12, y: -7 });
    expect(middles(sea)).toEqual(before.map(([x = 0, y = 0]) => near([x + 12, y - 7])));
    Object.assign(car, { damage: 90, fuse: 25 });
    // In the same step that it caught fire: how long it burns is asked first.
    sea.ships.begin();
    expect(sea.stands.floating).toEqual(vessel.inner);
    expect(vessel.inner.length).toBeLessThan(vessel.walls.length);
  });
});

describe("a ferry on its timetable", () => {
  test("has a deck where the clock of this step says it is, with a gate at both ends", () => {
    const sea = paperShips();
    sea.timetable.set(3, (now) => sailing(3, { x: now * 10, y: 5, dir: DIR, v: 8, at: null }));
    sea.ships.begin();
    const [deck] = sea.ships.decks as [Vessel];
    expect(sea.ships.all).toEqual([]);
    const { car } = deck;
    expect(car).toMatchObject({ x: 70, y: 5, dir: DIR });
    expect([car.vx, car.vy]).toEqual(near([Math.cos(DIR) * 8, Math.sin(DIR) * 8]));
    expect(car.vehicle.name).toBe(CRAFT.name);
    sea.ships.clock = 9;
    sea.ships.begin();
    expect(sea.ships.decks).toEqual([deck]);
    expect(deck.deck).toMatchObject({ x: 90, y: 5 });
    const gates = sea.stands.floating.slice(deck.walls.length);
    expect(sea.stands.floating.slice(0, deck.walls.length)).toEqual(deck.walls);
    expect(gates).toEqual(
      [-30.7, 30.7].map((a) => {
        const [x, y] = on(90, 5, DIR, a, 0).map((n) => expect.closeTo(n, 6));
        const box = { x, y, dir: DIR, long: 0.3, wide: 17, h: CRAFT.deck };
        return { ...box, vx: 0, vy: 0, spin: 0, mass: 0 };
      }),
    );
  });

  test("a ramp that is down is a floor, and then that gate is open", () => {
    const sea = paperShips();
    const look = (more: Partial<Sailing>) => {
      ferry(sea, 0, { x: 50, y: 20, dir: DIR, ...more });
      sea.ships.begin();
      const [deck] = sea.ships.decks as [Vessel];
      const gates = sea.stands.floating.slice(deck.walls.length).map(({ x, y }) => {
        return Math.round(deck.toShip(x, y)[0] * 10) / 10;
      });
      const [floor, ...ramps] = sea.ships.floors;
      expect(floor).toBe(deck.deck);
      return { deck, gates, ramps, down: sea.ships.downs(deck) };
    };
    const flat = { x: 50, y: 20, dx: Math.cos(DIR), dy: Math.sin(DIR), half: RAMP.half };
    const half = CRAFT.long / 2;
    const first = look({ at: 0 });
    expect([first.gates, first.down]).toEqual([[30.7], [1, 0]]);
    expect(first.ramps).toEqual([{ ...flat, a0: -half - 8, a1: -half, z0: 0, z1: CRAFT.deck }]);
    const second = look({ at: 1 });
    expect([second.gates, second.down]).toEqual([[-30.7], [0, 1]]);
    expect(second.ramps).toEqual([{ ...flat, a0: half, a1: half + 8, z0: CRAFT.deck, z1: 0 }]);
    // From nine tenths on, when it comes in and before it leaves.
    for (const [left, open] of [
      [LIES - RAMP.takes * 0.89, 0],
      [LIES - RAMP.takes * 0.91, 1],
      [RAMP.takes * 0.91, 1],
      [RAMP.takes * 0.89, 0],
    ] as const) {
      const { gates, ramps } = look({ at: 0, left });
      expect([gates.length, ramps.length], `${left} s`).toEqual([2 - open, open]);
    }
    expect(look({ at: null }).ramps).toEqual([]);
    // Of something that is no ferry nothing is down.
    expect(sea.ships.downs(sea.ship(900).vessel)).toEqual([0, 0]);
  });

  test("whoever stands on it is told what it does now", () => {
    const sea = paperShips();
    sea.timetable.set(4, (now) => sailing(4, { x: 300, y: 0, left: now }));
    ferry(sea, 2);
    sea.ships.begin();
    const on = (x: number, h: number = CRAFT.deck) => sea.ships.ferryUnder({ x, y: 0, h });
    expect(on(0)?.n).toBe(2);
    expect(on(300)).toMatchObject({ n: 4, left: 7 });
    sea.ships.clock = 12;
    expect(on(300)).toMatchObject({ n: 4, left: 12 });
    expect([on(150), on(0, 0)]).toEqual([null, null]);
    // A ship is none, and one that somebody took has no timetable.
    sea.ship(900);
    sea.boat(CRAFT.name, 1200, 0);
    sea.ships.begin();
    expect(sea.ships.under(900, 0, SHIP.deck)).not.toBeNull();
    expect(sea.ships.under(1200, 0, CRAFT.deck)).not.toBeNull();
    expect([on(900, SHIP.deck), on(1200)]).toEqual([null, null]);
    const isFerry = (x: number, h: number = CRAFT.deck) =>
      sea.ships.onFerry(x, 0, h)?.car.x ?? null;
    expect([isFerry(0), isFerry(1200), isFerry(900, SHIP.deck), isFerry(150)]).toEqual([
      ...[0, 1200, null, null],
    ]);
  });

  test("its wheel is in the wheelhouse of that one", () => {
    const sea = paperShips();
    ferry(sea, 2);
    sea.ships.begin();
    const { helm } = planOf(vehicleOf(CRAFT.name)) ?? { helm: { a: 0, b: 0 } };
    const is = (n: number, off: number) => sea.ships.atWheel(n, helm.a + off, helm.b);
    expect([is(2, 1.85), is(2, 1.95), is(3, 0)]).toEqual([true, false, false]);
  });

  test("when somebody took it, its deck goes on by the timetable for a moment, until it is known where it is", () => {
    const sea = paperShips();
    sea.timetable.set(1, (now) => sailing(1, { x: now * 10 }));
    sea.ships.begin();
    const [deck] = sea.ships.decks as [Vessel];
    sea.lines.add(1);
    const later = (seconds: number) => {
      sea.waits(seconds);
      sea.ships.begin();
      return sea.ships.decks.map((v) => v.car.x);
    };
    expect(later(0)).toEqual([70]);
    expect(later(1.4)).toEqual([expect.closeTo(84, 6)]);
    sea.ships.clock = 30;
    expect(later(0.05)).toEqual([300]);
    sea.ships.clock = null;
    // It came back in between: the next time it waits as long again.
    sea.lines.delete(1);
    expect(later(3)).toHaveLength(1);
    sea.lines.add(1);
    expect([later(0).length, later(1.4).length, later(0.2).length]).toEqual([1, 1, 0]);
    expect(sea.ships.now(deck)).toBe(deck);
  });

  test("and when that is known, whoever stood on it stands on that one", () => {
    const sea = paperShips();
    for (const n of [1, 2]) ferry(sea, n, { x: n * 300 });
    sea.ships.begin();
    const [first, second] = sea.ships.decks as [Vessel, Vessel];
    sea.boat(CRAFT.name, 650, 9, 0, "ferry:20");
    const taken = sea.boat(CRAFT.name, 620, 3, 0, "ferry:2");
    sea.lines.add(2);
    expect(sea.ships.stolenOne(2)).toBeNull();
    sea.ships.begin();
    // In the first step both are there: that it was taken is only known after that one.
    expect(sea.ships.stolenOne(2)).toBe(taken);
    expect(sea.ships.now(second)).toBe(second);
    expect(sea.ships.decks).toContain(second);
    sea.ships.begin();
    expect(sea.ships.now(second)).toBe(sea.ships.of(taken));
    expect(sea.ships.now(first)).toBe(first);
    expect(sea.ships.decks).not.toContain(second);
    expect(sea.ships.decks).toContain(first);
    // Another one, with a name that begins the same, is not it.
    expect(sea.ships.stolenOne(1)).toBeNull();
  });
});

describe("a ferry that somebody took", () => {
  /** At `a` metres along it lies land. */
  const lies = (...ends: readonly (1 | -1)[]) => {
    const sea = paperShips();
    const car = sea.boat(CRAFT.name, 40, 10, DIR, "ferry:0");
    for (const end of ends) {
      const [x, y] = on(40, 10, DIR, end * (CRAFT.long / 2 + RAMP.long - 0.5), 0);
      sea.land.push({ x, y, r: 0.1 });
    }
    const steps = (n: number) => {
      for (let k = 0; k < n; k++) sea.ships.begin();
      return sea.ships.rampsOf(car);
    };
    return { sea, car, steps };
  };

  test("lets a ramp down where land is before it, as slowly as on its timetable, and up again at sea", () => {
    const { sea, car, steps } = lies(1);
    expect(sea.ships.rampsOf(car)).toEqual([0, 0]);
    expect(steps(1)).toEqual([0, expect.closeTo(STEP / RAMP.takes, 9)]);
    expect(steps(89)).toEqual([0, expect.closeTo(0.5, 9)]);
    expect(sea.ships.floors).toHaveLength(1);
    expect(steps(90)).toEqual([0, expect.closeTo(1, 9)]);
    expect(sea.ships.floors).toHaveLength(2);
    expect(steps(5)).toEqual([0, 1]);
    sea.land.length = 0;
    expect(steps(90)).toEqual([0, expect.closeTo(0.5, 9)]);
    expect(steps(100)).toEqual([0, 0]);
    expect(lies(-1).steps(200)).toEqual([1, 0]);
    expect(lies(-1, 1).steps(200)).toEqual([1, 1]);
  });

  test("only when it lies still", () => {
    for (const [speed, down] of [
      [0.59, 1],
      [0.61, 0],
    ] as const) {
      const { car, steps } = lies(1);
      Object.assign(car, { vx: speed * 0.6, vy: -speed * 0.8 });
      expect(steps(200)).toEqual([0, down]);
    }
  });

  test("its gates and ramps go along with it, and nothing is left when it is gone", () => {
    const { sea, car, steps } = lies(1);
    steps(200);
    const { walls } = sea.ships.of(car) as Vessel;
    Object.assign(car, { x: 140, y: -60 });
    sea.ships.begin();
    const gate = () => sea.stands.floating.slice(walls.length);
    expect(gate().map(({ x, y }) => [x, y])).toEqual([near(on(140, -60, DIR, -30.7, 0))]);
    expect(sea.ships.floors[1]).toMatchObject({ x: 140, y: -60 });
    expect(sea.ships.under(140, -60, CRAFT.deck)).toBe(sea.ships.of(car));
    sea.town.remove(car);
    sea.ships.begin();
    expect(sea.ships.rampsOf(car)).toEqual([0, 0]);
    expect(sea.ships.under(140, -60, CRAFT.deck)).toBeNull();
    expect([sea.stands.floating, sea.ships.floors]).toEqual([[], []]);
    // No other boat has ramps.
    const yacht = sea.boat("tax-haven", 0, 0);
    sea.ships.begin();
    expect([sea.ships.rampsOf(yacht), sea.ships.stolenOne(0)]).toEqual([[0, 0], null]);
  });

  test("leaves its timetable with its own speed, somebody at its wheel, and its deck at once", () => {
    const sea = paperShips();
    sea.timetable.set(3, (now) => sailing(3, { x: now * 10, y: 4, dir: DIR, v: -9 }));
    for (const clock of [null, 11]) {
      sea.told.length = 0;
      sea.ships.clock = clock;
      const car = sea.ships.offLine(3);
      const x = clock === null ? 70 : 110;
      expect(sea.told).toEqual([["took", "ferry:3", x, 4]]);
      expect(sea.lines.has(3)).toBe(true);
      const own = { x, y: 4, dir: DIR, from: "ferry:3", dice: 0.5, driven: true, mates: 0 };
      expect(car).toMatchObject(own);
      expect(car.vehicle.name).toBe(CRAFT.name);
      expect(car.colour).toEqual(colourOf(car.vehicle, 0.5));
      expect([car.vx, car.vy]).toEqual(near([-9 * Math.cos(DIR), -9 * Math.sin(DIR)]));
      expect(car.aboard).toEqual([skipper(0.3)]);
      expect(sea.ships.of(car)).not.toBeNull();
      expect(sea.ships.onFerry(x, 4, CRAFT.deck)).toBe(sea.ships.of(car));
      sea.town.remove(car);
      sea.ships.begin();
    }
  });
});

describe("the deck under a spot", () => {
  test("for who is as high as that one, and on it", () => {
    const sea = paperShips();
    const { vessel } = sea.ship(40, -30, DIR);
    const at = (a: number, b: number, h: number) =>
      sea.ships.under(...on(40, -30, DIR, a, b), h) === vessel;
    expect([at(0, 0, 4.55), at(0, 0, 4.45), at(0, 0, 7.95), at(0, 0, 8.05)]).toEqual([
      ...[true, false, true, false],
    ]);
    expect([at(0, 10.95, 6), at(0, 11.05, 6), at(-52.9, 0, 6), at(-53.1, 0, 6)]).toEqual([
      ...[true, false, true, false],
    ]);
    // Of one so low that the water would count, nobody in the water stands on it.
    const low = vi.spyOn(vessel, "carries").mockReturnValue(true);
    expect([at(0, 0, 0.19), at(0, 0, 0.21)]).toEqual([false, true]);
    low.mockRestore();
  });

  test("and over the gap between a ferry and the land, when that ramp is down", () => {
    const sea = paperShips();
    ferry(sea, 0, { x: 40, y: -30, dir: DIR });
    sea.ships.begin();
    const at = (a: number, b: number, h: number = CRAFT.deck) =>
      sea.ships.under(...on(40, -30, DIR, a, b), h) !== null;
    expect([at(-31.9, 0), at(-32.9, 7.7), at(-33.1, 0), at(-32, 7.9), at(-32, -7.9)]).toEqual([
      ...[true, true, false, false, false],
    ]);
    // The other one is up. And nobody under it stands on it.
    expect([at(31.9, 0), at(-31.9, 0, 0.5)]).toEqual([false, false]);
    ferry(sea, 0, { x: 40, y: -30, dir: DIR, at: 1 });
    sea.ships.begin();
    expect([at(-31.9, 0), at(31.9, 0), at(33.1, 0)]).toEqual([false, true, false]);
    ferry(sea, 0, { x: 40, y: -30, dir: DIR, left: RAMP.takes * 0.89 });
    sea.ships.begin();
    expect([at(-31.9, 0), at(-30.9, 0)]).toEqual([false, true]);
  });
});

describe("how somebody gets on board", () => {
  test("up the ladder of a container ship, and only out of the water or a boat", () => {
    const sea = paperShips();
    const { car, vessel } = sea.ship(40, -30, DIR);
    const at = on(40, -30, DIR, LADDER.a, SHIP.wide / 2 + 1);
    const way = sea.ships.ladder(...at);
    const [x, y] = on(40, -30, DIR, LADDER.a, SHIP.wide / 2 - 1.3).map((n) => expect.closeTo(n, 6));
    const { label } = car.vehicle;
    expect(way).toMatchObject({ x, y, h: SHIP.deck, label, low: false });
    expect(way?.get()).toBe(car);
    expect(sea.ships.ladder(...at, false)).toBeNull();
    // Not when they sit in that one itself.
    expect(sea.ships.ladder(...at, true, car)).toBeNull();
    expect(sea.ships.ladder(...on(40, -30, DIR, 0, SHIP.wide / 2 + 1))).toBeNull();
    expect(vessel.plan.ladder).not.toBeNull();
  });

  test("over the side of a low one, also from a pier, and the one that came first when there are two", () => {
    const sea = paperShips();
    const [first, second] = [sea.boat("dead-weight", 0, 0), sea.boat("dead-weight", 0, 9)];
    sea.ships.begin();
    const side = (planOf(first.vehicle)?.half(0) ?? 0) + 0.75;
    const way = sea.ships.ladder(0, side, false);
    expect(way).toMatchObject({ h: 1.7, label: first.vehicle.label, low: true });
    expect([way?.get(), sea.ships.ladder(0, side, false, first)?.get()]).toEqual([first, second]);
  });

  test("one at its pier becomes a real one only then", () => {
    const sea = paperShips();
    const c = { dx: Math.cos(DIR), dy: Math.sin(DIR) };
    const plan = planOf(vehicleOf("tax-haven"));
    const half = plan?.half(-10) ?? 0;
    const at = on(40, -30, DIR, -10, half + 1);
    sea.kerb("car", "merrow", ...at, c);
    sea.kerb("small", "splashback", ...at, c);
    sea.kerb("tree", "tax-haven", 40, -30, { ...c, what: "tree" });
    sea.kerb("nameless", "tax-haven", 40, -30, { ...c, name: undefined });
    sea.taken.add("gone");
    sea.kerb("gone", "tax-haven", 40, -30, c);
    expect(sea.ships.ladder(...at)).toBeNull();
    sea.kerb("yacht", "tax-haven", 40, -30, c);
    const way = sea.ships.ladder(...at);
    const [x, y] = on(40, -30, DIR, -10, half - 0.62).map((n) => expect.closeTo(n, 6));
    const { label } = vehicleOf("tax-haven");
    expect(way).toMatchObject({ x, y, h: plan?.deck, label, low: true });
    expect(sea.told).toEqual([]);
    expect(way?.get().from).toBe("yacht");
    expect(sea.told).toEqual([["boards", "yacht"]]);
    expect(sea.ships.ladder(...on(40, -30, DIR, -10, half + 2.7))).toBeNull();
  });

  test("and so does one that sails its round", () => {
    const sea = paperShips();
    const c = { dx: Math.cos(DIR), dy: Math.sin(DIR) };
    const plan = planOf(vehicleOf("ferrywell"));
    const half = plan?.half(-4) ?? 0;
    const at = on(40, -30, DIR, -4, half + 1);
    sea.round("tug", ...at, { ...c, boat: "tug" });
    sea.round("none", 40, -30, { ...c, boat: null });
    expect(sea.ships.ladder(...at)).toBeNull();
    sea.round("ferry", 40, -30, { ...c, boat: "ferry" });
    const way = sea.ships.ladder(...at);
    const [x, y] = on(40, -30, DIR, -4, half - 0.62).map((n) => expect.closeTo(n, 6));
    const { label } = vehicleOf("ferrywell");
    expect(way).toMatchObject({ x, y, h: plan?.deck, label, low: true });
    expect(sea.told).toEqual([]);
    expect(way?.get().from).toBe("field:ferry");
    expect(sea.told).toEqual([["offRound", "ferry"]]);
    // One at a pier comes first, and a real one before that.
    sea.kerb("pier", "ferrywell", 40, -30, c);
    expect(sea.ships.ladder(...at)?.get().from).toBe("pier");
    sea.loose.length = 0;
    const real = sea.boat("ferrywell", 40, -30, DIR);
    sea.ships.begin();
    expect(sea.ships.ladder(...at)?.get()).toBe(real);
  });
});

describe("what goes along with a deck", () => {
  const [BEFORE, AFTER] = [
    { x: 40, y: -30, dir: DIR },
    { x: 46, y: -25, dir: DIR + 0.3 },
  ];
  const was = (a: number, b: number) => on(BEFORE.x, BEFORE.y, BEFORE.dir, a, b);
  const is = (a: number, b: number) => near(on(AFTER.x, AFTER.y, AFTER.dir, a, b));
  /** A ship that moved and turned since somebody asked last. */
  const moved = () => {
    const sea = paperShips();
    const { car, vessel } = sea.ship(BEFORE.x, BEFORE.y, BEFORE.dir);
    return { sea, car, vessel, moves: () => Object.assign(car, AFTER) };
  };
  const spot = (o: { x: number; y: number }) => [o.x, o.y];

  test("people who stand there, and they turn with it", () => {
    const { sea, moves } = moved();
    const at = (a: number, b: number, low: number) =>
      sea.walker(...was(a, b), { low, dx: 0.6, dy: 0.8 });
    const [here, edge, beside, below] = [
      ...[at(-20, 4, 6), at(0, 11.25, 6), at(0, 11.35, 6), at(-20, 4, 0)],
    ] as Walker[];
    if (!here || !edge || !beside || !below) throw new Error("They are there");
    const [old, low] = [spot(beside), spot(below)];
    moves();
    sea.ships.drags(sea.walkers as never);
    expect([spot(here), spot(edge)]).toEqual([is(-20, 4), is(0, 11.25)]);
    expect([spot(beside), spot(below)]).toEqual([old, low]);
    expect([here.dx, here.dy]).toEqual(near(on(0, 0, 0.3, 0.6, 0.8)));
    expect([beside.dx, beside.dy]).toEqual([0.6, 0.8]);
    // What was in between for the picture goes along as well.
    expect([here.px, here.py]).toEqual(is(-20, 4));
    // Once: from there it has not moved.
    sea.ships.drags(sea.walkers as never);
    expect(spot(here)).toEqual(is(-20, 4));
  });

  test("two of everything that lies there, and on a second ship too", () => {
    const sea = paperShips();
    const FAR = { x: 400, y: 90, dir: 0 };
    const [{ car }, { car: other }] = [
      sea.ship(BEFORE.x, BEFORE.y, BEFORE.dir),
      sea.ship(FAR.x, FAR.y, FAR.dir),
    ];
    const lie = () => {
      const [x, y] = was(10, -3);
      const [u, v] = was(-12, 5);
      return [
        { x, y, h: SHIP.deck },
        { x: u, y: v, h: SHIP.deck },
        { x: FAR.x + 7, y: FAR.y + 2, h: SHIP.deck },
      ];
    };
    const [finds, pools, stains] = [lie(), lie(), lie()];
    sea.finds.all.push(...(finds as never[]));
    sea.shells.pools.push(...pools);
    sea.mess.stains.push(...stains);
    Object.assign(car, AFTER);
    other.x += 3;
    sea.ships.drags();
    for (const all of [finds, pools, stains])
      expect(all.map(spot)).toEqual([is(10, -3), is(-12, 5), near([FAR.x + 10, FAR.y + 2])]);
  });

  test("bodies, bags, fire and blood, and the cash that a page knows without its height", () => {
    const { sea, moves } = moved();
    const [x, y] = was(10, -3);
    const own = { x, y, h: SHIP.deck };
    const things = [{ ...own }, { ...own }, { ...own }, { ...own, turned: 0 }] as const;
    const [bag, pool, stain, body] = things;
    const cash: { x: number; y: number; h?: number } = { x, y };
    const below = { x, y, h: 0 };
    sea.finds.all.push(bag as never, below as never);
    sea.shells.pools.push(pool);
    sea.mess.stains.push(stain);
    sea.bodies.push(body);
    moves();
    sea.ships.drags([], [cash]);
    for (const o of [...things, cash]) expect(spot(o)).toEqual(is(10, -3));
    // They look nowhere, and get no such thing.
    expect([Object.keys(bag), Object.keys(cash)]).toEqual([
      ["x", "y", "h"],
      ["x", "y"],
    ]);
    const half: { x: number; y: number; dx: number } = { x: AFTER.x, y: AFTER.y, dx: 0.5 };
    sea.ships.drags([], [half]);
    expect(half.dx).toBe(0.5);
    expect(spot(below)).toEqual([x, y]);
    expect(body.turned).toBeCloseTo(0.3, 9);
  });

  test("cars that nobody drives, with the way they slide, and no boats", () => {
    const { sea, car, moves } = moved();
    const put = (name: string) =>
      Object.assign(sea.boat(name, ...was(-20, 4), 1), { h: SHIP.deck, vx: 2, vy: 0 });
    const [loose, driven, boat] = [put("merrow"), put("merrow"), put("splashback")];
    sea.guest(0, 0, { car: driven });
    const low = Object.assign(put("merrow"), { h: 0 });
    moves();
    sea.ships.drags();
    expect(spot(loose)).toEqual(is(-20, 4));
    expect([loose.dir, loose.vx, loose.vy]).toEqual(
      near([1.3, 2 * Math.cos(0.3), 2 * Math.sin(0.3)]),
    );
    for (const o of [driven, boat, low]) {
      expect([...spot(o), o.dir, o.vx]).toEqual([...was(-20, 4), 1, 2]);
    }
    expect(car).toMatchObject(AFTER);
    // With some speed to its side too.
    const other = moved();
    const two = Object.assign(other.sea.boat("merrow", ...was(0, 0)), { h: SHIP.deck, vy: 3 });
    other.moves();
    other.sea.ships.drags();
    expect([two.vx, two.vy]).toEqual(near([-3 * Math.sin(0.3), 3 * Math.cos(0.3)]));
  });

  test("on a ferry with a timetable too", () => {
    const sea = paperShips();
    sea.timetable.set(0, (now) => sailing(0, { x: now * 10, at: null }));
    sea.ships.begin();
    sea.ships.drags();
    const w = sea.walker(75, 2, { low: CRAFT.deck });
    sea.waits(0.5);
    sea.ships.begin();
    sea.ships.drags(sea.walkers as never);
    expect(spot(w)).toEqual(near([80, 2]));
  });
});

describe("one on its round", () => {
  const start = () => {
    const sea = paperShips();
    sea.courses.set("s1", straight(-40));
    const r = sea.round("s1", 30, -40, { dx: 0.6, dy: -0.8, dice: 0.7 });
    const steps = (n: number) => {
      for (let k = 0; k < n; k++) sea.ships.step(STEP);
    };
    return { sea, r, steps };
  };

  test("becomes a real one when somebody comes close, and looks for that twice a second", () => {
    const { sea, steps } = start();
    const who = sea.guest(30 + 190.1, -40);
    steps(1);
    expect(sea.loose).toEqual([]);
    who.hero.x = 30 + 189.9;
    steps(29);
    expect(sea.loose).toEqual([]);
    steps(2);
    expect(sea.loose).toHaveLength(1);
    expect(sea.told).toEqual([
      ["leaves its round", "s1"],
      ["took", "field:s1", 30, -40],
    ]);
    const [car] = sea.loose as [Loose];
    const own = { x: 30, y: -40, dice: 0.7, from: "field:s1", driven: false, aboard: [] };
    expect(car).toMatchObject(own);
    expect([car.vehicle.name, car.colour]).toEqual([SHIP.name, colourOf(car.vehicle, 0.7)]);
    expect([car.dir, car.vx, car.vy]).toEqual(near([Math.atan2(-0.8, 0.6), 2.76, -3.68]));
    expect(sea.ships.of(car)).not.toBeNull();
    expect(sea.ships.has(car)).toBe(true);
    // It is there once.
    steps(60);
    expect(sea.loose).toHaveLength(1);
  });

  test("one of two players is enough, above or beside it", () => {
    for (const [x, y] of [
      [30, -40 + 189],
      [30, -40 - 189],
      [30 - 189, -40],
    ] as const) {
      const { sea, steps } = start();
      sea.guest(9000, 0);
      sea.guest(x, y);
      steps(1);
      expect(sea.loose).toHaveLength(1);
    }
  });

  test("not when it has no way to sail, or is a real one already", () => {
    const { sea, r } = start();
    expect(sea.ships.wake({ ...r, id: "s2" })).toBeNull();
    const car = sea.ships.wake(r);
    expect(car).not.toBeNull();
    expect(sea.ships.wake(r)).toBeNull();
    expect(sea.loose).toEqual([car]);
    expect(sea.ships.courseOf(car as Loose)).toBe(sea.courses.get("s1"));
    expect(sea.ships.courseOf(sea.boat("debtor", 0, 0))).toBeNull();
  });

  test("whoever stands on it goes along in every step", () => {
    const { sea, r, steps } = start();
    const car = sea.ships.wake(r) as Loose;
    const w = sea.walker(car.x, car.y, { low: SHIP.deck });
    steps(1);
    car.x += 3;
    steps(1);
    expect(w.x).toBeCloseTo(car.x, 6);
  });
});

describe("back to its round", () => {
  /** A real one, 1000 metres from somebody who plays. */
  const start = (far = 1000) => {
    const sea = paperShips();
    sea.courses.set("s1", straight());
    const car = sea.ships.wake(sea.round("s1", 0, 0)) as Loose;
    const who = sea.guest(far, 0);
    const renews = vi.spyOn(sea.crews, "renews");
    sea.told.length = 0;
    return { sea, car, who, renews, looks: () => sea.ships.step(0.5) };
  };
  const gone = (sea: Sea) => sea.told.filter(([what]) => what === "gone");

  test("as soon as nobody is within 430 metres, with all that stands on it", () => {
    const { sea, car, who, renews, looks } = start(429.9);
    const at = (x: number, h: number) => Object.assign(sea.boat("merrow", x, 0), { h });
    const [on, below, beside] = [at(5, SHIP.deck), at(5, 0), at(60, SHIP.deck)];
    looks();
    expect(sea.told).toEqual([]);
    who.hero.x = 430.1;
    looks();
    expect(sea.told).toEqual([
      ["remove", on.id],
      ["remove", car.id],
      ["gone", "back:field:s1", 0, 0],
    ]);
    expect(sea.loose).toEqual([below, beside]);
    expect([sea.ships.has(car), sea.gone.has("s1")]).toEqual([false, false]);
    expect(renews).not.toHaveBeenCalled();
    looks();
    expect(gone(sea)).toHaveLength(1);
  });

  test("with nobody in the city at all", () => {
    const { sea, looks } = start();
    sea.guests.length = 0;
    looks();
    expect(gone(sea)).toHaveLength(1);
  });

  test("but not while somebody has the wheel, or a job needs it", () => {
    const { sea, car, who, looks } = start();
    who.hero.car = car;
    looks();
    expect(sea.told).toEqual([]);
    who.hero.car = null;
    sea.kept.add(car);
    looks();
    expect(sea.told).toEqual([]);
    sea.kept.clear();
    looks();
    expect(gone(sea)).toHaveLength(1);
  });

  test("one that sank only when nobody can see that, and then with a new crew", () => {
    const { sea, car, who, renews, looks } = start(429.9);
    Object.assign(car, broken(car));
    sea.town.remove(car);
    sea.told.length = 0;
    looks();
    expect(sea.told).toEqual([]);
    who.hero.x = 430.1;
    looks();
    expect(sea.told).toEqual([["gone", "back:field:s1", 0, 0]]);
    expect(renews.mock.calls).toEqual([["field:s1", car]]);
    // One that went without being lost is back at once. A smaller boat never is.
    for (const [name, many] of [
      ["debtor", 1],
      ["ferrywell", 0],
    ] as const) {
      const other = start(100);
      const boat = name === "debtor" ? other.car : other.sea.boat(name, 0, 0, 0, "field:f");
      other.sea.courses.set("f", straight());
      if (boat !== other.car) other.sea.ships.sailsOn(boat, other.sea.round("f", 0, 0));
      other.sea.town.remove(boat);
      other.sea.told.length = 0;
      other.looks();
      expect(gone(other.sea), name).toHaveLength(many);
    }
  });

  test("a ferry only when nobody would see it come out of nothing at its place in the timetable", () => {
    const sea = paperShips();
    sea.timetable.set(12, (now) => sailing(12, { x: 3000 + (now - 7) * 10, y: 50 }));
    const car = sea.ships.offLine(12);
    Object.assign(car, { x: 0, y: 0 });
    const who = sea.guest(3000 + 189.9, 50);
    sea.told.length = 0;
    sea.ships.step(0.5);
    expect(sea.told).toEqual([]);
    who.hero.x = 3000 + 190.1;
    sea.ships.step(0.5);
    expect(sea.told).toEqual([
      ["remove", car.id],
      ["gone", "back:ferry:12", 0, 0],
    ]);
    expect(sea.lines.size).toBe(0);
  });
});

describe("along its round by itself", () => {
  /** How far down the map its way is. `y` of a ship is counted from there. */
  const WAY = 15;
  const start = ({ y = 0, ...more }: Partial<Loose> = {}) => {
    const sea = paperShips();
    // At the seventh second it is 32.2 metres along.
    sea.courses.set("s1", straight(WAY, 400));
    const car = sea.ships.wake(sea.round("s1", 32.2, WAY)) as Loose;
    Object.assign(car, { vx: 0, vy: 0, y: WAY + y, ...more });
    return { sea, car };
  };
  const TURN = (off: number, spin: number) => Math.max(-1, Math.min(1, off * 3 - spin * 12));

  test("it steers for a spot 95 metres ahead, and less when it turns already", () => {
    for (const [y, dir, spin] of [
      [6, 0.1, 0],
      [-9, 0, 0.02],
      [-9, -0.2, -0.01],
      [40, 0.3, 0],
      [-40, -0.3, 0],
    ] as const) {
      const { sea, car } = start({ y, dir, spin });
      const turn = TURN(Math.atan2(-y, 95) - dir, spin);
      const wish = sea.ships.wishOf(car);
      expect(wish).toEqual({ ...HANDS_OFF, gas: 1, turn: expect.closeTo(turn, 9) });
    }
  });

  test("with the engine on only below its own pace, along the way that it points", () => {
    const gas = (vx: number, vy: number, dir = 0) => {
      const { sea, car } = start({ vx, vy, dir });
      return sea.ships.wishOf(car).gas;
    };
    expect([gas(4.55, 0), gas(4.65, 0), gas(0, 9), gas(0, 4.65, Math.PI / 2)]).toEqual([
      ...[1, 0, 1, 0],
    ]);
    expect(gas(0, 4.55, Math.PI / 2)).toBe(1);
    // At a slant only what goes ahead counts.
    expect([gas(5.2, 0, 0.5), gas(5.3, 0, 0.5)]).toEqual([1, 0]);
  });

  test("it knows how far it came by what is closest, twelve metres in a step at most, and round again", () => {
    /** Where on its way it thinks that it is: from the side it looks at a slant. */
    const at = (sea: Sea, car: Loose) => {
      const { turn } = sea.ships.wishOf(Object.assign(car, { y: WAY + 5, dir: 0 }));
      return car.x + 5 / Math.tan(-turn / 3) - 95;
    };
    const { sea, car } = start();
    expect(at(sea, Object.assign(car, { x: 32.2 }))).toBeCloseTo(32.2, 6);
    // Two metres further as soon as that is closer.
    expect(at(sea, Object.assign(car, { x: 33.1 }))).toBeCloseTo(32.2, 6);
    expect(at(sea, Object.assign(car, { x: 33.3 }))).toBeCloseTo(34.2, 6);
    expect(at(sea, Object.assign(car, { x: 60 }))).toBeCloseTo(46.2, 6);
    expect(at(sea, Object.assign(car, { x: 60 }))).toBeCloseTo(58.2, 6);
    expect(at(sea, Object.assign(car, { x: 60 }))).toBeCloseTo(60.2, 6);
    // Never back.
    expect(at(sea, Object.assign(car, { x: 40 }))).toBeCloseTo(60.2, 6);
    // At the end of its way the next metre is the first one again.
    const short = paperShips();
    const spots: number[] = [];
    const way = straight(0, 34);
    const spot = (s: number) => {
      spots.push(s);
      return way.spot(s);
    };
    short.courses.set("s1", { ...way, spot });
    const small = short.ships.wake(short.round("s1", 32.2, 0)) as Loose;
    Object.assign(small, { x: 0.3, y: 0 });
    short.ships.wishOf(small);
    expect(spots.at(-1)).toBeCloseTo(0.2 + 95, 6);
  });

  test("until somebody has the wheel, and one that nobody knows does nothing", () => {
    const { sea, car } = start();
    expect(sea.ships.has(car)).toBe(true);
    sea.ships.letGo(car);
    expect(sea.ships.has(car)).toBe(false);
    expect(sea.ships.wishOf(car)).toBe(HANDS_OFF);
  });

  test("a smaller boat goes on at its own pace, and turns quicker", () => {
    const sea = paperShips();
    sea.courses.set("f", straight(0, 400));
    const sails = (name: string, more: Partial<Loose>) => {
      const boat = Object.assign(sea.boat(name, 32.2, 0), more);
      sea.ships.sailsOn(boat, sea.round("f", 32.2, 0, { v: 3 }));
      return [boat, sea.ships.wishOf(boat)] as const;
    };
    const is = (gas: number, turn: number) => ({
      ...{ ...HANDS_OFF, gas: expect.closeTo(gas, 9), turn: expect.closeTo(turn, 9) },
    });
    // As far ahead as nine tenths of its length, and 16 metres at least.
    const [barge, wish] = sails("dead-weight", { y: 4, spin: 0.1, vx: 2 });
    const ahead = barge.long * 0.9;
    expect(ahead).toBeGreaterThan(20);
    expect(wish).toEqual(is(0.6, Math.atan2(-4, ahead) * 2.4 - 0.07));
    expect(sails("pushover", { y: -4, vx: 1.5 })[1]).toEqual(is(0.9, Math.atan2(4, 16) * 2.4));
    expect(sails("pushover", { vx: 3.5 })[1].gas).toBe(0);
    expect(sails("pushover", {})[1].gas).toBe(1);
    expect(sails("pushover", { y: 30, dir: 0.3 })[1].turn).toBe(-1);
    expect(sails("pushover", { y: -30, dir: -0.3 })[1].turn).toBe(1);
    // Without a way it is a boat like any other.
    const lost = sea.boat("pushover", 0, 0);
    sea.ships.sailsOn(lost, sea.round("nowhere", 0, 0));
    expect(sea.ships.has(lost)).toBe(false);
    sea.told.length = 0;
    sea.ships.step(0.5);
    expect(sea.told).not.toContainEqual(["remove", lost.id]);
    expect(sea.told).toContainEqual(["remove", barge.id]);
  });
});

test("its crew does something ten times a second, and a container is opened by how one is lost", () => {
  const sea = paperShips();
  const ticks = vi.spyOn(sea.crews, "tick").mockImplementation(() => {});
  const opens = vi.spyOn(sea.spills, "opens").mockImplementation(() => {});
  sea.ships.begin();
  sea.ships.step(STEP);
  expect(ticks).not.toHaveBeenCalled();
  sea.ships.tick();
  expect(ticks).toHaveBeenCalledTimes(1);
  const [who, box] = [sea.guest(0, 0), sea.boat("steelbox1", 0, 0)];
  sea.ships.opens(who, box);
  expect(opens.mock.calls).toEqual([[who, box]]);
});

test("the hardest bump of each one since somebody asked last", () => {
  const sea = paperShips();
  const [one, two] = [sea.boat("debtor", 0, 0), sea.boat("debtor", 300, 0)];
  expect(sea.ships.bumpOf(one)).toBe(0);
  for (const hard of [1.4, 3, 2]) sea.ships.bumped(one, hard);
  sea.ships.bumped(two, 0.5);
  expect([sea.ships.bumpOf(one), sea.ships.bumpOf(one), sea.ships.bumpOf(two)]).toEqual([
    3, 0, 0.5,
  ]);
});
