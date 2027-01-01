/**
 * What somebody can do in a building, and when they cannot: on the floor, in a car, in a lift, on a stool or in bed. And what the screen
 * shows of it: how high on an escalator, the name of a shop, the number of their room. Mostly without a single step, so it is quick.
 */
import { describe, expect, test, vi } from "vitest";
import { levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { FLEET } from "../drive/vehicles";
import { searchSpot } from "../features/burglary/rules";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS } from "../people/arms";
import { type Friend, mealOf } from "../people/health";
import { cartSize } from "../shops/carts";
import { across, BAYS, BOARD, CONTROL, denDoor, GO } from "../shops/den";
import { levelsOf, roomOf, towerOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import type { Effect } from "../shops/kind";
import { LIFT } from "../shops/mall";
import { withUse } from "../shops/odds";
import { stuffKey } from "../shops/pieces";
import type { Point, Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf, unitsOf } from "../shops/units";
import { OWN } from "../shops/wear";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { LASTS, MOST } from "./drink";
import { noGarage, PLACES } from "./garage";
import { isWeapon } from "./supplies";
import { PLAIN, testSpot } from "./testspot";
import { noOwn, noShared } from "./upgrades";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const rides = Rides.of(city);

/** Somebody on the street, with nobody around. */
function start() {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const me = new World(flow, HERE.x, HERE.y, parkedIn, undefined, rides);
  me.town.police.strength = "off";
  /** In this shop at once, on their feet. */
  const goes = (unit: Unit, { a, b }: Point): Inside => {
    me.goesInto(unit);
    const [x, y] = onMapOf(unit, a, b);
    Object.assign(me.hero, { x, y, v: 0 });
    return me.inside as Inside;
  };
  return { me, hero: me.hero, town: me.town, goes };
}
type Me = ReturnType<typeof start>;
/** Where somebody is on their way with a tram, a train or a bus. */
type Way = NonNullable<World["travels"]>["now"];
const mid = ({ a0, a1, b0, b1 }: Rect): Point => ({ a: (a0 + a1) / 2, b: (b0 + b1) / 2 });
function must<T>(what: string, one: T | null | undefined): T {
  if (one === null || one === undefined) throw new Error(`There is no ${what}`);
  return one;
}
const all = [...new Flow(city).finder.everyHouse()];
const SHOPS = all.flatMap((h) => unitsOf(city, h)).filter((u) => !u.mall);
const TOWERS = all.flatMap((h) => {
  const tower = towerOf(city, h);
  return tower ? levelsOf(tower).slice(0, 1) : [];
});
const sells = (does: Effect) =>
  must(
    `shop with ${does}`,
    // A drink and a pair of number plates only get their use at the till.
    SHOPS.find(
      (u) => u.kind.goods.some((g) => withUse(g).does === does) && roomOf(u).tills.length > 0,
    ),
  );
const payAt = (u: Unit) => must("till", roomOf(u).tills[0]).pay;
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
const HALL = must(
  "casino",
  SHOPS.find((u) => levelOf(u) !== null && placesOf(roomOf(u)).length > 0),
);
/** On a stool, before the first machine that is free. */
function sits({ me, goes }: Me) {
  const at = must("stool", placesOf(roomOf(HALL))[0]?.stools[0]);
  goes(HALL, { a: at.a - at.da * 0.4, b: at.b - at.db * 0.4 });
  expect(me.play()).toBe(true);
}
/** What keeps somebody from doing nearly everything. Each gives back how it ends again. */
const BUSY: Record<string, (t: Me) => () => void> = {
  "on the floor": ({ hero }) => {
    hero.down = 1;
    return () => {
      hero.down = 0;
    };
  },
  "in the lift": ({ me }) => {
    const on = must("floor", me.inside);
    me.hoist = { from: on, next: on, t: 0, long: 2 };
    return () => {
      me.hoist = null;
    };
  },
  "in bed": ({ me }) => {
    const [bed] = ward(me).beds;
    me.inBed = { shop: must("floor", me.inside), bed: must("bed", bed), t: 0, mends: null };
    return () => {
      me.inBed = null;
    };
  },
};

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

describe("what is for sale", () => {
  test("nothing, for who is not on their feet", () => {
    const t = start();
    const shop = sells("snack");
    t.goes(shop, payAt(shop));
    expect(t.me.offer()?.shop).toBe(shop.title.name);
    for (const [how, busy] of Object.entries(BUSY)) {
      const ends = busy(t);
      expect(t.me.offer(), how).toBeNull();
      ends();
    }
    const other = start();
    sits(other);
    other.goes(shop, payAt(shop));
    expect(other.me.offer(), "on a stool").toBeNull();
  });

  test("at every side of a food cart, and a bit further away nothing", () => {
    const { me, hero, town } = start();
    const at = must("cart", me.cartSpot("cart-hotdog"));
    Object.assign(hero, { x: at.x, y: at.y });
    me.near.look(hero.x, hero.y);
    const cart = must("cart", me.cart());
    const [long, wide] = cartSize(cart.vendor);
    const along = (a: number, b: number) => {
      Object.assign(hero, {
        x: cart.x + cart.dx * a - cart.dy * b,
        y: cart.y + cart.dy * a + cart.dx * b,
      });
      return me.cart() === cart;
    };
    for (const side of [-1, 1]) {
      expect(along(side * (long / 2 + 1.4), 0)).toBe(true);
      expect(along(side * (long / 2 + 1.6), 0)).toBe(false);
      expect(along(0, side * (wide / 2 + 1.4))).toBe(true);
      expect(along(0, side * (wide / 2 + 1.6))).toBe(false);
    }
    along(0, wide / 2 + 1);
    expect(me.place()?.name).toBe(cart.vendor.name);
    hero.swims = true;
    expect(me.cart()).toBeNull();
    hero.swims = false;
    hero.down = 1;
    expect(me.cart()).toBeNull();
    hero.down = 0;
    expect(me.cart()).toBe(cart);
    const { x, y } = hero;
    hero.car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, x, y, 0);
    expect(me.cart(), "from a car").toBeNull();
    hero.car = null;
    me.goesInto(sells("snack"));
    Object.assign(hero, { x, y });
    expect(me.cart(), "from a shop").toBeNull();
    me.inside = null;
    must("ways to travel", me.travels).now = { kind: "ride" } as Way;
    expect(me.cart(), "from a tram").toBeNull();
  });

  test("at each place of the garage, by its number, and nobody gives back what they just bought", () => {
    const { me, town, goes } = start();
    const den = must("safehouse", me.dens[0]);
    /** `bought`: tonight, so they can still give it back. */
    const owned = (bought: boolean) => {
      const places = [...noGarage()];
      if (bought) places[1] = { name: "mulligan", colour: [1, 2, 3], stands: "in", paid: 2500 };
      town.garage = { places, day: false };
    };
    owned(false);
    for (const [k, bay] of BAYS.entries()) {
      goes(den, { a: across(den, 10), b: mid(bay).b });
      expect(me.offer()).toMatchObject({ shop: "Garage", slogan: `Place ${k + 1} of ${PLACES}` });
    }
    const back = () => {
      goes(den, { a: across(den, 10), b: mid(BAYS[1] as Rect).b });
      return me.offer()?.goods.find((g) => g.gives);
    };
    expect(back()).toBeUndefined();
    town.now += 10;
    owned(true);
    expect(back()?.soon, "right after it came").toBe(true);
    town.now += 1.1;
    expect(back()?.soon, "a moment later").toBeUndefined();
    // Sold, and another one comes: then it waits again.
    owned(false);
    expect(back()).toBeUndefined();
    town.now += 5;
    owned(true);
    expect(back()?.soon).toBe(true);
  });

  test("a till knows what they have on them", () => {
    const { me, town } = start();
    me.vitals.health = 61;
    const { gear } = me;
    const plain = { health: 61, armour: 0, gear, carry: town.carry, car: null, shoes: false };
    expect(me.buyer).toEqual(plain);
    const car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, HERE.x + 5, HERE.y, 0);
    me.last = car;
    me.style.shoes = 1.12;
    expect(me.buyer).toEqual({ ...plain, car: car.vehicle.label, shoes: true });
    town.remove(car);
    expect(me.buyer.car, "it is gone").toBeNull();
  });
});

describe("buying", () => {
  test("in the colour they have on in a room, for on top and not for their legs", () => {
    const { me, goes } = start();
    me.colour = [9, 8, 7];
    for (const does of ["clothes", "trousers"] as const) {
      const shop = sells(does);
      goes(shop, payAt(shop));
      const n = must("offer", me.offer()).goods.findIndex((g) => g.does === does);
      expect(me.wears(3), "nothing picked").toBe(false);
      me.score = 5000;
      expect(me.buy(n)).toBe(true);
      expect(me.fitting?.own).toEqual(does === "clothes" ? [9, 8, 7] : OWN.legs);
      me.putsBack();
    }
  });

  test("another colour for a car, also when it is only sold in one", () => {
    const { me, town, goes } = start();
    const shop = sells("paint");
    const paints = (name: string) => {
      const vehicle = must(
        name,
        FLEET.find((v) => v.name === name),
      );
      const [first] = must("colour", vehicle.colours[0]);
      const car = town.free(vehicle, [...first], 0.4, HERE.x + 5, HERE.y, 0);
      me.last = car;
      me.score = 5000;
      goes(shop, payAt(shop));
      const n = must("offer", me.offer()).goods.findIndex((g) => g.does === "paint");
      expect(me.buy(n)).toBe(true);
      const { colour } = car;
      town.remove(car);
      return { colour, first, sold: vehicle.colours.map(([c]) => c.join()) };
    };
    const many = must(
      "car",
      FLEET.find((v) => v.colours.length > 2),
    ).name;
    const { colour, first, sold } = paints(many);
    expect(sold).toContain(colour.join());
    expect(colour).not.toEqual(first);
    // Which one: by the clock, and each of the others can come out.
    const others = sold.filter((c) => c !== first.join());
    const came = Array.from({ length: 24 }, (_, k) => {
      town.now = k * 1.3;
      const roll = Math.sin(town.now * 53.3) * 0.5 + 0.5;
      const own = paints(many).colour.join();
      expect(own).toBe(others[Math.floor(roll * others.length * 0.999)]);
      return own;
    });
    expect(new Set(came).size).toBeGreaterThan(1);
    const one = must(
      "car",
      FLEET.find((v) => v.colours.length === 1),
    ).name;
    for (const now of [3, 40, 77]) {
      town.now = now;
      const [r, g, b] = paints(one).colour;
      const roll = Math.sin(now * 53.3) * 0.5 + 0.5;
      expect([r, g, b]).toEqual([120, 60 + roll * 120, 200]);
    }
  });

  test("a bed costs nothing when all of them are taken", () => {
    const { me, goes } = start();
    const { floor, beds } = ward(me);
    const at = must(
      "bed",
      beds.find((b) => b.mends),
    );
    const inside = goes(floor, at.outs[0]);
    me.vitals.health = 20;
    me.score = 500;
    me.friends = beds.map((b, k) => lies(inside, b, k));
    expect(me.offer()?.goods[0]?.does).toBe("patch");
    expect(me.buy(0)).toBe(false);
    expect(me.score).toBe(500);
    expect(me.inBed).toBeNull();
    // A friend in another building does not take a bed.
    me.friends = me.friends.map((f) => ({ ...f, shop: inside.id + 1 }));
    expect(me.buy(0)).toBe(true);
    expect(me.score).toBeLessThan(500);
  });
});

/** The floor of the closest hospital where somebody is patched up. */
function ward(me: World) {
  const floors = levelsOf(must("hospital", me.hospitals[0]?.mall));
  const floor = must(
    "ward",
    floors.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.mends)),
  );
  return { floor, beds: roomOf(floor).halls?.care?.beds ?? [] };
}
/** A friend who is right there in that shop. */
const lies = (inside: Inside, { a, b }: Point, k: number, state = "bed"): Friend => {
  const [x, y] = inside.toMap(a, b);
  return { id: `f${k}`, name: "Al", x, y, h: 0, z: 0, state, shop: inside.id } as unknown as Friend;
};

describe("beds", () => {
  test("a full cell still takes them, on their feet, and a full hospital does not", () => {
    for (const [what, takes] of [
      ["police", true],
      ["hospital", false],
    ] as const) {
      const { me } = start();
      const house = must(what, (takes ? me.stations : me.hospitals)[0]);
      const floors = levelsOf(must("floors", house.mall));
      const floor = must(
        "floor with beds",
        floors.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.wakes)),
      );
      me.goesInto(floor);
      const inside = must("floor", me.inside);
      me.inside = null;
      me.friends = (inside.room.halls?.care?.beds ?? []).map((b, k) => lies(inside, b, k));
      expect(me.wakeIn(house), what).toBe(takes);
      expect(me.inBed).toBeNull();
      expect(me.gown).toBe(takes ? "suit" : null);
      expect(me.inside).toBe(takes ? inside : null);
      if (takes) {
        // Beside the bed of somebody else.
        const other = must(
          "bed",
          inside.room.halls?.care?.beds.find((b) => b.wakes),
        );
        expect([me.hero.x, me.hero.y]).toEqual(inside.toMap(other.outs[0].a, other.outs[0].b));
      }
      me.friends = [];
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed).not.toBeNull();
      expect(me.gown).toBe(takes ? "suit" : "gown");
    }
  });

  test("whoever is brought in never wakes up in a bed that is only for being patched up", () => {
    const { me, town } = start();
    const house = must("hospital", me.hospitals[0]);
    for (let k = 0; k < 12; k++) {
      town.now = k * 1.7;
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed?.bed.wakes).toBe(true);
    }
    expect(me.wakeIn(sells("snack")), "a shop has none").toBe(false);
  });

  test("nor in one where somebody lies all day, and never when all of them are like that", () => {
    const { me, town } = start();
    const house = must("hospital", me.hospitals[0]);
    expect(me.wakeIn(house)).toBe(true);
    const { shop } = must("bed", me.inBed);
    const beds = (shop.room.halls?.care?.beds ?? []).filter((b) => b.wakes);
    expect(beds.length).toBeGreaterThan(1);
    const free = must("last bed", beds.at(-1));
    /** Somebody who only lies there. */
    const stays = ({ a, b }: Point) => ({ a, b }) as never;
    shop.people.length = 0;
    shop.people.push(...beds.filter((b) => b !== free).map(stays));
    for (let k = 0; k < 8; k++) {
      town.now = k * 1.7;
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed?.bed).toBe(free);
    }
    me.getOutOfBed();
    shop.people.push(stays(free));
    expect(me.wakeIn(house)).toBe(false);
    expect(me.inBed).toBeNull();
  });

  test("they wake up on the floor that has beds for it, whichever floor they are brought to", () => {
    const { me } = start();
    const isWard = (u: Unit) => roomOf(u).halls?.care?.beds.some((b) => b.wakes) === true;
    const houses = [...me.hospitals, ...me.stations].map((u) => levelsOf(must("floors", u.mall)));
    const floors = must(
      "house with another floor too",
      houses.find((all) => all.some(isWard) && !all.every(isWard)),
    );
    const other = must(
      "floor without beds",
      floors.find((u) => !isWard(u)),
    );
    expect(me.wakeIn(other)).toBe(true);
    expect(me.inside?.unit.key).toBe(floors.find(isWard)?.key);
  });

  test("also when they are upstairs, and not on the ground floor as in every house so far", () => {
    const { me } = start();
    const real = must(
      "house with two floors",
      [...me.hospitals, ...me.stations].find((u) => u.mall?.civic?.site.plans.length === 2),
    );
    const mall = must("floors", real.mall);
    const { site } = must("site", mall.civic);
    // The same house with its ground floor on top.
    const upside = {
      ...site,
      plans: [...site.plans].reverse(),
      fits: [...site.fits].reverse(),
    };
    const house = { ...real, mall: { ...mall, civic: { ...mall.civic, site: upside } } } as Unit;
    const wakes = levelsOf(must("floors", house.mall)).map(
      (u) => (roomOf(u).halls?.care?.beds ?? []).filter((b) => b.wakes).length,
    );
    expect(wakes[0]).toBe(0);
    expect(wakes[1]).toBeGreaterThan(0);
    expect(me.wakeIn(house)).toBe(true);
    expect(me.inBed).not.toBeNull();
    expect(me.inside?.unit.mall?.level).toBe(1);
  });

  test("nobody is still in bed when they are put somewhere else, or when a new day begins", () => {
    const { me, hero } = start();
    const house = must("hospital", me.hospitals[0]);
    for (const [how, goes] of [
      ["sent", () => me.send({ x: HERE.x, y: HERE.y })],
      ["a new day", () => me.dawn(HERE.x, HERE.y)],
    ] as const) {
      expect(me.wakeIn(house), how).toBe(true);
      expect(me.inBed, how).not.toBeNull();
      goes();
      expect(me.inBed, how).toBeNull();
      expect(me.inside, how).toBeNull();
      expect(Math.hypot(hero.x - HERE.x, hero.y - HERE.y), how).toBeLessThan(20);
    }
  });

  test("which one they wake up in is up to the clock, and each can come out", () => {
    const { me, town } = start();
    const house = must("hospital", me.hospitals[0]);
    expect(me.wakeIn(house)).toBe(true);
    const { shop } = must("bed", me.inBed);
    shop.people.length = 0;
    const free = (shop.room.halls?.care?.beds ?? []).filter((b) => b.wakes);
    const came = new Set<number>();
    for (let k = 0; k < 40; k++) {
      town.now = k * 1.3;
      const roll = Math.sin(town.now * 37.1) * 0.5 + 0.5;
      const n = Math.floor(roll * free.length * 0.999);
      expect(me.wakeIn(house)).toBe(true);
      expect(me.inBed?.bed, `at ${town.now}`).toBe(free[n]);
      came.add(n);
    }
    expect(came.size).toBe(free.length);
  });

  test("they lie still at first, and then get up on the side they walk to", () => {
    const { me, hero } = start();
    const house = must("hospital", me.hospitals[0]);
    const wakes = () => {
      hero.v = 3;
      expect(me.wakeIn(house)).toBe(true);
      return must("bed", me.inBed);
    };
    const { shop, bed } = wakes();
    expect([hero.x, hero.y]).toEqual(shop.toMap(bed.a, bed.b));
    expect([hero.dx, hero.dy]).toEqual(shop.wayOnMap(bed.da, bed.db));
    expect(hero.v).toBe(0);
    // A thumb that is still down does nothing for 0.8 seconds.
    for (let t = 2 * STEP; t < 0.79; t += STEP) me.rest([1, 0, 1]);
    expect(me.inBed).not.toBeNull();
    for (let k = 0; k < 30; k++) me.rest([1, 0, 0.29]);
    expect(me.inBed, "they hardly push").not.toBeNull();
    me.rest([1, 0, 0.35]);
    expect(me.inBed).toBeNull();
    expect(me.getOutOfBed(), "they are out already").toBe(false);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const on = wakes();
      const [x, y] = [hero.x, hero.y];
      const sides = on.bed.outs.map(({ a, b }) => on.shop.toMap(a, b));
      const over = ([px, py]: readonly [number, number]) => (px - x) * dx + (py - y) * dy;
      expect(me.getOutOfBed(dx, dy)).toBe(true);
      expect(sides).toContainEqual([hero.x, hero.y]);
      expect(over([hero.x, hero.y])).toBe(Math.max(...sides.map(over)));
    }
  });

  test("whoever was brought in leaves by the front door, and a visitor does not", () => {
    const { me, hero, goes } = start();
    const { floor } = ward(me);
    goes(floor, { a: 1, b: 1 });
    expect(me.discharge()).toBe(false);
    expect(me.inside).not.toBeNull();
    const house = must("hospital", me.hospitals[0]);
    expect(me.wakeIn(house)).toBe(true);
    expect(me.discharge()).toBe(true);
    expect([me.inside, me.inBed, me.gown]).toEqual([null, null, null]);
    expect([hero.dx, hero.dy]).toEqual([house.uy, -house.ux]);
    expect(inUnit(house, hero.x, hero.y).b).toBeCloseTo(-1.5);
  });

  test("nobody is patched up in a cell, nor for a scratch, and somebody asleep in there is no friend", () => {
    const { me, goes } = start();
    const cells = levelsOf(must("floors", must("station", me.stations[0]).mall));
    const cell = must(
      "floor with cells",
      cells.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.wakes)),
    );
    const patches = () => me.offer()?.goods.some((g) => g.does === "patch") === true;
    me.vitals.health = 20;
    const [bunk] = (roomOf(cell).halls?.care?.beds ?? []).filter((b) => b.wakes);
    goes(cell, must("bunk", bunk));
    expect(patches()).toBe(false);
    const { floor, beds } = ward(me);
    const at = must(
      "bed",
      beds.find((b) => b.mends),
    );
    const inside = goes(floor, at);
    expect(patches()).toBe(true);
    me.vitals.health = 99.1;
    expect(patches()).toBe(false);
    me.vitals.health = 98.9;
    expect(patches()).toBe(true);
    inside.people.push(...beds.map(({ a, b }) => ({ a, b }) as never));
    me.score = 1000;
    expect(me.buy(0)).toBe(true);
    expect(me.inBed?.bed).toEqual(at);
  });

  test("whoever is patched up lies down in the closest one that is free", () => {
    const { me, goes } = start();
    const { floor, beds } = ward(me);
    const all = beds.filter((b) => b.mends);
    expect(all.length).toBeGreaterThan(1);
    me.score = 10_000;
    for (const [k, bed] of all.entries()) {
      const inside = goes(floor, bed);
      me.friends = [];
      me.vitals.health = 20;
      expect(me.buy(0), `bed ${k + 1}`).toBe(true);
      // Equal and not the same: the room can be worked out again in between.
      expect(me.inBed?.bed).toEqual(bed);
      me.getOutOfBed();
      // With a friend in it the next closest.
      goes(floor, bed);
      me.friends = [lies(inside, bed, k)];
      const far = (b: Point) => Math.hypot(b.a - bed.a, b.b - bed.b);
      const next = all.filter((b) => b !== bed).sort((p, q) => far(p) - far(q))[0];
      expect(me.buy(0)).toBe(true);
      expect(far(must("bed", me.inBed?.bed))).toBeCloseTo(far(must("bed", next)));
      me.getOutOfBed();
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

describe("a stool", () => {
  test("is only there for who stands before one, and nobody else plays", () => {
    const t = start();
    const { me, town, goes } = t;
    expect(me.play(), "on the street").toBe(false);
    goes(sells("snack"), { a: 1, b: 1 });
    expect(me.play(), "in a shop").toBe(false);
    const throws = vi.spyOn(town.systems.casinos, "throws");
    const bets = vi.spyOn(town.systems.casinos, "ask");
    me.score = 100;
    me.throwDice(1, [0]);
    expect(me.bet(1, 5)).toBe(false);
    expect(me.cough()).toBe(false);
    expect(throws).not.toHaveBeenCalled();
    expect(bets).not.toHaveBeenCalled();
    sits(t);
    expect(me.gameHere(), "they sit already").toBeNull();
    me.throwDice(1, [0]);
    expect(throws).toHaveBeenCalledTimes(1);
    expect(me.bet(1, 5)).toBe(true);
    expect(me.bet(1, 101), "more than they have").toBe(false);
    expect(bets).toHaveBeenCalledTimes(1);
    expect(me.getUpFromTable()).toBe(true);
    expect(me.getUpFromTable()).toBe(false);
  });

  test("a friend gets theirs for themselves, in this shop and only when they play", () => {
    const { me, goes } = start();
    const inside = goes(HALL, { a: 1, b: 1 });
    const clear = vi.spyOn(inside, "clear");
    const stool = must("stool", placesOf(inside.room)[0]?.stools[0]);
    const friend = (state: string, more: object = {}) => {
      me.friends = [{ ...lies(inside, stool, 1, state), ...more }];
      me.makesRoom();
      const { length } = clear.mock.calls;
      clear.mockClear();
      return length;
    };
    expect(friend("plays")).toBe(1);
    expect(friend("bets")).toBe(1);
    expect(friend("stand")).toBe(0);
    expect(friend("plays", { shop: inside.id + 1 })).toBe(0);
    const [x, y] = inside.toMap(-50, -50);
    expect(friend("plays", { x, y }), "at no stool").toBe(0);
  });
});

describe("in a casino", () => {
  /** Right on the first stool, but on their feet. */
  function beside(t: Me) {
    const place = must("place", placesOf(roomOf(HALL))[0]);
    const stool = must("stool", place.stools[0]);
    return { place, stool, inside: t.goes(HALL, stool) };
  }

  test("they get the stool they stand at, unless a friend sits there or the machine broke", () => {
    const t = start();
    const { me, town } = t;
    const { place, stool, inside } = beside(t);
    const isTheirs = () => {
      const game = me.gameHere();
      return game?.place.n === place.n && game.stool === 0;
    };
    expect(isTheirs()).toBe(true);
    me.friends = [lies(inside, stool, 1, "plays")];
    expect(isTheirs(), "a friend sits there").toBe(false);
    me.friends = me.friends.map((f) => ({ ...f, shop: inside.id + 1 }));
    expect(isTheirs(), "that friend is in another shop").toBe(true);
    me.friends = [lies(inside, { a: stool.a + 0.6, b: stool.b }, 1, "plays")];
    expect(isTheirs(), "that friend sits beside it").toBe(true);
    me.friends = [];
    town.stands.taken.add(stuffKey(HALL, HALL, place.thing));
    expect(me.gameHere()?.place.n, "it is broken").not.toBe(place.n);
    town.stands.taken.delete(stuffKey(HALL, HALL, place.thing));
    for (const [how, busy] of Object.entries(BUSY)) {
      const ends = busy(t);
      expect(me.gameHere(), how).toBeNull();
      ends();
    }
    const lift = { a: 0, b: 0, da: 1, db: 0, to: 1, out: { a: 5, b: 0, da: 1, db: 0 } };
    me.lifting = { from: inside, next: inside, lift, d: 1, back: 0, off: 0 };
    expect(me.gameHere(), "on an escalator").toBeNull();
    me.lifting = null;
    expect(isTheirs()).toBe(true);
  });

  test("on the stool they stay where they are, until the machine says nothing for three seconds", () => {
    const t = start();
    const { me, hero, town } = t;
    const view = vi.spyOn(town.systems.casinos, "view").mockReturnValue({} as never);
    const stands = vi.spyOn(town.systems.casinos, "stand");
    const { stool, inside } = beside(t);
    expect(me.table, "nobody sits yet").toBeNull();
    expect(me.play()).toBe(true);
    expect(me.table).not.toBeNull();
    const there = inside.toMap(stool.a, stool.b);
    const steps = (seconds: number) => {
      for (let k = 0; k < Math.round(seconds / STEP); k++) me.playing();
    };
    Object.assign(hero, { x: 0, y: 0, v: 3, dx: 0, dy: 0 });
    me.inside = null;
    steps(STEP);
    expect([hero.x, hero.y]).toEqual(there);
    expect([hero.dx, hero.dy]).toEqual(inside.wayOnMap(stool.da, stool.db));
    expect(hero.v).toBe(0);
    expect(me.inside).toBe(inside);
    steps(10);
    expect(me.seat?.t).toBeGreaterThan(10);
    expect(me.seat?.idle).toBe(0);
    view.mockReturnValue(null);
    steps(2.9);
    expect(me.seat).not.toBeNull();
    // It said something again, so it counts from the beginning.
    view.mockReturnValue({} as never);
    steps(STEP);
    view.mockReturnValue(null);
    steps(2.9);
    expect(me.seat).not.toBeNull();
    expect(stands).not.toHaveBeenCalled();
    steps(0.2);
    expect(me.seat).toBeNull();
    expect(stands).toHaveBeenCalledTimes(1);
    expect([hero.x, hero.y], "beside it").not.toEqual(there);
    expect(Math.hypot(hero.x - there[0], hero.y - there[1])).toBeLessThan(2);
  });

  test("whoever plays at a machine that breaks gets up at once", () => {
    const t = start();
    const { me, town } = t;
    vi.spyOn(town.systems.casinos, "view").mockReturnValue({} as never);
    const { place } = beside(t);
    expect(me.play()).toBe(true);
    me.playing();
    expect(me.seat).not.toBeNull();
    town.stands.taken.add(stuffKey(HALL, HALL, place.thing));
    me.playing();
    expect(me.seat).toBeNull();
  });

  test("they bet all they have, and not a dollar more", () => {
    const t = start();
    const { me, town } = t;
    const bets = vi.spyOn(town.systems.casinos, "ask").mockImplementation(() => {});
    beside(t);
    expect(me.play()).toBe(true);
    me.score = 40;
    expect(me.bet(3, 40)).toBe(true);
    expect(me.bet(3, 41)).toBe(false);
    expect(bets.mock.calls).toEqual([[me.self, 3, 40]]);
    // What a bet costs the town says, and not this.
    expect(me.score).toBe(40);
    expect(me.cash).toBe(40);
    me.spends(15);
    expect(me.cash).toBe(25);
  });

  test("a cough tells of a hidden card, once, and only when there is one", () => {
    const t = start();
    const { me, town } = t;
    const sees = vi.spyOn(town.systems.casinos, "watched");
    const coughs = vi.spyOn(town.systems.casinos, "cough").mockImplementation(() => {});
    const loud = vi.spyOn(town, "flash");
    beside(t);
    const none = { nerves: 0, blind: false, told: false } as const;
    for (const [card, told, is] of [
      [null, false, false],
      [-1, false, false],
      [0, false, true],
      [51, false, true],
      [51, true, false],
    ] as const) {
      sees.mockReturnValue({ ...none, card, told });
      coughs.mockClear();
      loud.mockClear();
      expect(me.cough(), `card ${card}, ${told ? "told" : "not told"}`).toBe(is);
      expect(coughs).toHaveBeenCalledTimes(is ? 1 : 0);
      expect(loud.mock.calls.map(([kind]) => kind)).toEqual(is ? ["shout"] : []);
    }
    sees.mockReturnValue({ ...none, card: 51 });
    me.inside = null;
    expect(me.watched, "nobody looks at them on the street").toBeNull();
    expect(me.cough()).toBe(false);
  });

  test("whoever the house does not want is stared at first, and then lands before its door", () => {
    const t = start();
    const { me, hero, town } = t;
    const flies = vi.spyOn(me, "flies").mockImplementation(() => {});
    const barred = vi.spyOn(town.systems.casinos, "barred").mockReturnValue([]);
    const sees = vi.spyOn(town.systems.casinos, "watched");
    const { stool, inside } = beside(t);
    const stares = vi.spyOn(inside, "stares").mockImplementation(() => {});
    const stared = (nerves: 0 | 1 | 2, blind = false) => {
      sees.mockReturnValue({ nerves, blind, card: null, told: false });
      stares.mockClear();
      me.keepsOut();
      const [much, at] = must("look", stares.mock.calls[0]);
      expect(at.a).toBeCloseTo(stool.a);
      expect(at.b).toBeCloseTo(stool.b);
      return much;
    };
    expect(stared(0)).toBe(0);
    expect(stared(2)).toBe(2);
    expect(stared(2, true), "nobody sees anything for a while").toBe(0);
    sees.mockReturnValue(null);
    stares.mockClear();
    me.keepsOut();
    expect(stares.mock.calls[0]?.[0]).toBe(0);

    vi.spyOn(town.systems.casinos, "view").mockReturnValue({} as never);
    expect(me.play()).toBe(true);
    barred.mockReturnValue([inside.id + 1]);
    me.keepsOut();
    expect(me.seat, "that is another house").not.toBeNull();
    expect(me.evicted).toBe(false);
    barred.mockReturnValue([inside.id]);
    town.now = 500;
    me.keepsOut();
    expect(me.seat).toBeNull();
    expect(me.inside).toBeNull();
    const out = inUnit(HALL, hero.x, hero.y);
    expect(out.a).toBeCloseTo(inside.room.door);
    expect(out.b).toBeCloseTo(-1.2);
    expect([hero.dx, hero.dy]).toEqual([HALL.uy, -HALL.ux]);
    expect(flies.mock.calls).toEqual([[HALL.uy * 7.5, -HALL.ux * 7.5]]);
    expect(me.evicted).toBe(true);
    town.now += 5.9;
    expect(me.evicted).toBe(true);
    town.now += 0.2;
    expect(me.evicted).toBe(false);
    // On the street nobody throws them out again.
    me.keepsOut();
    expect(flies).toHaveBeenCalledTimes(1);
  });
});

describe("a till that changes", () => {
  test("sells nothing once it was robbed, and says why", () => {
    const { me, town, goes } = start();
    const shop = sells("snack");
    goes(shop, payAt(shop));
    expect(me.offer()).not.toBeNull();
    expect(me.unwanted).toBeNull();
    town.stands.taken.add(`shut:${shop.key}`);
    expect(me.offer()).toBeNull();
    expect(me.buy(0)).toBe(false);
    expect(me.unwanted).toBe("shut");
    const other = sells("clothes");
    goes(other, payAt(other));
    expect(me.offer(), "the others go on").not.toBeNull();
  });

  test("waits a moment with the next step that a friend made of it, and takes no money for that", () => {
    const { me, town, goes } = start();
    const den = must("safehouse", me.dens[0]);
    goes(den, payAt(den));
    me.score = 1_000_000;
    town.shared = noShared();
    const soon = () =>
      must("offer", me.offer())
        .goods.filter((g) => g.soon)
        .map((g) => g.up?.id);
    expect(soon(), "nothing is new the first time").toEqual([]);
    town.now += 5;
    expect(soon()).toEqual([]);
    // A friend bought the first step for everybody.
    town.shared = { ...noShared(), cars: 1 };
    expect(soon()).toEqual(["cars"]);
    const n = must("offer", me.offer()).goods.findIndex((g) => g.up?.id === "cars");
    expect(me.buy(n), "they reached for the step before").toBe(false);
    expect(me.score).toBe(1_000_000);
    town.now += 0.9;
    expect(soon()).toEqual(["cars"]);
    town.now += 0.2;
    expect(soon()).toEqual([]);
    expect(me.buy(n)).toBe(true);
    expect(me.score).toBeLessThan(1_000_000);
  });

  test("what costs nothing goes on costing nothing for who has it already", () => {
    const { me, goes } = start();
    const station = must("police station", me.stations[0]);
    const racks = levelsOf(must("floors", station.mall)).flatMap((u) =>
      (roomOf(u).halls?.racks ?? []).map((rack) => ({ u, rack })),
    );
    expect(racks.length).toBeGreaterThan(0);
    vi.spyOn(me, "has").mockReturnValue(true);
    for (const { u, rack } of racks) {
      goes(u, { a: (rack.rect.a0 + rack.rect.a1) / 2, b: rack.rect.b0 - 0.5 });
      for (const g of me.offer()?.goods ?? []) expect(g.price, g.name).toBe(0);
    }
  });

  test("the grenades of the police cost nothing the second time either", () => {
    const { me, town, goes } = start();
    vi.spyOn(me, "offends").mockImplementation(() => {});
    const pays = vi.spyOn(town, "pay");
    const [floor, rack] = must(
      "rack with grenades",
      me.stations
        .flatMap((s) => levelsOf(must("floors", s.mall)))
        .flatMap((u) => (roomOf(u).halls?.racks ?? []).map((r) => [u, r] as const))
        .find(([, r]) => r.unit.kind.goods.some((g) => g.does === "grenade")),
    );
    goes(floor, { a: (rack.rect.a0 + rack.rect.a1) / 2, b: rack.rect.b0 - 0.5 });
    me.score = 1000;
    const grenades = () => {
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.does === "grenade");
      return { n, good: must("grenades", goods[n]) };
    };
    expect(me.has("grenade")).toBe(false);
    expect(me.buy(grenades().n)).toBe(true);
    expect(me.has("grenade")).toBe(true);
    // In a shop these are $150 for who has some already.
    expect(grenades().good).toMatchObject({ name: "3 grenades", price: 0 });
    me.buy(grenades().n);
    expect(me.score).toBe(1000);
    expect(pays.mock.calls.every(([much]) => much === 0)).toBe(true);
  });

  test("a gun that takes any bullets is theirs, and they never pay for it again", () => {
    const { me, goes } = start();
    const isPlain = (does: Effect) =>
      isWeapon(does) && !ARMS.find((a) => a.id === does)?.gun?.again;
    const shop = must(
      "shop with guns",
      SHOPS.find((u) => u.kind.goods.some((g) => isPlain(g.does)) && roomOf(u).tills.length > 0),
    );
    goes(shop, payAt(shop));
    const n = must("offer", me.offer()).goods.findIndex((g) => isPlain(g.does));
    const good = () => must("weapon", me.offer()?.goods[n]);
    const { price } = good();
    expect(good().theirs).toBeUndefined();
    me.score = 5000;
    expect(me.buy(n)).toBe(true);
    expect(me.score).toBe(5000 - price);
    expect(good()).toMatchObject({ price, theirs: true });
    expect(me.buy(n)).toBe(false);
    expect(me.score).toBe(5000 - price);
  });

  test("the next step for a car waits too, when a friend just bought the one before", () => {
    const { me, town, goes } = start();
    const deals = vi.spyOn(town, "deals").mockImplementation(() => {});
    const den = must("safehouse", me.dens[0]);
    const nitro = (step: number) => {
      const places = [...noGarage()];
      places[0] = {
        name: "mulligan",
        colour: [1, 2, 3],
        stands: "in",
        tune: { nitro: step, tyres: 0 },
      };
      town.garage = { places, day: false };
    };
    const part = (name: string) => {
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.name === name);
      return { n, good: must(name, goods[n]) };
    };
    nitro(0);
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[0])).b });
    me.score = 1_000_000;
    const first = part("Nitro");
    expect(first.good.soon, "nothing is new the first time").toBeUndefined();
    part("Tyres");
    town.now += 5;
    // It changes under their thumb.
    nitro(1);
    const next = part("Nitro");
    expect(next.good.price).toBeGreaterThan(first.good.price);
    expect(next.good.soon).toBe(true);
    expect(me.buy(next.n)).toBe(false);
    expect(deals).not.toHaveBeenCalled();
    expect(me.score).toBe(1_000_000);
    expect(part("Tyres").good.soon, "the others are as they were").toBeUndefined();
    town.now += 1.1;
    expect(me.buy(part("Nitro").n)).toBe(true);
    expect(deals.mock.calls).toEqual([[0, { what: "nitro", stock: 2 }]]);
  });

  test("the garage is only in a safehouse, and only at a place for a car", () => {
    const { me, town, goes } = start();
    town.garage = { places: noGarage(), day: false };
    const shop = sells("snack");
    goes(shop, { a: 1, b: 1 });
    expect(me.offer()?.shop).not.toBe("Garage");
    const den = must("safehouse", me.dens[0]);
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[0])).b });
    expect(me.offer()?.shop).toBe("Garage");
    goes(den, { a: across(den, mid(GO).a), b: mid(GO).b });
    expect(me.offer()).toBeNull();
    town.garage = null;
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[0])).b });
    expect(me.offer(), "a game without a garage").toBeNull();
  });
});

describe("at home", () => {
  test("they wait for the next day, read the last one and look at the jobs, each at its own place", () => {
    const { me, hero, goes } = start();
    const den = must("safehouse", me.dens[0]);
    const at = (r: Rect): Point => ({ a: across(den, mid(r).a), b: mid(r).b });
    const read = vi.fn();
    const talk = vi.fn();
    Object.assign(me, { report: read, talk });
    const can = () => [me.waitsAtGo(), me.canRead(), me.offers()];
    goes(den, at(GO));
    expect(can()).toEqual([true, false, null]);
    hero.v = 1;
    expect(me.waitsAtGo(), "on their way").toBe(false);
    hero.v = 0;
    hero.down = 1;
    expect(me.waitsAtGo()).toBe(false);
    hero.down = 0;
    goes(den, { a: across(den, 24), b: 20 });
    expect(mid(CONTROL).b).toBeCloseTo(20.25);
    expect(can()).toEqual([false, true, null]);
    expect(me.reads()).toBe(true);
    hero.down = 1;
    expect(me.reads()).toBe(false);
    hero.down = 0;
    me.report = null;
    expect(me.canRead(), "nothing to read").toBe(false);
    expect(read).toHaveBeenCalledTimes(1);
    goes(den, { a: across(den, mid(BOARD).a), b: BOARD.b1 + 0.9 });
    expect(me.offers()).toBe("board");
    expect(me.talks()).toBe(true);
    expect(talk).toHaveBeenLastCalledWith("board");
    hero.down = 1;
    expect(me.talks()).toBe(false);
    hero.down = 0;
    me.talk = null;
    expect(me.offers()).toBeNull();
    // The same spot in another shop is nothing.
    Object.assign(me, { report: read, talk });
    goes(sells("snack"), { a: 1, b: 1 });
    expect(can()).toEqual([false, false, null]);
    expect(me.safe).toBe(false);
  });

  test("whoever has a job for them talks on the street, to who is on their feet", () => {
    const { me, hero, town } = start();
    const giver = { id: "swing-shift", name: "Al", x: hero.x + 2, y: hero.y, dx: 1, dy: 0 };
    vi.spyOn(town.systems.jobs, "givers", "get").mockReturnValue([giver] as never);
    const talk = vi.fn();
    expect(me.offers(), "nobody shows it").toBeNull();
    me.talk = talk;
    expect(me.givers).toEqual([giver]);
    expect(me.offers()).toBe(giver);
    expect(me.talks()).toBe(true);
    expect(talk).toHaveBeenLastCalledWith("swing-shift");
    hero.x += 6;
    expect(me.offers(), "too far").toBeNull();
    hero.x -= 6;
    hero.swims = true;
    expect(me.offers()).toBeNull();
    hero.swims = false;
    hero.down = 1;
    expect(me.offers()).toBeNull();
    hero.down = 0;
    hero.car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, hero.x, hero.y, 0);
    expect(me.offers()).toBeNull();
    hero.car = null;
    must("ways to travel", me.travels).now = { kind: "ride" } as Way;
    expect(me.offers(), "from a tram").toBeNull();
    expect(me.talks()).toBe(false);
  });

  test("they come in by number, next to each other, and by day the door is open", () => {
    const { me, hero } = start();
    const den = must("safehouse", me.dens[0]);
    const spots = [0, 1, 6].map((n) => {
      me.comeHome(den, n);
      expect(me.shut).toBe(den);
      expect(me.inside?.unit.key).toBe(den.key);
      return `${hero.x.toFixed(2)} ${hero.y.toFixed(2)}`;
    });
    expect(new Set(spots).size).toBe(3);
    me.comeHome(den, 0, false);
    expect(me.shut).toBeNull();
    expect([hero.dx, hero.dy]).toEqual([-den.uy, den.ux]);
    me.step({ ...HANDS_OFF, run: false });
    expect(me.inside?.unit.key, `after ${STEP} seconds`).toBe(den.key);
  });
});

describe("who pays, and how much", () => {
  /** Every way that money goes: out of their own pocket, and what the town hears. */
  function purse(t: Me) {
    const pays = vi.spyOn(t.town, "pay");
    const spends = vi.spyOn(t.town, "spends").mockImplementation(() => {});
    return { pays, spends };
  }
  const indexOf = ({ me }: Me, does: Effect) =>
    must("offer", me.offer()).goods.findIndex((g) => g.does === does);

  test("their own pocket on the street, once and exactly the price", () => {
    const t = start();
    const { me, goes } = t;
    const { pays, spends } = purse(t);
    const shop = sells("snack");
    goes(shop, payAt(shop));
    const n = indexOf(t, "snack");
    const { price } = must("goods", me.offer()?.goods[n]);
    me.score = price;
    expect(me.buy(99), "there is no such thing").toBe(false);
    expect(me.score).toBe(price);
    expect(me.buy(n)).toBe(true);
    expect(me.score).toBe(0);
    expect(pays.mock.calls).toEqual([[price]]);
    expect(me.buy(n), "nothing left").toBe(false);
    expect(me.score).toBe(0);
    expect(spends).not.toHaveBeenCalled();
  });

  test("the wallet of the team in a safehouse, and never their own", () => {
    const t = start();
    const { me, town, goes } = t;
    const { pays, spends } = purse(t);
    const den = must("safehouse", me.dens[0]);
    const guns = must("guns", roomOf(den).tills[1]);
    goes(den, guns.pay);
    town.wallet = 600;
    me.score = 7;
    const n = indexOf(t, "fireworks");
    expect(me.offer()?.goods[n]?.price).toBe(600);
    expect(me.buy(n)).toBe(true);
    expect(spends.mock.calls).toEqual([[600]]);
    expect(pays).not.toHaveBeenCalled();
    expect(me.score).toBe(7);
    // More than the team has, however much is in their own pocket.
    me.score = 100_000;
    expect(me.buy(indexOf(t, "minigun"))).toBe(false);
    expect(spends).toHaveBeenCalledTimes(1);
    expect(me.score).toBe(100_000);
    // On the street the team pays nothing.
    const shop = sells("snack");
    goes(shop, payAt(shop));
    expect(me.funds).toBe(100_000);
    expect(me.buy(indexOf(t, "snack"))).toBe(true);
    expect(spends).toHaveBeenCalledTimes(1);
    expect(me.score).toBeLessThan(100_000);
  });

  test("a better vest is theirs, a better garage is of the team, and in a room the owner's device says so", () => {
    const t = start();
    const { me, town, goes } = t;
    const den = must("safehouse", me.dens[0]);
    goes(den, payAt(den));
    town.shared = noShared();
    const nth = (id: string) => must("offer", me.offer()).goods.findIndex((g) => g.up?.id === id);
    me.score = 1_000_000;
    expect(me.buy(nth("vest"))).toBe(true);
    expect(me.ups).toEqual({ ...noOwn(), vest: 1 });
    const { score } = me;
    expect(score).toBeLessThan(1_000_000);
    town.now += 10;
    // Of the team: they pay, and what is theirs stays as it was.
    expect(me.buy(nth("cars"))).toBe(true);
    expect(me.score).toBeLessThan(score);
    expect(me.ups).toEqual({ ...noOwn(), vest: 1 });
    // The device of the owner has the last word: here nothing changes yet, and nobody pays.
    town.now += 10;
    const asks = vi.spyOn(town, "betters").mockReturnValue(true);
    const before = me.score;
    expect(me.buy(nth("body"))).toBe(true);
    expect(asks).toHaveBeenLastCalledWith("body", 1);
    expect(me.score).toBe(before);
    expect(me.ups).toEqual({ ...noOwn(), vest: 1 });
  });

  test("nothing for what they take out of a rack, and the police in there see that", () => {
    const t = start();
    const { me, goes } = t;
    const offends = vi.spyOn(me, "offends").mockImplementation(() => {});
    const station = must("police station", me.stations[0]);
    const floors = levelsOf(must("floors", station.mall));
    const isGun = ({ goods }: Unit["kind"]) => goods.some((g) => g.does === "pistol");
    const [floor, rack] = must(
      "rack with guns",
      floors
        .flatMap((u) => (roomOf(u).halls?.racks ?? []).map((r) => [u, r] as const))
        .find(([, r]) => isGun(r.unit.kind)),
    );
    const inside = goes(floor, { a: (rack.rect.a0 + rack.rect.a1) / 2, b: rack.rect.b0 - 0.5 });
    me.score = 50;
    const n = indexOf(t, "pistol");
    expect(me.offer()?.goods[n]?.price).toBe(0);
    expect(me.buy(n)).toBe(true);
    expect(me.has("pistol")).toBe(true);
    expect(me.score).toBe(50);
    expect(offends.mock.calls).toEqual([[inside, null]]);
    // At a till nobody minds.
    const shop = sells("snack");
    goes(shop, payAt(shop));
    expect(me.buy(indexOf(t, "snack"))).toBe(true);
    expect(offends).toHaveBeenCalledTimes(1);
  });

  test("nothing for a colour that is not there, and what they picked is only at that till", () => {
    const t = start();
    const { me, goes } = t;
    const shop = sells("clothes");
    goes(shop, payAt(shop));
    const n = indexOf(t, "clothes");
    me.score = 5000;
    expect(me.buy(n)).toBe(true);
    expect(me.fitting).not.toBeNull();
    expect(me.wears(99), "no such colour").toBe(false);
    expect(me.fitting?.name, "still picking").toBe(me.offer()?.goods[n]?.name);
    // Another shop has something else to wear at the same place of its list.
    const other = must(
      "other shop with clothes",
      SHOPS.find((u) => {
        const g = u.kind.goods[n];
        const isWorn = g?.does === "clothes" || g?.does === "trousers";
        return isWorn && g.name !== shop.kind.goods[n]?.name && roomOf(u).tills.length > 0;
      }),
    );
    goes(other, payAt(other));
    expect(me.fitting).toBeNull();
    goes(shop, payAt(shop));
    expect(me.fitting, "and it is forgotten").toBeNull();
    expect(me.score).toBe(5000);
  });

  test("a first aid kit does more than a meal of the same price", () => {
    const t = start();
    const { me, goes } = t;
    const kits = SHOPS.filter((u) => roomOf(u).tills.length > 0).flatMap((u) =>
      u.kind.goods.filter((g) => g.does === "cure").map((g) => ({ u, name: g.name })),
    );
    const seen = new Set<number>();
    for (const { u, name } of kits) {
      goes(u, payAt(u));
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.name === name);
      const { price } = must(name, goods[n]);
      if (seen.has(price)) continue;
      seen.add(price);
      me.score = 1000;
      me.vitals.health = 5;
      expect(me.buy(n), name).toBe(true);
      expect(me.score, name).toBe(1000 - price);
      expect(me.vitals.health, `${name} of $${price}`).toBeCloseTo(
        Math.min(100, 5 + 30 + price * 1.5),
      );
    }
    // From $50 on somebody who nearly died is whole again. A meal stops at 60.
    expect(Math.max(...seen)).toBeGreaterThan(50);
  });

  test("who has a big gun pays for what goes in it, and not for the gun again", () => {
    const { me, goes } = start();
    const den = must("safehouse", me.dens[0]);
    goes(den, must("guns", roomOf(den).tills[1]).pay);
    const at = (n: number) => must("goods", me.offer()?.goods[n]);
    const seen: string[] = [];
    for (const [n, gun] of must("offer", me.offer()).goods.entries()) {
      const again = ARMS.find((a) => a.id === gun.does)?.gun?.again;
      if (!again) continue;
      me.score = 100_000;
      expect(me.buy(n), gun.name).toBe(true);
      expect(me.score, gun.name).toBe(100_000 - gun.price);
      expect(at(n), gun.name).toMatchObject({ ...again, does: gun.does });
      expect(again.price, gun.name).toBeLessThan(gun.price);
      me.score = 100_000;
      const isTheirs = me.buy(n);
      expect(me.score, `more for the ${gun.name}`).toBe(100_000 - (isTheirs ? again.price : 0));
      seen.push(`${gun.name} ${gun.price}, then ${at(n).price}`);
    }
    expect(seen).toContain("Flamethrower 1800, then 80");
    expect(seen.length).toBeGreaterThan(3);
  });

  test("the bank takes whole dollars, and the cents stay in their pocket", () => {
    const { me, town, hero, goes } = start();
    const { banks } = town.systems;
    banks.open = true;
    const hands = vi.spyOn(banks, "deposit").mockImplementation(() => {});
    const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
    const bank = must("bank", me.banks[0]);
    goes(bank, payAt(bank));
    me.score = 300.4;
    expect(me.deposit()).toBe(true);
    expect(me.score).toBeCloseTo(0.4);
    expect(hands).toHaveBeenCalledTimes(1);
    expect(flash.mock.calls).toEqual([["money", hero.x, hero.y, 300]]);
    // Less than a dollar is nothing to hand over.
    expect(me.deposit()).toBe(false);
    expect(me.score).toBeCloseTo(0.4);
    expect(hands).toHaveBeenCalledTimes(1);
  });

  test("a repair kit without a car mends nothing", () => {
    const t = start();
    const { me, town, goes } = t;
    const mends = vi.spyOn(town, "mend");
    const shop = sells("repair");
    goes(shop, payAt(shop));
    me.score = 1000;
    expect(me.buy(indexOf(t, "repair"))).toBe(true);
    expect(mends).not.toHaveBeenCalled();
    const car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, HERE.x + 5, HERE.y, 0);
    me.last = car;
    expect(me.buy(indexOf(t, "repair"))).toBe(true);
    expect(mends.mock.calls).toEqual([[car]]);
  });
});

describe("what they bought", () => {
  /** Somebody who buys that at the first till that has it, and what the town hears of it. */
  function buyer() {
    const t = start();
    const { me, town, goes } = t;
    const dress = vi.spyOn(town, "dress").mockImplementation(() => {});
    const respray = vi.spyOn(town, "respray").mockImplementation(() => {});
    const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
    const topples = vi.spyOn(me, "topples").mockImplementation(() => {});
    const buys = (does: Effect, shade?: number) => {
      const shop = sells(does);
      goes(shop, payAt(shop));
      const { goods } = must("offer", me.offer());
      const n = goods.findIndex((g) => g.does === does);
      const { name, price } = must(does, goods[n]);
      expect(price, name).toBeGreaterThan(0);
      me.score = 5000;
      for (const spy of [dress, respray, flash, topples]) spy.mockClear();
      const isTheirs = me.buy(n, shade);
      return { isTheirs, name, price, paid: 5000 - me.score };
    };
    return { ...t, buys, dress, respray, flash, topples };
  }

  test("other hair, by the clock, and everybody sees it", () => {
    const { me, town, hero, buys, dress, flash } = buyer();
    town.now = 7;
    const { isTheirs, paid, price } = buys("hair");
    expect([isTheirs, paid]).toEqual([true, price]);
    const roll = (k: number) => Math.floor((Math.sin(7 * 91.7 + k * 12.9) * 0.5 + 0.5) * 215) + 30;
    const hair = [roll(4), roll(5), roll(6)];
    expect(me.style.hair).toEqual(hair);
    expect(dress.mock.calls).toEqual([[me.style.top, hair, me.style.legs]]);
    expect(flash.mock.calls).toEqual([["money", hero.x, hero.y]]);
    expect(me.bag).toEqual([]);
  });

  test("shoes, a coffee of a minute, a vest and something for in their bag", () => {
    const { me, town, buys, dress } = buyer();
    town.now = 20;
    expect(buys("shoes").isTheirs).toBe(true);
    expect(me.style.shoes).toBe(1.12);
    expect(buys("coffee").isTheirs).toBe(true);
    expect(me.style.awake).toBe(80);
    expect(me.vitals.armour).toBe(0);
    expect(buys("vest").isTheirs).toBe(true);
    expect(me.vitals.armour).toBe(100);
    expect(me.bag).toEqual([]);
    const { name, paid, price } = buys("bag");
    expect(me.bag).toEqual([name]);
    expect(paid).toBe(price);
    expect(dress, "they look the same").not.toHaveBeenCalled();
  });

  test("a drink helps a bit, and with one too many they fall over", () => {
    const { me, town, buys, topples } = buyer();
    town.now = 20;
    me.vitals.health = 10;
    const { price } = buys("booze");
    expect(me.vitals.health).toBe(10 + mealOf(price));
    expect(me.style.sober).toBe(20 + LASTS);
    const fell = [topples.mock.calls.length];
    for (let k = 0; k < 3; k++) {
      buys("booze");
      fell.push(topples.mock.calls.length);
    }
    expect(fell).toEqual([0, 0, 0, 1]);
    expect(me.style.sober).toBe(20 + MOST * LASTS);
  });

  test("clothes in the colour they pick, and another colour after that", () => {
    const { me, goes, buys, dress } = buyer();
    const grey = [142, 142, 154];
    expect(buys("clothes", 2)).toMatchObject({ isTheirs: true });
    expect(me.style.top).toEqual(grey);
    expect(dress.mock.calls).toEqual([[grey, me.style.hair, me.style.legs]]);
    // First they pick, and that costs nothing yet.
    expect(buys("clothes")).toMatchObject({ isTheirs: true, paid: 0 });
    expect(dress).not.toHaveBeenCalled();
    expect(me.fitting?.now).toBe(2);
    expect(me.wears(2), "they have that on").toBe(false);
    expect(me.wears(3)).toBe(true);
    expect(me.style.top).toEqual([44, 40, 46]);
    expect(me.score).toBeLessThan(5000);
    expect(me.fitting, "they are done").toBeNull();
    // Their own again.
    buys("clothes");
    expect(me.wears(0)).toBe(true);
    expect(me.style.top).toBeNull();
    // Whoever walks away from the till takes nothing.
    buys("clothes");
    goes(sells("clothes"), { a: 1, b: 1 });
    expect(me.wears(3)).toBe(false);
    expect(me.fitting).toBeNull();
    expect(me.score).toBe(5000);
  });

  test("nothing, and they keep their money, without a car to paint or a gun for the bullets", () => {
    const { buys, respray } = buyer();
    for (const does of ["paint", "plates", "bullets"] as const) {
      expect(buys(does), does).toMatchObject({ isTheirs: false, paid: 0 });
    }
    expect(respray).not.toHaveBeenCalled();
  });

  test("other plates for their car, that keeps its colour, and only for that", () => {
    const { me, town, buys, respray } = buyer();
    const car = town.free(must("car", FLEET[0]), [1, 2, 3], 0.4, HERE.x + 5, HERE.y, 0);
    me.last = car;
    const { isTheirs, paid, price } = buys("plates");
    expect([isTheirs, paid]).toEqual([true, price]);
    expect(respray.mock.calls).toEqual([[car, [1, 2, 3]]]);
    buys("snack");
    expect(respray).not.toHaveBeenCalled();
  });

  test("a car for the garage, that the town pays for", () => {
    const { me, town, goes } = buyer();
    const deals = vi.spyOn(town, "deals").mockImplementation(() => {});
    town.garage = { places: noGarage(), day: false };
    const den = must("safehouse", me.dens[0]);
    goes(den, { a: across(den, 10), b: mid(must("place", BAYS[2])).b });
    me.score = 1_000_000;
    expect(me.buy(1)).toBe(true);
    expect(deals.mock.calls).toEqual([[2, { what: "buy", stock: 1 }]]);
    expect(me.score).toBe(1_000_000);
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
