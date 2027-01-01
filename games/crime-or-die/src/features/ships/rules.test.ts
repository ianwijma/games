/**
 * The decks of ships and ferries, on paper: which ones are there, a ferry on its timetable and one that somebody took, and how somebody gets
 * on board. See `testships.ts`. What goes along with a deck, and a ship on its round: `rules-round.test.ts`. In a real city:
 * `sailing.test.ts`, and in `play/` `decks.test.ts` and `ferrytaken.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { colourOf, vehicleOf } from "../../drive/vehicles";
import { planOf } from "../../play/decks";
import type { Loose } from "../../play/loose";
import { skipper } from "../../play/riders";
import { BREAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { LADDER, SHIP, type Vessel } from "../../play/vessel";
import { CRAFT, LIES, RAMP, type Sailing } from "../../traffic/ferries";
import { paperShips } from "./testships";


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
