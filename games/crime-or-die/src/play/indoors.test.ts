/**
 * What somebody can do in a building, and when they cannot: in a room of a hotel, in a lift and on an escalator, at a door and through a hole
 * in a wall. And what the screen shows of it. Mostly without a single step, so it is quick. What they buy: `indoors-buying.test.ts`. In bed and
 * at home: `indoors-beds.test.ts`. On a stool, in a casino and at a till that changes: `indoors-casino.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { FLEET } from "../drive/vehicles";
import { searchSpot } from "../features/burglary/rules";
import { cartSize } from "../shops/carts";
import { denDoor } from "../shops/den";
import { levelsOf, roomOf, towerOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import { LIFT } from "../shops/mall";
import type { Unit } from "../shops/unit";
import { inUnit, unitsOf } from "../shops/units";
import { type Way, must, payAt, indoorCity } from "./testindoors";


vi.setConfig({ testTimeout: 60_000 });

const { city, HERE, start, all, SHOPS, sells, sits, BUSY } = indoorCity();
type Me = ReturnType<typeof start>;
const TOWERS = all.flatMap((h) => {
  const tower = towerOf(city, h);
  return tower ? levelsOf(tower).slice(0, 1) : [];
});
/** A hotel with more floors, so with a lift, that has a desk and rooms. */
const HOTEL = must(
  "hotel with a lift",
  TOWERS.find((u) => u.mall?.hotel && roomOf(u).halls?.cabin && roomOf(u).tills.length > 0),
);
const FLOORS = levelsOf(must("hotel", HOTEL.mall));
const FLOOR = must(
  "floor with rooms",
  FLOORS.find((u) => (roomOf(u).halls?.locks ?? []).some((l) => !l.open)),
);
const LOCK = must(
  "lock",
  roomOf(FLOOR).halls?.locks?.find((l) => !l.open),
);

describe("a room of a hotel", () => {
  test("is broken into by who stands there, and not while they do something else", () => {
    const t = start();
    t.goes(FLOOR, LOCK.before);
    expect(t.me.breakHere()).toMatchObject({ lock: LOCK, what: "lock" });
    for (const [how, busy] of Object.entries(BUSY)) {
      const ends = busy(t);
      expect(t.me.breakHere(), how).toBeNull();
      ends();
    }
    t.hero.z = 1;
    expect(t.me.breakHere(), "in the air").toBeNull();
    t.hero.z = 0;
    const inside = must("floor", t.me.inside);
    const lift = { a: 0, b: 0, da: 1, db: 0, to: 1, out: { a: 5, b: 0, da: 1, db: 0 } };
    t.me.lifting = { from: inside, next: inside, lift, d: 1, back: 0, off: 0 };
    expect(t.me.breakHere(), "on an escalator").toBeNull();
    t.me.lifting = null;
    expect(t.me.breakHere()).not.toBeNull();
    // Whoever still sits somewhere has no hands free.
    const other = start();
    sits(other);
    other.goes(FLOOR, LOCK.before);
    expect(other.me.breakHere(), "on a stool").toBeNull();
  });

  test("once it is open they search it in the middle, and not from its door", () => {
    const { me, goes } = start();
    const inside = goes(FLOOR, searchSpot(LOCK));
    inside.opened.set(LOCK.number, "picked");
    expect(me.breakHere()).toMatchObject({ what: "room" });
    inside.opened.set(LOCK.number, "key");
    expect(me.breakHere(), "their own").toBeNull();
    goes(sells("snack"), { a: 1, b: 1 });
    expect(me.breakHere()).toBeNull();
  });

  test("has a number, and every floor says where it is", () => {
    const { me, goes } = start();
    me.score = 100_000;
    goes(HOTEL, payAt(HOTEL));
    expect(me.place()?.slogan).toBe(HOTEL.title.slogan);
    const room = must("offer", me.offer()).goods.findIndex((g) => g.does === "room");
    expect(me.buy(room)).toBe(true);
    const said = FLOORS.map((u) => {
      goes(u, { a: 1, b: 1 });
      return must("name", me.place()).slogan;
    });
    const here = said.findIndex((s) => s.endsWith("on this floor"));
    expect(here).toBeGreaterThanOrEqual(0);
    const number = must("number", /Your room is (\d+)/.exec(must("words", said[here])))[1];
    for (const [k, s] of said.entries()) {
      const where = k === here ? "this floor" : `floor ${here + 1}`;
      expect(s).toBe(`Your room is ${number}, on ${where}`);
    }
    // In another hotel or a shop nobody knows about it.
    const other = must(
      "other hotel",
      TOWERS.find((u) => u.mall?.hotel && u.key !== HOTEL.key),
    );
    for (const u of [other, sells("snack")]) {
      goes(u, { a: 1, b: 1 });
      expect(me.place()?.slogan).toBe(u.title.slogan);
    }
  });

  test("which one they rent is up to the clock", () => {
    const { me, town, goes } = start();
    goes(HOTEL, { a: 1, b: 1 });
    const free = FLOORS.flatMap((u, floor) =>
      (roomOf(u).halls?.locks ?? []).filter((l) => !l.open).map((l) => ({ floor, l })),
    );
    const came = new Set<number>();
    for (let k = 0; k < 12; k++) {
      me.rooms.keys.clear();
      town.now = k * 1.3;
      const roll = Math.sin(town.now * 37.1) * 0.5 + 0.5;
      const n = Math.floor(roll * free.length * 0.999);
      const { floor, l } = must("room", free[n]);
      expect(me.rooms.rent()).toBe(true);
      expect(me.rooms.rented).toMatchObject({ floor, number: l.number });
      came.add(n);
    }
    expect(came.size).toBeGreaterThan(4);
  });

  test("whoever keeps walking against its door kicks it in, and has to go on doing that", () => {
    const { me, town, goes } = start();
    const opens = vi.spyOn(town.systems.burglaries, "opens").mockImplementation(() => {});
    const { a, b, da, db } = LOCK.before;
    const inside = goes(FLOOR, { a: a + da * 0.3, b: b + db * 0.3 });
    const pushes = (seconds: number, way = 1) => {
      for (let t = 0; t < seconds; t += STEP) me.rooms.force(inside, da * way, db * way);
    };
    pushes(0.7);
    pushes(STEP / 2, -1);
    pushes(0.7);
    expect(inside.isOpen(LOCK)).toBe(false);
    expect(me.shake).toBe(0);
    pushes(0.15);
    expect(inside.isOpen(LOCK)).toBe(true);
    expect(opens.mock.calls).toEqual([[me.self, inside.unit, LOCK.number, true]]);
    expect(me.shake).toBe(0.35);
    expect(me.rooms.kick, "the next door begins at nothing").toBeLessThan(0.1);
  });

  test("they pick the lock in 5 seconds and search the room in 3, and begin again when they let go", () => {
    const { me, hero, town, goes } = start();
    const { burglaries } = town.systems;
    const opens = vi.spyOn(burglaries, "opens").mockImplementation(() => {});
    const searches = vi.spyOn(burglaries, "searches").mockImplementation(() => {});
    const { a, b, da, db } = LOCK.before;
    const inside = goes(FLOOR, { a: a - da * 1.05, b: b - db * 1.05 });
    expect(me.breaks(true), "too far from the door").toBe(false);
    goes(FLOOR, { a: a - da * 0.9, b: b - db * 0.9 });
    Object.assign(hero, { v: 2, dx: 0, dy: 0 });
    const holds = (seconds: number) => {
      for (let t = STEP; t < seconds; t += STEP) expect(me.breaks(true)).toBe(true);
    };
    /** The last bit of it, 0.2 seconds at most. */
    const ends = () => {
      for (let t = 0; t < 0.2 && me.breaking; t += STEP) expect(me.breaks(true)).toBe(true);
      expect(me.breaking).toBeNull();
    };
    holds(4.9);
    expect(hero.v).toBe(0);
    expect([hero.dx, hero.dy]).toEqual(inside.wayOnMap(da, db));
    expect(me.breaking?.part).toBeGreaterThan(0.9);
    expect(me.breaks(false)).toBe(false);
    expect(me.breaking).toBeNull();
    holds(4.9);
    expect(inside.isOpen(LOCK)).toBe(false);
    ends();
    expect(inside.isOpen(LOCK)).toBe(true);
    expect(opens.mock.calls).toEqual([[me.self, inside.unit, LOCK.number, false]]);
    // And then what lies in there.
    goes(FLOOR, searchSpot(LOCK));
    Object.assign(hero, { dx: 0.6, dy: 0.8 });
    holds(2.9);
    expect([hero.dx, hero.dy], "they look where they like").toEqual([0.6, 0.8]);
    expect(searches).not.toHaveBeenCalled();
    ends();
    expect(searches.mock.calls).toEqual([[me.self, inside.unit, LOCK.number]]);
  });

  test("costs nothing when there is none left", () => {
    const { me, town, goes } = start();
    me.score = 1_000_000;
    const inside = goes(HOTEL, payAt(HOTEL));
    const room = must("offer", me.offer()).goods.findIndex((g) => g.does === "room");
    const many = FLOORS.flatMap((u) => (roomOf(u).halls?.locks ?? []).filter((l) => !l.open));
    for (let k = 0; k < many.length; k++) {
      town.now += 1;
      expect(me.buy(room), `room ${k + 1} of ${many.length}`).toBe(true);
    }
    const { score } = me;
    expect(me.buy(room)).toBe(false);
    expect(me.score).toBe(score);
    expect(inside.unit.key).toBe(HOTEL.key);
  });
});

describe("between two floors", () => {
  test("the screen knows how high they are, and how dark it is halfway", () => {
    const { me, goes } = start();
    const mall = must(
      "mall",
      TOWERS.find((u) => !u.mall?.hotel && roomOf(u).halls?.lifts.some((l) => l.to === 1)),
    );
    const from = goes(mall, { a: 1, b: 1 });
    const lift = must(
      "escalator",
      from.room.halls?.lifts.find((l) => l.to === 1),
    );
    expect(me.between).toBeNull();
    me.ride(from, lift);
    const on = must("ride", me.lifting);
    const long = Math.abs(lift.out.a - lift.a);
    const at = (part: number) => {
      on.d = part * long;
      const { up, light } = must("between", me.between);
      return [up / LIFT.high, light].map((v) => Math.round(v * 100) / 100);
    };
    // Up: higher and darker until halfway, and then the other floor is below their feet.
    expect(at(-0.1)).toEqual([0, 1]);
    expect(at(0.25)).toEqual([0.25, 0.92]);
    expect(at(0.5)).toEqual([0, 0.12]);
    expect(at(0.75)).toEqual([0, 0.92]);
    // Down it is the other way round.
    on.lift = { ...lift, to: -1 };
    expect(at(0.25)).toEqual([0, 0.92]);
    expect(at(0.5)).toEqual([0.5, 0.12]);
    expect(at(0.75)).toEqual([0.25, 0.92]);
    me.hoist = { from, next: from, t: 0, long: 4 };
    const dark = (t: number) => {
      must("lift", me.hoist).t = t;
      return me.between;
    };
    expect(dark(0)).toEqual({ up: 0, light: 1 });
    expect(dark(1)?.light).toBeCloseTo(0.85);
    expect(dark(2)?.light).toBeCloseTo(0.1);
  });

  test("the steps carry them, faster when they walk along and back when they run", () => {
    const { me, hero, goes } = start();
    const mall = must(
      "mall",
      TOWERS.find((u) => !u.mall?.hotel && roomOf(u).halls?.lifts.some((l) => l.to === 1)),
    );
    const { lifts = [] } = roomOf(mall).halls ?? {};
    for (const lift of lifts.filter((l) => l.to === 1)) {
      const on = () => {
        const from = goes(mall, { a: lift.a + lift.da * 0.3, b: lift.b + 0.2 });
        me.ride(from, lift);
        return { from, ride: must("ride", me.lifting) };
      };
      const { from, ride } = on();
      const own = lift.stairs ? 0 : 1.5;
      const way = from.wayOnMap(lift.da, lift.db);
      const { steps } = hero;
      me.carry(() => 1);
      expect(ride.d).toBeCloseTo(0.3 + (own + 1) * STEP, 4);
      expect(hero.v).toBe(1);
      expect(hero.steps).toBeCloseTo(steps + STEP, 4);
      expect([hero.dx, hero.dy]).toEqual(way);
      const off = 0.2 * Math.exp(-STEP * 3);
      const [x, y] = from.toMap(lift.a + lift.da * ride.d, lift.b + off);
      expect(hero.x).toBeCloseTo(x, 4);
      expect(hero.y).toBeCloseTo(y, 4);
      me.carry(() => -0.4);
      expect([hero.dx, hero.dy], "slowly backwards").toEqual(way);
      me.carry(() => -0.6);
      expect([hero.dx, hero.dy]).toEqual(way.map((v) => -v));
      // To the end: from halfway they are on the other floor.
      const long = Math.abs(lift.out.a - lift.a);
      for (let k = 0; k < 3000 && me.lifting; k++) {
        me.carry(() => 1);
        expect(me.inside).toBe(ride.d < long / 2 ? from : ride.next);
      }
      expect(me.lifting).toBeNull();
      expect(me.inside?.unit.mall?.level).toBe(1);
      // Whoever walks back is off it where they came.
      const again = on();
      for (let k = 0; k < 30 && me.lifting; k++) me.carry(() => -5);
      expect(me.lifting).toBeNull();
      expect(me.inside).toBe(again.from);
    }
  });

  test("a lift takes longer for more floors, and halfway it is on the other one", () => {
    const { me, hero, goes } = start();
    const from = goes(HOTEL, { a: 1, b: 1 });
    me.lifts.goTo("Floor 99");
    expect(me.hoist, "there is no such floor").toBeNull();
    const names = me.lifts.floorsHere().map((g) => g.name);
    expect(names).toEqual(FLOORS.slice(1).map((_, k) => `Floor ${k + 2}`));
    for (const [k, name] of names.entries()) {
      goes(HOTEL, { a: 1, b: 1 });
      me.lifts.goTo(name);
      const long = Math.min(4, 1.2 + (k + 1) * 0.5);
      expect(me.hoist).toMatchObject({ from, t: 0 });
      expect(me.hoist?.long).toBeCloseTo(long);
      const on = must("lift", me.hoist);
      me.lifts.goTo("Lobby");
      expect(me.hoist, "it is on its way").toBe(on);
      hero.v = 2;
      while (me.hoist) {
        me.hoisted();
        expect(me.inside).toBe(on.t < long / 2 ? from : on.next);
        expect(on.t).toBeLessThan(long + 2 * STEP);
      }
      expect(hero.v).toBe(0);
      expect(on.t).toBeGreaterThanOrEqual(long - STEP);
      expect(me.inside?.unit.mall?.level).toBe(k + 1);
    }
    // And back down it is just as far.
    me.lifts.goTo("Lobby");
    expect(me.hoist?.long).toBeCloseTo(Math.min(4, 1.2 + names.length * 0.5));
  });

  test("they get on where they are, on both sides of its middle", () => {
    const { me, goes } = start();
    const mall = must(
      "mall",
      TOWERS.find((u) => !u.mall?.hotel && roomOf(u).halls?.lifts.some((l) => l.to === 1)),
    );
    const { lifts = [] } = roomOf(mall).halls ?? {};
    for (const lift of lifts.filter((l) => l.to === 1)) {
      const from = goes(mall, { a: lift.a + lift.da * 0.3, b: lift.b + 0.2 });
      me.ride(from, lift);
      expect(me.lifting?.d).toBeCloseTo(0.3);
      expect(me.lifting?.back).toBeCloseTo(0.25);
      expect(me.lifting?.off).toBeCloseTo(0.2);
    }
  });
});

describe("a till, a door and a chain", () => {
  test("only a teller of a bank minds the police", () => {
    const { me, town, hero, goes } = start();
    town.systems.banks.open = true;
    me.score = 300;
    me.law.heat = 2;
    const bank = must("bank", me.banks[0]);
    goes(bank, payAt(bank));
    expect(me.unwanted).toBe("wary");
    expect(me.teller()).toBeNull();
    me.law.heat = 0;
    expect(me.unwanted).toBeNull();
    expect(me.teller()).toBe(300);
    hero.down = 1;
    expect(me.teller(), "from the floor").toBeNull();
    hero.down = 0;
    me.law.heat = 2;
    const shop = sells("snack");
    goes(shop, payAt(shop));
    expect(me.unwanted).toBeNull();
    expect(me.teller()).toBeNull();
  });

  test("nobody pulls the chain of a big door from a car", () => {
    const { me, hero, town, goes } = start();
    const hall = must("warehouse", me.warehouses[0]);
    const chain = must("chain", roomOf(hall).halls?.depot).chain;
    goes(hall, chain);
    expect(me.gateHere()).toBe(hall);
    hero.down = 1;
    expect(me.gateHere()).toBeNull();
    hero.down = 0;
    hero.car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, hero.x, hero.y, 0);
    expect(me.gateHere()).toBeNull();
    hero.car = null;
    goes(hall, { a: chain.a, b: chain.b + 1.8 });
    expect(me.gateHere(), "too far from it").toBeNull();
    goes(hall, chain);
    // In a job it takes longer, and more hands.
    const job = vi.spyOn(town.systems.jobs, "sight").mockReturnValue({ work: {} } as never);
    expect(me.gateHere()).toBeNull();
    job.mockRestore();
    expect(me.openGate()).toBe(true);
    expect(me.gateHere(), "it is open").toBeNull();
    expect(me.openGate()).toBe(false);
  });
});

describe("through the hole in a wall", () => {
  test("they hear that everybody ran out of a shop, and see it only where they are", () => {
    const { me, goes } = start();
    const [here, there] = [sells("snack"), sells("clothes")];
    goes(there, { a: 1, b: 1 });
    const far = must("other shop", me.shops.get(there.key));
    const near = goes(here, { a: 1, b: 1 });
    const on = (s: Inside) => {
      const [panics, empties] = [vi.spyOn(s, "panic"), vi.spyOn(s.comings, "empties")];
      return () => {
        const said = [panics.mock.calls.length, empties.mock.calls.length];
        panics.mockClear();
        empties.mockClear();
        return said;
      };
    };
    const [ofNear, ofFar] = [on(near), on(far)];
    const [x, y] = near.toMap(2, 2);
    me.hearsOf(near.id, x, y);
    expect(ofNear(), "they see it happen").toEqual([1, 0]);
    expect(ofFar()).toEqual([0, 0]);
    // It goes on in there already.
    expect(near.comings.stirred).toBeGreaterThan(0);
    me.hearsOf(near.id, x, y);
    expect(ofNear()).toEqual([0, 1]);
    me.hearsOf(far.id, x, y);
    expect(ofFar(), "it is over when they come there").toEqual([0, 1]);
    // From the street, through the hole.
    me.inside = null;
    me.holes.hole = far;
    far.comings.stirred = 0;
    me.hearsOf(far.id, x, y);
    expect(ofFar()).toEqual([1, 0]);
    me.hearsOf(12345, x, y);
    expect([...ofNear(), ...ofFar()]).toEqual([0, 0, 0, 0]);
  });

  test("they reach the chain of a big door too", () => {
    const { me, goes } = start();
    const hall = must("warehouse", me.warehouses[0]);
    const chain = must("chain", roomOf(hall).halls?.depot).chain;
    const inside = goes(hall, chain);
    me.inside = null;
    expect(me.gateHere(), "from the street").toBeNull();
    me.holes.hole = inside;
    expect(me.gateHere()).toBe(hall);
  });
});

test("glass that breaks scares a shop, and whoever is in there with them knows who did it", () => {
  const { me, town, goes } = start();
  const breaks = vi.spyOn(town, "tearDown").mockImplementation(() => {});
  const foe = { x: 1, y: 2 } as never;
  vi.spyOn(me, "foeIn").mockReturnValue(foe);
  const inside = goes(sells("snack"), { a: 1, b: 1 });
  const panics = vi.spyOn(inside, "panic").mockImplementation(() => {});
  const [x, y] = inside.toMap(inside.unit.wide / 2, 0);
  const panes = inside.panesNear(inside.toRoom(x, y), 4).length;
  expect(panes).toBeGreaterThan(0);
  const foes = () => {
    panics.mockClear();
    breaks.mockClear();
    expect(me.cracks(x, y, 4, 0, 0)).toBe(panes);
    expect(breaks).toHaveBeenCalledTimes(panes);
    return panics.mock.calls.map(([, what, who, does]) => [what, who, does]);
  };
  expect(foes()).toEqual(Array(panes).fill(["blow", foe, "runs"]));
  me.inside = null;
  expect(foes(), "from the street").toEqual(Array(panes).fill(["blow", null, "runs"]));
  vi.spyOn(me, "hall", "get").mockReturnValue({} as never);
  expect(me.cracks(x, y, 4, 0, 0), "from a station").toBe(0);
});

describe("straight to a door", () => {
  const units = all.flatMap((h) => unitsOf(city, h));
  /** Metres to its front. A mall and such have doors on every side. */
  const front = (u: Unit, x: number, y: number) => {
    const { a, b } = inUnit(u, x, y);
    const out = (v: number, most: number) => (v < 0 ? -v : Math.max(0, v - most));
    return Math.hypot(out(a, u.wide), u.mall ? out(b, u.deep) : b);
  };
  const rises = (far: readonly number[]) => expect(far).toEqual([...far].sort((p, q) => p - q));

  test("of the closest shop of a kind, on foot, and then of another one", () => {
    const kinds = [...new Set(SHOPS.map((u) => u.kind.id))].slice(0, 6);
    for (const [far, knowsAll] of [
      [0, false],
      [700, false],
      [700, true],
    ] as const) {
      const { me, hero } = start();
      if (knowsAll) expect(me.open.length).toBe(units.length);
      for (const kind of kinds) {
        Object.assign(hero, { x: HERE.x + far, y: HERE.y - far });
        const { x, y } = hero;
        must("ways to travel", me.travels).now = { kind: "ride" } as Way;
        const own = units.filter((u) => u.kind.id === kind).map((u) => front(u, x, y));
        const spot = must("door", me.shopDoor(kind));
        const unit = must(kind, me.visit(kind));
        expect(front(unit, x, y)).toBeCloseTo(Math.min(...own.filter((d) => d > 6)), 3);
        expect(me.travels?.now, "off the tram").toBeNull();
        if (Math.min(...own) > 6) expect(hero).toMatchObject(spot);
        const at = inUnit(unit, hero.x, hero.y);
        expect(at.a).toBeCloseTo(roomOf(unit).door, 3);
        expect(at.b).toBeCloseTo(-2, 3);
        expect([hero.dx, hero.dy]).toEqual([-unit.uy, unit.ux]);
        expect([hero.v, hero.h, hero.car]).toEqual([0, 0, null]);
        if (own.length > 1) expect(me.visit(kind)?.key).not.toBe(unit.key);
      }
      expect(me.shopDoor("no such kind")).toBeNull();
      expect(me.visit("no such kind")).toBeNull();
    }
  });

  test("of a mall, four metres before it, with their face to it", () => {
    const { me, hero } = start();
    for (const u of TOWERS.slice(0, 8)) {
      const [door] = roomOf(u).halls?.exits ?? [];
      expect(me.visitMall(u.key)).toBe(true);
      const at = inUnit(u, hero.x, hero.y);
      expect(at.a).toBeCloseTo(must("door", door).a, 3);
      expect(at.b).toBeCloseTo(must("door", door).b - 4, 3);
      expect([hero.dx, hero.dy]).toEqual([-u.uy, u.ux]);
    }
    const { x, y } = hero;
    expect(me.visitMall("no such mall")).toBe(false);
    expect([hero.x, hero.y]).toEqual([x, y]);
  });

  test("to a food cart, on the side where they sell", () => {
    const { me, hero } = start();
    expect(me.visitCart("cart-hotdog")).toBe(true);
    me.near.look(hero.x, hero.y);
    const c = must("cart", me.cart());
    const [ex, ey] = [hero.x - c.x, hero.y - c.y];
    expect(ex * c.dx + ey * c.dy).toBeCloseTo(0, 3);
    expect(ey * c.dx - ex * c.dy).toBeCloseTo(cartSize(c.vendor)[1] / 2 + 0.9, 3);
    // They look at it.
    expect(ex * hero.dx + ey * hero.dy).toBeLessThan(0);
    expect(me.visitCart("no such cart")).toBe(false);
  });

  test("the closest comes first, wherever they are", () => {
    const { me, hero } = start();
    for (const [dx, dy] of [
      [0, 0],
      [800, -600],
      [-900, 700],
    ] as const) {
      const [x, y] = [HERE.x + dx, HERE.y + dy];
      Object.assign(hero, { x, y });
      for (const list of [me.warehouses, me.hospitals, me.stations, me.banks]) {
        expect(list.length).toBeGreaterThan(0);
        rises(list.map((u) => front(u, x, y)));
      }
      rises(
        me.dens.map((u) => {
          const [ex, ey] = denDoor(u, 0);
          return Math.hypot(x - ex, y - ey);
        }),
      );
      for (const hotel of me.hotels) {
        const same = me.towers.filter((u) => u.mall?.hotel && u.title.name === hotel.title.name);
        const far = (u: Unit) => Math.hypot(u.x - x, u.y - y);
        expect(far(hotel)).toBe(Math.min(...same.map(far)));
      }
    }
    const kinds = me.malls.map(({ mall }) => mall ?? {});
    expect(kinds.length).toBeGreaterThan(0);
    const others = ["hotel", "bank", "civic", "warehouse", "den"];
    for (const mall of kinds) {
      expect(others.filter((k) => mall[k as keyof typeof mall])).toEqual([]);
    }
  });

  test("every shop is known once they looked into every house, a few at a time", () => {
    const { me } = start();
    me.explore(all.length - 1);
    expect(me.everyShop).toBeNull();
    expect(me.unexplored).toHaveLength(1);
    me.explore(1);
    expect(me.everyShop).toHaveLength(units.length);
    const known = me.everyShop;
    me.explore(1);
    expect(me.everyShop).toBe(known);
  });
});

test("the closest of every kind of hotel, and never the one they are in", () => {
  const { me } = start();
  const names = me.hotels.map((u) => u.title.name);
  expect(new Set(names).size).toBe(names.length);
  expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  const [own] = me.hotels;
  me.goesInto(must("hotel", own));
  expect(me.hotels).not.toContain(own);
});
