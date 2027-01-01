/**
 * One step of a player: what comes after what, what has its turn when more than one thing could hold them, and what is over when they fall,
 * sit down or are sent somewhere. The parts only write down here that they were asked. What each of them does is in its own test.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { aimsOff, drivesOff, LASTS, swayAt } from "./drink";
import type { Loose } from "./loose";
import { UNDER } from "./mess";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = {
  ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
};
const nothing = () => {};
const street = sameStreet(city, HERE);
type Me = ReturnType<typeof street>["me"];
/** What only the class itself and what stands on it may call. */
type Hidden = { openShops(): void; keepsCars(): void };

/** A shop that they are in, without anybody. */
const shopOf = (more: object = {}) => ({
  ...{ id: 9, unit: {}, people: [], nerves: { blows: [] }, step: vi.fn() },
  ...{ holds: () => false, covers: () => false },
  toRoom: (x: number, y: number) => ({ a: x - HERE.x, b: y - HERE.y }),
  ...more,
});
/** Trains to travel with. Without `now` they are on the street. */
const travelsOf = (more: object = {}) => ({
  ...{ now: null, hit: null, high: null, level: null, hall: null, onRails: false },
  ...{ step: vi.fn(() => true), nudge: nothing, hallsNear: () => [] },
  ...{ blocks: () => false, enter: () => false, fly: () => 0, ...more },
});

/** Everything that a step asks notes down that it was asked. */
const start = () => {
  const own = street();
  const { me, hero, town } = own;
  const done: string[] = [];
  const notes = (what: string) => () => {
    done.push(what);
  };
  const hidden = me as unknown as Hidden;
  const spies = {
    look: vi.spyOn(me.near, "look").mockImplementation(notes("looks")),
    health: vi.spyOn(me.vitals, "step").mockImplementation(() => {
      done.push("health");
      return false;
    }),
    shops: vi.spyOn(hidden, "openShops").mockImplementation(notes("shops")),
    keepsOut: vi.spyOn(me, "keepsOut").mockImplementation(notes("keeps out")),
    table: vi.spyOn(me, "leaveTable").mockImplementation(() => {
      done.push("leaves the table");
      me.seat = null;
    }),
    cars: vi.spyOn(hidden, "keepsCars").mockImplementation(notes("cars")),
    peep: vi.spyOn(me, "peep").mockImplementation(notes("peeps")),
    guards: vi.spyOn(me.security, "step").mockImplementation(notes("guards")),
    fight: vi.spyOn(me.fight, "step").mockImplementation(notes("fights")),
    act: vi.spyOn(me.extras, "act").mockImplementation(notes("vehicle")),
    till: vi.spyOn(me.robbery, "letsTillGo").mockImplementation(notes("lets the till go")),
    stop: vi.spyOn(me.machines, "stop").mockImplementation(() => {
      Object.assign(me.machines, { run: null });
    }),
    crane: vi.spyOn(me.machines, "step").mockImplementation(notes("crane")),
    spot: vi.spyOn(me.machines, "spot").mockImplementation(() => [hero.x, hero.y]),
    lift: vi.spyOn(me, "hoisted").mockImplementation(notes("lift")),
    stairs: vi.spyOn(me, "carry").mockImplementation(notes("stairs")),
    bed: vi.spyOn(me, "rest").mockImplementation(notes("bed")),
    plays: vi.spyOn(me, "playing").mockImplementation(notes("table")),
    fence: vi.spyOn(me.climbs, "climb").mockImplementation(notes("fence")),
    wheel: vi.spyOn(town.depths, "takes").mockImplementation(() => {
      done.push("wheel");
      return true;
    }),
  };
  vi.spyOn(town.depths, "floats").mockImplementation(nothing);
  vi.spyOn(town.depths, "parts").mockImplementation(nothing);
  const move = (wish: Partial<Wish> = {}) => {
    done.length = 0;
    me.move({ ...HANDS, ...wish });
    return [...done];
  };
  return { ...own, me, hero, town, done, notes, spies, move };
};
type Own = ReturnType<typeof start>;
const inside = (me: Me, more: object = {}) => {
  const shop = shopOf(more);
  Object.assign(me, { inside: shop });
  return shop;
};
const falls = { down: 0.5 };

describe("what has its turn", () => {
  /** Everything that can hold them, in the order of a step. The last one is when nothing does. */
  const ALL: Readonly<Record<string, (own: Own) => void>> = {
    wheel: ({ seat }) => seat(),
    beside: ({ hero, seat }) => {
      const { car } = hero;
      const rides = seat();
      Object.assign(rides, { x: HERE.x + 2, y: HERE.y + 1 });
      Object.assign(hero, { car, rides });
    },
    crane: ({ me }) => Object.assign(me.machines, { run: { vx: 0, vy: 0 } }),
    lift: ({ me }) => Object.assign(me, { hoist: {} }),
    stairs: ({ me }) => Object.assign(me, { lifting: {} }),
    bed: ({ me }) => Object.assign(me, { inBed: {} }),
    table: ({ me }) => Object.assign(me, { seat: {} }),
    // They fall out of it by themselves: that is in `features/bins/player.ts`.
    bin: ({ me, hero, done }) =>
      vi.spyOn(me.hideout, "step").mockImplementation(() => {
        if (hero.down > 0) return false;
        done.push("bin");
        return true;
      }),
    fence: ({ me }) => Object.assign(me.climbs, { climbing: {} }),
    falls: ({ hero }) => Object.assign(hero, falls),
    held: ({ me }) => Object.assign(me.law, { cuffs: true }),
    help: ({ me, done }) =>
      vi.spyOn(me.helping, "tend").mockImplementation(() => done.push("help") > 0),
    job: ({ me, done }) =>
      vi.spyOn(me.chores, "pries").mockImplementation(() => done.push("job") > 0),
    till: ({ me, done }) =>
      vi.spyOn(me.robbery, "robs").mockImplementation(() => done.push("till") > 0),
    door: ({ me, done }) => vi.spyOn(me, "breaks").mockImplementation(() => done.push("door") > 0),
    station: ({ me, done }) => {
      const step = () => done.push("station") > 0;
      Object.assign(me, { travels: travelsOf({ now: { kind: "station" }, step }) });
    },
    walks: nothing,
  };
  const names = Object.keys(ALL);
  /** Which one it was, when all of these are so. */
  const turn = (...which: string[]) => {
    const own = start();
    const { me, hero, move } = own;
    inside(me);
    for (const name of which) ALL[name]?.(own);
    hero.v = 2;
    const from = { x: hero.x, down: hero.down };
    const { rides } = hero;
    const done = move({ push: 0.5, toward: 0 });
    const was = done.filter((what) => names.includes(what));
    if (hero.down !== from.down) was.push("falls");
    if (hero.x !== from.x && !hero.car) was.push(hero.x === rides?.x ? "beside" : "walks");
    // With an officer they stand still, and nothing else happens.
    if (me.held && was.length === 0 && hero.v === 0) was.push("held");
    return was.join(" and ");
  };

  test("each of them, when there is nothing else", () => {
    expect(names.map((name) => turn(name))).toEqual(names);
  });

  test("of every two only the first, unless that one is over by the other", () => {
    /** What ends as soon as the other one is so: a fall gets them out of bed, and who travels is in no shop. */
    const ENDS: Readonly<Record<string, readonly string[]>> = {
      falls: ["crane", "bed", "table", "bin", "fence"],
      held: ["table"],
      station: ["lift", "stairs", "bed", "table"],
    };
    const wrong: string[] = [];
    for (const [k, first] of names.entries()) {
      for (const second of names.slice(k + 1)) {
        const wins = ENDS[second]?.includes(first) ? second : first;
        const was = turn(first, second);
        if (was !== wins) wrong.push(`${first} with ${second}: ${was}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  test("they fall for as long as they are in the air or go up too", () => {
    for (const so of [{ z: 0.4 }, { vz: 1 }, { down: 0.2 }]) {
      const { hero, move } = start();
      Object.assign(hero, so);
      const { steps, vz, down } = hero;
      move({ push: 0.5 });
      expect(hero.steps, Object.keys(so)[0]).toBe(steps);
      expect([hero.vz, hero.down]).not.toEqual([vz, down]);
    }
    // And nobody climbs on in the air.
    const { me, hero, move } = start();
    Object.assign(me.climbs, { climbing: {} });
    hero.z = 0.4;
    expect(move()).not.toContain("fence");
  });
});

describe("the order of a step", () => {
  const each = (all: string[]) => all.filter((what, k) => what !== all[k - 1]);

  test("in a shop", () => {
    const { me, town, notes, move } = start();
    // On the street they looked for stations just now, so in the next step that is not done again.
    Object.assign(me, { travels: travelsOf() });
    move();
    const raft = { way: 0, toMap: () => [HERE.x, HERE.y], toOwn: () => [0, 0] } as never;
    me.stood = { on: raft, a: 0, b: 0, way: 0, x: me.hero.x, y: me.hero.y, car: null };
    vi.spyOn(town.systems.ships, "now").mockImplementation((on) => {
      notes("goes along")();
      return on;
    });
    // A shop with blows in it that were seen, in a station of the police.
    const blows = {
      get blows() {
        notes("scuffles")();
        return [];
      },
    };
    const unit = { mall: { civic: { site: { what: "police" } } } };
    inside(me, { unit, nerves: blows, step: notes("shop") });
    vi.spyOn(town.systems.desk, "policed").mockImplementation(() => {
      notes("police")();
      return false;
    });
    me.halls = [{ deep: false, ready: true, step: notes("stations") }] as never;
    vi.spyOn(me.helping, "tend").mockImplementation(() => {
      notes("helps")();
      return true;
    });
    vi.spyOn(town, "flames", "get").mockImplementation(() => {
      notes("fire")();
      return [];
    });
    vi.spyOn(me.mess, "gotUp").mockImplementation(notes("lies"));
    expect(each(move())).toEqual([
      // First the fire that they stand in themselves, and much later that of others.
      ...["goes along", "looks", "fire", "health", "shops", "keeps out", "cars", "shop", "peeps"],
      ...["stations", "police", "guards", "scuffles", "helps", "fights", "fire", "vehicle", "lies"],
    ]);
  });

  test("on the street, with trains", () => {
    const { me, hero, town, notes, move } = start();
    const hall = { deep: false, ready: true, step: notes("stations") };
    Object.assign(me, { travels: travelsOf({ hallsNear: () => [hall] }), halls: [hall] });
    const over = () => {
      notes("tracks")();
      return null;
    };
    Object.assign(town, { trains: { over } });
    vi.spyOn(town.floors, "at").mockImplementation(() => {
      notes("walks")();
      return { z: 2, gx: 0, gy: 0 };
    });
    vi.spyOn(town, "flames", "get").mockReturnValue([]);
    vi.spyOn(town.systems.rafts, "under").mockImplementation(() => {
      notes("stands")();
      return null;
    });
    hero.h = 2;
    const did = each(move());
    expect(did.at(-1)).toBe("stands");
    // Others ask for the parts of a pier too, and without a hold-up there is nothing to let go of.
    const more = ["stands", "lets the till go"];
    expect(each(did.filter((what) => !more.includes(what)))).toEqual([
      ...["looks", "health", "shops", "keeps out", "leaves the table", "cars", "peeps"],
      ...["stations", "guards", "walks", "tracks", "fights", "vehicle"],
    ]);
  });

  test("in a car that goes down they get no air after the wheel, and before they fight", () => {
    const { me, hero, notes, seat, move } = start();
    Object.assign(seat(), { sunk: 0.9 });
    const hurt = vi.spyOn(me.vitals, "hurt").mockImplementation(() => {
      notes("drowns")();
      return false;
    });
    const did = move();
    expect(hurt).toHaveBeenCalled();
    const [wheel, drowns, fights] = ["wheel", "drowns", "fights"].map((what) => did.indexOf(what));
    expect(drowns).toBeGreaterThan(wheel as number);
    expect(fights).toBeGreaterThan(drowns as number);
    // Off a bike they swim at once, and they already do when it is about their hands.
    hero.car = null;
    Object.assign(seat("gravelgrin"), { sunk: 0.1 });
    const seen: unknown[] = [];
    vi.spyOn(me.fight, "step").mockImplementation(() => {
      seen.push([hero.car, hero.swims]);
    });
    move();
    expect(seen).toEqual([[null, true]]);
  });

  test("of the town and them together", () => {
    const { me, town, done, notes } = start();
    vi.spyOn(town, "begin").mockImplementation(notes("town begins"));
    vi.spyOn(town, "step").mockImplementation(notes("town goes on"));
    vi.spyOn(me.deck, "getsAboard").mockImplementation(notes("sent to a ship"));
    vi.spyOn(me, "drives").mockImplementation(notes("in the other boat"));
    vi.spyOn(town, "driverOf").mockReturnValue(null);
    vi.spyOn(me, "alongside").mockReturnValue({ label: "", get: () => ({ damage: 0 }) as Loose });
    me.jumpsOver();
    const step = () => {
      done.length = 0;
      me.step(HANDS);
      return done.filter((what) => /town|sent|boat|looks/.test(what));
    };
    step();
    step();
    expect(step()).toEqual([
      ...["town begins", "in the other boat", "sent to a ship", "looks", "town goes on"],
    ]);
  });
});

describe("at the beginning of a step", () => {
  test("it knows how hard they push the gas, and whether they use the horn", () => {
    const { me, seat, move } = start();
    const says = (wish: Partial<Wish>) => {
      move(wish);
      return [me.foot, me.horn];
    };
    expect(says({ gas: 1, push: 1, horn: true })).toEqual([0, false]);
    const car = seat();
    expect(says({ gas: 0.6, push: 0.2, brake: 1 })).toEqual([0.6, false]);
    expect(says({ gas: 0.1, push: 0.7, horn: true })).toEqual([0.7, true]);
    expect(says({ brake: 1 })).toEqual([0.35, false]);
    car.damage = 99;
    expect(says({ horn: true })).toEqual([0, true]);
    car.damage = 100;
    expect(says({ horn: true })).toEqual([0, false]);
  });

  test("the picture shakes less, and nitro goes on by itself", () => {
    const { me, seat, move } = start();
    const tank = { step: vi.fn() };
    me.bottles.tanks.set("it", tank as never);
    const lit = seat();
    me.hero.car = null;
    lit.burst = true;
    me.bottles.lit = lit;
    me.shake = 1;
    move();
    expect(me.shake).toBeCloseTo(Math.exp(-STEP * 12), 12);
    expect(tank.step.mock.calls).toEqual([[STEP]]);
    expect([lit.burst, me.bottles.lit]).toEqual([false, null]);
  });

  test("a drink takes the wheel and their hand off their way, and nothing else", () => {
    const { me, town, seat, spies, move } = start();
    const wish = { toward: 1, turn: 0.2, aim: 2, gas: 0.5 };
    const got = () => spies.fight.mock.lastCall?.[0];
    move(wish);
    expect([me.sway, got()]).toEqual([0, { ...HANDS, ...wish }]);
    me.style.sober = town.now + LASTS * 2;
    const sway = swayAt(2, town.now);
    expect(Math.abs(sway)).toBeGreaterThan(0.01);
    move(wish);
    expect(me.sway).toBe(sway);
    // On foot only the hand: which way they walk is asked elsewhere.
    expect(got()).toEqual({ ...HANDS, ...wish, aim: 2 + aimsOff(sway) });
    for (const aim of [null, undefined]) {
      move({ ...wish, aim });
      expect(got()).toEqual({ ...HANDS, ...wish, aim });
    }
    seat();
    const off = drivesOff(sway);
    move(wish);
    const all = { toward: 1 + off, turn: 0.2 + off, aim: 2 + aimsOff(sway) };
    expect(got()).toEqual({ ...HANDS, ...wish, ...all });
    // The wheel goes no further than it can, to both sides.
    const { now } = town;
    const sides = new Set<number>();
    for (let later = 0; later < 5; later += 0.5) {
      town.now = now + later;
      me.style.sober = town.now + LASTS * 2;
      const by = drivesOff(swayAt(2, town.now));
      const turn = Math.sign(by);
      sides.add(turn);
      move({ ...wish, turn });
      expect(got()?.turn).toBe(turn);
      move({ ...wish, turn: -turn });
      expect(got()?.turn).toBeCloseTo(by - turn, 12);
    }
    town.now = now;
    expect([...sides].sort()).toEqual([-1, 1]);
  });

  test("it looks round where they are", () => {
    const { hero, spies, move } = start();
    Object.assign(hero, { x: HERE.x + 3, y: HERE.y - 2 });
    move();
    expect(spies.look.mock.calls).toEqual([[HERE.x + 3, HERE.y - 2]]);
  });

  /** How high they are, and what the town and the stains know of that, right after it was worked out. */
  const heights = (own: Own) => {
    const { me, hero, town, spies, move } = own;
    let said: number[] = [];
    spies.shops.mockImplementation(() => {
      said = [hero.h, me.mess.floor, me.mess.place, town.depth];
    });
    move();
    return said;
  };

  test("who was sent somewhere else begins there on the street", () => {
    const from = (dx: number, dy: number) => {
      const own = start();
      own.me.was = { x: own.hero.x + dx, y: own.hero.y + dy };
      own.hero.h = 2;
      Object.assign(own.me.climbs, { climbing: {}, above: 0.5 });
      Object.assign(own.me.machines, { run: { vx: 0, vy: 0 } });
      const [h, floor] = heights(own);
      expect(floor).toBe(h);
      const { climbing, above } = own.me.climbs;
      return [h, climbing === null, above, own.spies.stop.mock.calls.length, own.me.mess.floor];
    };
    for (const [dx, dy] of [
      [5.9, 0],
      [0, -5.9],
      [3.5, 4.7],
    ] as const) {
      expect(from(dx, dy), `${dx} ${dy}`).toEqual([2, false, 0.5, 0, 0]);
    }
    for (const [dx, dy] of [
      [6.1, 0],
      [0, -6.1],
      [3.7, 4.9],
    ] as const) {
      expect(from(dx, dy), `${dx} ${dy}`).toEqual([0, true, 0, 1, 0]);
    }
  });

  test("and from there on they are where they are now", () => {
    const own = start();
    own.me.was = { x: 0, y: 0 };
    const { x, y } = own.hero;
    heights(own);
    expect(own.me.was).toEqual({ x, y });
    // The next one is a step like any other.
    own.hero.h = 2;
    expect(heights(own)[0]).toBe(2);
  });

  test("in a station blood and noise belong to that station, and in a metro to what is below the street", () => {
    const at = (more: object) => {
      const own = start();
      own.hero.h = 1;
      Object.assign(own.me, { travels: travelsOf({ now: { kind: "station" }, ...more }) });
      return heights(own);
    };
    const hall = (deep: boolean) => ({ id: -7, deep, people: [], shoulder: nothing });
    expect(at({ hall: hall(true), high: () => -4 })).toEqual([-4, -4, -7, -4]);
    expect(at({ hall: hall(false), high: () => 5 })).toEqual([5, 5, 0, 5]);
    expect(at({ level: { value: "metro-1", high: 0 } })).toEqual([0, 0, UNDER, 0]);
    expect(at({ level: { value: "trains", high: 0 } })).toEqual([0, 0, 0, 0]);
    expect(at({})).toEqual([0, 0, 0, 0]);
    // A bridge is high too, and no station.
    const bridge = start();
    bridge.hero.h = 2;
    expect(heights(bridge)).toEqual([2, 2, 0, 0]);
  });

  test("and that is known before anything hurts them, and until they bled", () => {
    const { me, town, spies, move } = start();
    const hall = { id: -7, deep: true, people: [], shoulder: nothing };
    const travels = travelsOf({ now: { kind: "station" }, hall, high: () => -4 });
    Object.assign(me, { travels });
    const said: number[] = [];
    spies.health.mockImplementation(() => {
      said.push(town.depth);
      return false;
    });
    vi.spyOn(me.mess, "gotUp").mockImplementation(() => {
      said.push(me.mess.floor);
    });
    move();
    expect(said).toEqual([-4, -4]);
  });

  test("a new player drives nothing yet, and the radio is off", () => {
    const { flow, town } = start();
    const other = new World(flow, HERE.x, HERE.y, parkedIn, undefined, null, town);
    town.guests.splice(town.guests.indexOf(other), 1);
    expect([other.radio, other.foot, other.horn, other.sway]).toEqual([0, 0, false, 0]);
    // Whoever is hit before they took a step flies to the side as if they came from the west.
    expect(other.goes).toEqual([1, 0]);
  });
});

describe("what is over", () => {
  /** In a shop, busy with everything that somebody can be busy with there. */
  const busy = (so: (own: Own) => void) => {
    const own = start();
    const { me, spies } = own;
    const shop = inside(me);
    Object.assign(me, { lifting: {}, hoist: {}, inBed: {}, gown: {}, breaking: {} });
    so(own);
    own.move();
    const { lifting, hoist, inBed, gown, breaking } = me;
    const all = { lifting, hoist, inBed, gown, breaking };
    const left = Object.entries(all).flatMap(([name, it]) => (it === null ? [] : [name]));
    return { left, shop, table: spies.table.mock.calls.length, inside: me.inside };
  };

  test("nothing, as long as they are in there on their feet", () => {
    const { left, shop, table } = busy(nothing);
    expect(left).toEqual(["lifting", "hoist", "inBed", "gown", "breaking"]);
    expect(table).toBe(0);
    expect(shop.step).toHaveBeenCalledTimes(1);
  });

  test("all of it when they get in a car or in a train", () => {
    const rides = ({ hero, seat }: Own) => {
      const car = seat();
      Object.assign(hero, { car: null, rides: car });
    };
    const trains = ({ me }: Own) => {
      Object.assign(me, { travels: travelsOf({ now: { kind: "ride" } }) });
    };
    for (const so of [({ seat }: Own) => seat(), rides, trains]) {
      const { left, shop, table, inside: place } = busy(so);
      expect([left, place, table]).toEqual([[], null, 1]);
      expect(shop.step).not.toHaveBeenCalled();
    }
  });

  test("the bed, the table and the door when they fall, and also when an officer has them", () => {
    for (const so of [{ down: 0.5 }, { z: 0.5 }]) {
      const { left, table } = busy(({ hero }) => Object.assign(hero, so));
      expect(left).toEqual(["lifting", "hoist", "gown", ...("z" in so ? ["breaking"] : [])]);
      expect(table).toBe(1);
    }
    const { left, table } = busy(({ me }) => Object.assign(me.law, { cuffs: true }));
    expect(left).toEqual(["lifting", "hoist", "inBed", "gown"]);
    expect(table).toBe(1);
  });

  test("the crane and the fence when they fall or sit", () => {
    const ended = (so: (own: Own) => void) => {
      const own = start();
      Object.assign(own.me.machines, { run: { vx: 0, vy: 0 } });
      Object.assign(own.me.climbs, { climbing: {}, above: 0.5 });
      so(own);
      own.move();
      return [own.me.machines.run === null, own.me.climbs.climbing === null, own.me.climbs.above];
    };
    expect(ended(nothing)).toEqual([false, false, 0.5]);
    expect(ended(({ hero }) => Object.assign(hero, { down: 0.5 }))).toEqual([true, false, 0.5]);
    expect(ended(({ hero }) => Object.assign(hero, { z: 0.5 }))).toEqual([true, true, 0]);
    expect(ended(({ seat }) => seat())).toEqual([false, true, 0]);
  });

  test("a hold-up, when they cannot go on with it", () => {
    const lets = (so: (own: Own) => void) => {
      const own = start();
      inside(own.me);
      vi.spyOn(own.me.helping, "tend").mockReturnValue(true);
      Object.assign(own.me, { holdup: { part: 0.1 } });
      so(own);
      return own.move().includes("lets the till go");
    };
    expect(lets(nothing)).toBe(false);
    expect(lets(({ me }) => Object.assign(me.vitals, { condition: "down" }))).toBe(true);
    expect(lets(({ me }) => Object.assign(me.law, { cuffs: true }))).toBe(true);
    expect(lets(({ hero }) => Object.assign(hero, { down: 0.5 }))).toBe(true);
    const none = ({ me, hero }: Own) => {
      Object.assign(me, { holdup: null });
      Object.assign(hero, { down: 0.5 });
    };
    expect(lets(none)).toBe(false);
  });
});

describe("what each of them is told", () => {
  test("the shop: where they are in it, and what time it is", () => {
    const { me, hero, flow, move } = start();
    const shop = inside(me);
    flow.hour = 13;
    me.time = 55;
    move();
    const room = { a: hero.x - HERE.x, b: hero.y - HERE.y };
    expect(shop.step.mock.calls).toEqual([[STEP, room, 55, 13]]);
  });

  test("who sits beside somebody goes where the car goes", () => {
    for (const [name, h] of [
      ["merrow", 3],
      ["bobber", 0],
    ] as const) {
      const { hero, seat, move } = start();
      const car = seat(name, 2.2);
      Object.assign(car, { x: HERE.x + 4, y: HERE.y - 5, h: 3 });
      Object.assign(hero, { car: null, rides: car, v: 2, swims: true });
      move();
      const way = { dx: Math.cos(2.2), dy: Math.sin(2.2) };
      expect(hero).toMatchObject({ x: car.x, y: car.y, h, ...way, v: 0, swims: false });
    }
  });

  test("a crane: which way, and whether the hook goes down", () => {
    const { me, spies, move } = start();
    Object.assign(me.machines, { run: { vx: 0, vy: 0 } });
    const way = [expect.closeTo(Math.cos(0.7), 9), expect.closeTo(Math.sin(0.7), 9)];
    move({ push: 0.5, toward: 0.7 });
    expect(spies.crane).toHaveBeenLastCalledWith(...way, expect.closeTo(0.5, 9), false);
    move({ push: 0.5, toward: 0.7, hand: true });
    expect(spies.crane).toHaveBeenLastCalledWith(...way, expect.closeTo(0.5, 9), true);
  });

  test("an escalator: how fast they walk along it, and a bed: which way they want", () => {
    const { me, spies, move } = start();
    inside(me);
    Object.assign(me, { inBed: {} });
    move({ push: 0.5, toward: 0.7 });
    const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
    const way = [c, s, 0.5].map((n) => expect.closeTo(n, 9));
    expect(spies.bed.mock.calls).toEqual([[way]]);
    Object.assign(me, { lifting: {} });
    /** Along one that goes that way. */
    const along = (wish: Partial<Wish>, stairs: boolean) => {
      move({ toward: 0.7, ...wish });
      return spies.stairs.mock.lastCall?.[0](0.6, 0.8, stairs) ?? 0;
    };
    const part = c * 0.6 + s * 0.8;
    expect(along({ push: 0.5 }, false)).toBeCloseTo(0.5 * 4 * part * 0.6, 9);
    expect(along({ push: 0.5 }, true)).toBeCloseTo(0.5 * 4 * part * 0.75, 9);
    expect(along({ push: 0.5, run: true }, false)).toBeCloseTo(0.5 * 7 * part * 0.6, 9);
    expect(along({ push: 1 }, false)).toBeCloseTo(7 * part * 0.6, 9);
  });

  test("in a bin or with an officer they stand still", () => {
    const bin = start();
    vi.spyOn(bin.me.hideout, "step").mockReturnValue(true);
    bin.hero.v = 2;
    bin.move({ push: 1 });
    expect(bin.hero.v).toBe(0);
    const held = start();
    Object.assign(held.me.law, { cuffs: true });
    held.hero.v = 2;
    held.move({ push: 1 });
    expect(held.hero.v).toBe(0);
  });

  test("a door that they force: only for as long as they hold the key", () => {
    const { me, move } = start();
    const breaks = vi.spyOn(me, "breaks").mockReturnValue(true);
    move({ help: true });
    move({ help: false });
    move();
    expect(breaks.mock.calls).toEqual([[true], [false], [false]]);
  });

  test("their hands: nobody hits or shoots while they are busy with something else", () => {
    const wish = { fire: true, tap: true, aim: 1 };
    /** What becomes of that wish, and whether they turned with the mouse. */
    const hands = (so: (own: Own) => void) => {
      const own = start();
      const { me, hero, spies } = own;
      inside(me);
      vi.spyOn(me.helping, "tend").mockReturnValue(true);
      so(own);
      const got: unknown[] = [];
      spies.fight.mockImplementation((w) => {
        got.push(w.fire, w.tap, w.aim);
        Object.assign(hero, { dx: 0.6, dy: 0.8 });
      });
      Object.assign(hero, { dx: 1, dy: 0 });
      own.move(wish);
      return [...got, hero.dx, hero.dy];
    };
    expect(hands(nothing)).toEqual([true, true, 1, 0.6, 0.8]);
    const [calm, still] = [
      [false, false, 1, 0.6, 0.8],
      [false, false, 1, 1, 0],
    ];
    expect(hands(({ me }) => Object.assign(me, { inBed: {} }))).toEqual(still);
    expect(hands(({ me }) => Object.assign(me, { seat: {} }))).toEqual(still);
    expect(hands(({ me }) => Object.assign(me.law, { cuffs: true }))).toEqual(still);
    expect(hands(({ me }) => Object.assign(me.chores, { works: true }))).toEqual(calm);
    expect(hands(({ me }) => Object.assign(me, { holdup: {} }))).toEqual(calm);
    expect(hands(({ me }) => Object.assign(me, { breaking: {} }))).toEqual(calm);
  });

  test("and their vehicle: what they really wanted", () => {
    const { spies, move } = start();
    move({ special: true, fire: true });
    expect(spies.act.mock.calls).toEqual([[{ ...HANDS, special: true, fire: true }]]);
  });
});
