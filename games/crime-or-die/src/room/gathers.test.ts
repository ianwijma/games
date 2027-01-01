/**
 * What the owner's device tells one player of each thing that is there: from which distance, how many of them, in which order, and what it
 * says of one in the traffic, of somebody on the street and of a loose car. Everything stands where it just counts, and just does not. What
 * lies, burns and floats there, and what they heard of before: `gathers-lies.test.ts`. How often it comes along, and what did not fit:
 * `told.test.ts`.
 *
 * It looks at the message as a page reads it, and not at who puts it together. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { giveHeft } from "../drive/heft";
import { vehicleOf } from "../drive/vehicles";
import { hashText } from "../map/num";
import { SHIP } from "../play/vessel";
import { at, flying, idsOf, must, outside, pool, rig, type Spot } from "./testgathers";
import { drives, floats, openSea, SEA, type Sea, stands, walks } from "./testsea";
import { fleetAt, type Near } from "./wire";

afterEach(() => {
  vi.restoreAllMocks();
});
/** How many metres to the east of Ann each of them is. */
const eastOf = (all: readonly { x: number }[]) => all.map((o) => Math.round(o.x - SEA.x));
/** Pushes it, and gives it back. */
const puts = <T>(list: unknown[], one: T): T => {
  list.push(one);
  return one;
};

/** So many metres outside of the picture of a player they still hear of it. */
const REACHES: [
  what: keyof Near,
  more: number,
  puts: (room: Sea) => Spot,
  told?: (near: Near) => number,
][] = [
  ["bodies", 28, (room) => drives(room, 0)],
  ["bodies", 28, (room) => drives(room, 0, 4)],
  ["walkers", 9, (room) => walks(room, 0)],
  ["cars", 40, (room) => stands(room, "merrow", 0)],
  [
    "trailers",
    40,
    ({ live: { town } }) => {
      town.leaveAgain({ id: 9, kind: "tank", ...SEA, dir: 0 });
      return must(town.trailers[0]);
    },
  ],
  [
    "fires",
    20,
    ({ live }) => puts(live.town.systems.fire.all, { ...SEA, h: 2, left: 20, water: 1, tree: {} }),
  ],
  ["jets", 20, ({ live }) => puts(live.flow.brigade.jets, { ...SEA, tx: 3000, ty: 2000 })],
  ["cranes", 60, ({ bo }) => Object.assign(bo, { rig: rig("spot:0:1") }).rig],
  [
    "drops",
    4,
    ({ live }) => puts(live.town.systems.finds.all, { id: 1, what: "health", ...SEA, h: 0 }),
  ],
  ["pools", 9, ({ live }) => puts(live.town.systems.shells.pools, pool())],
  ["pools", 9, (room) => puts(must(all(room, "smoke")), { ...SEA, h: 5 })],
  ["pools", 9, (room) => puts(must(all(room, "walls")), { ...SEA, h: 5, behind: "wall", out: 1 })],
  [
    "hoses",
    6,
    ({ live }) => {
      const end = { ...SEA };
      const line = [at(900, 900), end];
      vi.spyOn(live.town.systems.fire, "hosesFor").mockReturnValue([{ line, spray: null }]);
      return end;
    },
  ],
  [
    "strips",
    80,
    ({ live }) =>
      puts(live.town.systems.desk.strips, { id: 1, ...SEA, dir: 1, long: 5, out: true }),
  ],
  [
    "air",
    110,
    ({ live }) => {
      const own = { ...flying };
      vi.spyOn(live.town.systems.helicopters, "flying", "get").mockReturnValue(own);
      return own;
    },
    ({ air }) => (air ? 1 : 0),
  ],
];
function all(room: Sea, what: "smoke" | "walls"): unknown[] {
  const list: unknown[] = [];
  outside(room, what, list);
  return list;
}

describe("from which distance", () => {
  test.each(REACHES)("%s, %d metres outside of the picture", (what, more, puts, told) => {
    const room = openSea();
    const { ann, live } = room;
    // Another width than height, or nobody sees that those change places.
    ann.see = [50, 30];
    const drops = what === "drops";
    const thing = puts(room);
    if (drops) Object.assign(thing, { shop: 0, from: "", much: 0 });
    const [w, h] = [50 + more, 30 + more];
    const hears = (dx: number, dy: number) => {
      Object.assign(thing, at(dx, dy));
      const near = room.hears();
      return told ? told(near) : (near[what] as unknown[]).length;
    };
    for (const [far, count] of [
      [-0.1, 1],
      [0, 0],
      [0.1, 0],
    ] as const) {
      const spots = [
        [w + far, 0],
        [-w - far, 0],
        [0, h + far],
        [0, -h - far],
      ] as const;
      expect(
        spots.map(([dx, dy]) => hears(dx, dy)),
        `${far} metres further`,
      ).toEqual([count, count, count, count]);
    }
    // Who works a crane looks at its hook.
    ann.rig = rig("spot:0:9", at(200, 100));
    expect([hears(200 + w - 0.1, 100), hears(200 + w + 0.1, 100), hears(0, 0)]).toEqual(
      // Their own crane is one that they hear of too.
      what === "cranes" ? [2, 1, 1] : [1, 0, 0],
    );
    expect(live.guests.size).toBe(2);
  });

  test("a ship within 260 metres of them, whatever the picture is", () => {
    const room = openSea();
    const ship = stands(room, SHIP.name, 0);
    const hears = (dx: number, dy: number) => {
      Object.assign(ship, at(dx, dy));
      return room.hears().cars.length;
    };
    expect([hears(200, 165), hears(200, 167), hears(-200, -165), hears(-200, -167)]).toEqual([
      ...[1, 0, 1, 0],
    ]);
    // Exactly 260 is too far.
    expect(hears(100, 240)).toBe(0);
    // Who works a crane looks at its hook, and not round themselves.
    room.ann.rig = rig("spot:0:9", at(200, 100));
    expect([hears(420, 100), hears(-80, 0)]).toEqual([1, 0]);
  });

  test("oil within 260 metres, and a raft when its side is", () => {
    const room = openSea();
    const { live, ann } = room;
    const { town } = live;
    const slick = town.systems.oil.spill(SEA.x, SEA.y, 5);
    const oil = (dx: number, dy: number) => {
      Object.assign(slick, at(dx, dy));
      // As if they never heard of it.
      ann.told.clear();
      return room.hears().oil.length;
    };
    expect([oil(200, 165), oil(200, 167), oil(-200, -165), oil(-200, -167)]).toEqual([1, 0, 1, 0]);
    // Exactly 260 is still close, and that is not so for a ship.
    expect(oil(100, 240)).toBe(1);

    const raft = floats(room);
    expect(raft.far).toBeGreaterThan(2);
    const floatsAt = (dx: number, dy: number) => {
      raft.place({ ...at(dx, dy), dir: 0 });
      ann.adrift = { quiet: 3, stamps: town.systems.rafts.stamps };
      return must(room.hears().rafts).length;
    };
    const [closer, further] = [260 + raft.far - 0.1, 260 + raft.far + 0.1];
    expect(floatsAt(closer * 0.6, closer * -0.8)).toBe(1);
    expect(floatsAt(further * 0.6, further * -0.8)).toBe(0);

    // Around the hook of their crane, both of them.
    ann.rig = rig("spot:0:9", at(200, 100));
    expect([oil(420, 100), oil(-80, 0)]).toEqual([1, 0]);
    expect([floatsAt(420, 100), floatsAt(-80, 0)]).toEqual([1, 0]);
  });
});

describe("the most of each, and those are the closest", () => {
  /** As many as there are, from far away to close by: 1, 2, 3 and so on metres to the east. */
  const east = (many: number, step = 1) =>
    Array.from({ length: many }, (_, k) => (many - k) * step).map((dx) => at(dx, 0));
  const first = (many: number, step = 1) =>
    Array.from({ length: many }, (_, k) => Math.round((k + 1) * step));

  test("90 in the traffic: trams and buses first, however far they are", () => {
    const room = openSea();
    for (const spot of east(95, 0.5)) Object.assign(drives(room, 0), spot);
    for (const dx of [80, 60]) drives(room, dx, 4);
    const { bodies } = room.hears();
    expect(bodies).toHaveLength(90);
    expect(eastOf(bodies).slice(0, 2)).toEqual([60, 80]);
    expect(eastOf(bodies).slice(2)).toEqual(first(88, 0.5));
    // With a lot of those, too.
    for (const spot of east(94, 0.5)) Object.assign(drives(room, 0, 4), spot);
    const lines = room.hears().bodies.filter((b) => b.line);
    expect(lines.length).toBeGreaterThan(80);
    expect(room.hears().bodies.some((b) => !b.line)).toBe(false);
  });

  test("130 people", () => {
    const room = openSea();
    for (const spot of east(133, 0.5)) Object.assign(walks(room, 0), spot);
    expect(eastOf(room.hears().walkers)).toEqual(first(130, 0.5));
  });

  test("close by is that to every side", () => {
    const room = openSea();
    const spots = [at(-9, 0), at(0, 5), at(3, 4.5), at(0, -7), at(2, 0), at(6, -6)];
    const all = spots.map((spot) => Object.assign(stands(room, "pipkin", 0), spot));
    const order = [4, 1, 2, 3, 5, 0].map((k) => must(all[k]).id);
    expect(idsOf(room.hears().cars)).toEqual(order);
  });

  test("40 cars, and besides those what is theirs or a ship", () => {
    const room = openSea();
    const { ann } = room;
    for (const spot of east(43)) Object.assign(stands(room, "pipkin", 0), spot);
    expect(eastOf(room.hears().cars)).toEqual(first(40));
    // The closest one is theirs: it counts once.
    ann.hero.car = must(room.live.town.loose[42]);
    expect(eastOf(room.hears().cars)).toEqual(first(40));
    ann.hero.car = must(room.live.town.loose[0]);
    expect(eastOf(room.hears().cars)).toEqual([43, ...first(40)]);
  });

  test("first the car they drive, the one they sit in, their load and the ships, however far", () => {
    const room = openSea();
    const { ann } = room;
    const names = ["merrow", "cab", "pipkin", SHIP.name, "pipkin", "cab"];
    const cars = names.map((name, k) => stands(room, name, 2 + k));
    const [car, rides, load, ship, , far] = cars.map(must);
    for (const c of [car, rides, load]) Object.assign(must(c), at(500, 0));
    Object.assign(must(ship), at(200, 0));
    Object.assign(must(far), at(1, 0));
    Object.assign(ann.hero, { car, rides });
    ann.load = must(load);
    const near = room.hears();
    expect(idsOf(near.cars)).toEqual([1, 2, 3, 4, 6, 5]);
    expect([near.car, near.along, near.load]).toEqual([1, 2, 3]);
    // Everything of it can be the same one.
    Object.assign(ann.hero, { rides: car });
    ann.load = must(car);
    expect(idsOf(room.hears().cars)).toEqual([1, 4, 6, 5]);
  });

  test("20 trailers, 12 things to pick up and 12 rows of spikes", () => {
    const room = openSea();
    const { town } = room.live;
    east(22).forEach((spot, k) => {
      town.leaveAgain({ id: 50 + k, kind: "box", ...spot, dir: 0 });
      const drop = { id: 100 + k, what: "health" as const, ...spot, h: 0 };
      town.systems.finds.all.push({ ...drop, much: 0, from: "", shop: 0 });
      town.systems.desk.strips.push({ id: 200 + k, ...spot, dir: 1, long: 5, out: true });
    });
    const { trailers, drops, strips } = room.hears();
    expect(eastOf(trailers)).toEqual(first(20));
    expect(eastOf(drops)).toEqual(first(12));
    expect(eastOf(strips)).toEqual(first(12));
  });

  test("12 rafts, by their side and not by their middle", () => {
    const room = openSea();
    const { live } = room;
    // A long one, whose side is closer than those of all others.
    const long = floats(room, 60);
    long.place({ ...at(50, 0), dir: 0 });
    const others = east(13, 3).map((spot): ReturnType<typeof floats> => {
      const raft = floats(room);
      raft.place({ ...spot, x: spot.x + 40, dir: 0 });
      return raft;
    });
    expect(long.far - must(others[0]).far).toBeGreaterThan(20);
    const { rafts } = room.hears();
    const close = [...others].reverse().slice(0, 11);
    expect(idsOf(must(rafts))).toEqual([long.id, ...idsOf(close)]);
    expect(live.town.systems.rafts.all).toHaveLength(14);
  });

  test("40 flames, 12 columns of smoke and 18 flames on the outside", () => {
    const room = openSea();
    const { shells } = room.live.town.systems;
    for (const spot of east(43, 0.5)) shells.pools.push(pool({ ...spot, left: 3 }));
    const kinds = () => {
      const { pools } = room.hears();
      return [undefined, "smoke", "wall"].map((k) => eastOf(pools.filter((p) => p.behind === k)));
    };
    expect(kinds()).toEqual([first(40, 0.5), [], []]);
    shells.pools.length = 0;
    outside(room, "smoke", [...east(14).map((spot) => ({ ...spot, h: 9 }))]);
    outside(room, "walls", [...east(20).map((s) => ({ ...s, h: 3, behind: "wall", out: 1 }))]);
    expect(kinds()).toEqual([[], first(12), first(18)]);
    // What burns behind a wall comes before what comes out of a roof.
    for (const spot of east(5)) shells.pools.push(pool({ ...spot, x: spot.x + 30, shop: 777_777 }));
    expect(kinds()).toEqual([[], [...first(5).map((v) => v + 30), ...first(7)], first(18)]);
    for (const spot of east(9)) shells.pools.push(pool({ ...spot, x: spot.x + 20, shop: 777_777 }));
    expect(kinds()[1]).toEqual([...first(9).map((v) => v + 20), 31, 32, 33]);
  });

  test("what they cannot see takes no place of what they can, however close it is", () => {
    const room = openSea();
    const { stands: doors, systems } = room.live.town;
    const { finds, shells } = systems;
    for (const spot of east(12)) finds.drop("health", { ...spot, h: 0 }, { shop: 777_777 });
    finds.drop("pistol", { ...at(20, 0), h: 0 });
    vi.spyOn(doors, "isOpenAt").mockReturnValue(false);
    // In a station below the street.
    for (const spot of east(40, 0.5)) shells.pools.push(pool({ ...spot, shop: 1_001 }));
    shells.pools.push(pool(at(25, 0)));
    const { drops, pools } = room.hears();
    expect([eastOf(drops), eastOf(pools)]).toEqual([[20], [25]]);
  });
});

describe("what is said of one in the traffic", () => {
  test("where it is, how it drives, and whether it has a siren on", () => {
    const room = openSea();
    const b = drives(room, 7);
    Object.assign(b, { h: -3, dx: 0.6, dy: 0.8, v: 6.2, braking: true });
    const is = () => must(room.hears().bodies[0]);
    const first = is();
    expect(first).toMatchObject({ h: -3, v: 6.2, braking: true, siren: false, line: null });
    expect(first.dir).toBeCloseTo(Math.atan2(0.8, 0.6), 3);
    expect(first.tail).toBe(first.dir);
    const { name } = must(b.vehicle);
    expect(first.look).toMatchObject({ vehicle: fleetAt(name), colour: b.colour, trailer: null });
    expect(first.look?.dice).toBeCloseTo(0.25, 2);
    // An ambulance that has to stop right here.
    Object.assign(b, { stop: 0, braking: false });
    expect(is()).toMatchObject({ siren: true, braking: false });
  });

  test("of a tram or a bus: which one of which line, and how far it is", () => {
    const room = openSea();
    Object.assign(drives(room, 7, 4), { number: 3, leg: 1, s: 123.45, vehicle: undefined });
    const [bus] = room.hears().bodies;
    expect(bus).toMatchObject({ line: { service: 4, number: 3, leg: 1, at: 123.45 }, look: null });
  });

  test("one without looks takes no place of those that have them", () => {
    const room = openSea();
    for (let k = 0; k < 5; k++) drives(room, 40 + k, 4).vehicle = undefined;
    for (let k = 0; k < 16; k++) drives(room, 2 + k);
    const { bodies } = room.hears();
    expect(bodies.map((b) => b.look !== null)).toEqual([
      ...Array.from({ length: 5 }, () => false),
      ...Array.from({ length: 14 }, () => true),
      ...[false, false],
    ]);
  });

  test("a lorry with a trailer is where its front is, and the trailer looks another way", () => {
    const room = openSea();
    const b = drives(room, 7);
    const goliard = vehicleOf("goliard");
    /** It comes round a bend: so far along it, it is there. */
    const bend = (s: number) => at(s, (s * s) / 50);
    const locate = (s: number, out: Spot) => Object.assign(out, bend(s));
    Object.assign(b, { long: 16.5, s: 10, trailer: "logs", vehicle: goliard, locate });
    const is = () => must(room.hears().bodies[0]);
    const lorry = is();
    // Half a lorry behind the very front of it.
    const front = bend(10 + 8.25 - goliard.long / 2);
    expect([lorry.x, lorry.y]).toEqual([expect.closeTo(front.x, 1), expect.closeTo(front.y, 1)]);
    expect(lorry.dir).toBeCloseTo(Math.PI / 2, 3);
    // From 1.5 to 9 metres before the end of the trailer.
    const [back, further] = [bend(3.25), bend(10.75)];
    const tail = Math.atan2(further.y - back.y, further.x - back.x);
    expect(lorry.tail).toBeCloseTo(tail, 3);
    expect(lorry.look?.trailer).toBe("logs");
    b.vehicle = undefined;
    expect(eastOf([is()])).toEqual([10]);
  });
});

describe("what is said of somebody on the street", () => {
  const is = (room: Sea) => must(room.hears().walkers[0]);

  test("where they are and how they go", () => {
    const room = openSea();
    const w = walks(room, 4);
    Object.assign(w, { z: 1.5, low: -2, dx: -1, dy: 0, v: 3.1, hangs: true, state: "flee" });
    const first = is(room);
    expect(first).toMatchObject({ z: 1.5, low: -2, v: 3.1, state: "flee", hurt: false });
    expect(first.dir).toBeCloseTo(Math.PI, 1);
    expect(first.burns).toBe(false);
    expect(first.look).toMatchObject({ hangs: true, look: { kind: w.look.kind } });
    room.live.town.mess.ignite(w, 3);
    w.hurt = true;
    expect(is(room)).toMatchObject({ burns: true, hurt: true });
  });

  test("a medic kneels only while they work", () => {
    const room = openSea();
    const w = walks(room, 4);
    const kneels = vi.spyOn(room.live.flow.rescue, "kneels").mockReturnValue(true);
    expect(is(room).state).toBe("walk");
    w.state = "work";
    expect(is(room).state).toBe("kneel");
    expect(kneels).toHaveBeenCalledWith(w);
    kneels.mockReturnValue(false);
    expect(is(room).state).toBe("work");
  });

  test("for who fights every blow is another one, whether they are hurt or not", () => {
    const room = openSea();
    const w = walks(room, 4);
    w.state = "fight";
    const blows = [0, 1, 2, 3].map((swings) => {
      Object.assign(w, { swings, hurt: swings === 2 });
      return is(room).hurt;
    });
    expect(blows).toEqual([false, true, false, true]);
  });

  test("who is on another floor is not there, and has no number yet", () => {
    const room = openSea();
    const [hidden, seen] = [walks(room, 2), walks(room, 4)];
    const isSeen = vi.spyOn(room.live.town, "isSeen").mockImplementation((_, w) => w !== hidden);
    const told = () => room.hears().walkers.map((w) => `${w.id} at ${eastOf([w])}`);
    expect(told()).toEqual(["1 at 4"]);
    expect(isSeen.mock.calls).toEqual([
      [room.ann, hidden],
      [room.ann, seen],
    ]);
    isSeen.mockReturnValue(true);
    expect(told()).toEqual(["2 at 2", "1 at 4"]);
  });
});

describe("what is said of a loose car", () => {
  const is = (room: Sea) => must(room.hears().cars[0]);

  test("where it is, how it goes, and how it is", () => {
    const room = openSea();
    const c = stands(room, "merrow", 6, { h: -0.5, vx: 3, vy: -4, spin: 0.5, damage: 40 });
    Object.assign(c, { dir: 2, braking: true, doused: true, flat: true, mends: 7, dice: 0.2 });
    const first = is(room);
    expect(first).toMatchObject({ id: 1, h: -0.5, vx: 3, vy: -4, spin: 0.5, mends: 7 });
    expect(first).toMatchObject({ braking: true, doused: true, flat: true, fuse: false });
    expect(first).toMatchObject({ held: false, burst: false, dim: false, police: null });
    expect(first).toMatchObject({ driver: null, along: 0, trailer: null, tilt: null });
    expect([first.x, first.y]).toEqual([SEA.x + 6, SEA.y + 3]);
    expect(first.dir).toBeCloseTo(2, 3);
    expect(first.damage).toBeCloseTo(40, 0);
    const look = { vehicle: fleetAt("merrow"), colour: c.colour, trailer: null, moor: null };
    expect(first.look).toMatchObject({ ...look, was: hashText("thing:1") >>> 0, mates: 0 });
    expect(first.look?.dice).toBeCloseTo(0.2, 2);
  });

  test("a turret or an arm, and what lies on it", () => {
    const room = openSea();
    const c = stands(room, "merrow", 6);
    expect(is(room)).toMatchObject({ arm: null, locks: false, load: 0 });
    // Straight ahead is something else than none.
    Object.assign(c, { arm: 0, locks: true, load: 3 });
    expect(is(room)).toMatchObject({ arm: 0, locks: true, load: 3 });
    c.arm = 1.25;
    expect(is(room).arm).toBeCloseTo(1.25, 3);
  });

  test("it is about to explode from 85 on, until long after it did", () => {
    const room = openSea();
    const c = stands(room, "merrow", 6);
    const fuses = (
      [
        [84.9, 3],
        [85, 3],
        [85, -1.49],
        [85, -1.5],
        [100, Number.POSITIVE_INFINITY],
      ] as const
    ).map(([damage, fuse]) => {
      Object.assign(c, { damage, fuse });
      return is(room).fuse;
    });
    expect(fuses).toEqual([false, true, true, false, true]);
  });

  test("how it lies when it is turned over", () => {
    const room = openSea();
    const c = stands(room, "merrow", 6);
    giveHeft(c, [0, 1, 0, 0]);
    const { tilt } = is(room);
    expect(must(tilt).map((v) => Math.round(v * 100) / 100)).toEqual([0, 1, 0, 0]);
  });

  test("its trailer: where that is, and what", () => {
    const room = openSea();
    const c = stands(room, "goliard", 6);
    room.live.town.hangs(c, "logs", 0.5);
    Object.assign(must(c.trailer), { ...at(-3, 8), dir: 2.5 });
    const { trailer, look } = is(room);
    expect(trailer).toMatchObject(at(-3, 8));
    expect(trailer?.dir).toBeCloseTo(2.5, 3);
    expect(look?.trailer).toBe("logs");
  });

  test("who sits in it that does not play, and how a boat is held", () => {
    const room = openSea();
    const c = stands(room, "reel-deal", 6);
    Object.assign(c, { aboard: [{}, {}, {}], mates: 2, from: "" });
    const looks = () => {
      room.ann.told.clear();
      return must(is(room).look);
    };
    expect(looks()).toMatchObject({ aboard: 3, mates: 2, was: 0, moor: null });
    c.moor = { x: 1, y: 2, rope: 0 };
    expect(looks().moor).toBe("tie");
    c.moor = { x: 1, y: 2, rope: 5 };
    expect(looks().moor).toBe("anchor");
  });

  test("an officer in it, with or without its lights on", () => {
    const room = openSea();
    const c = stands(room, "merrow", 6);
    const { police } = room.live.town;
    const has = vi.spyOn(police, "has").mockReturnValue(true);
    const unit = vi.spyOn(police, "unitOf").mockReturnValue(null);
    expect(is(room).police).toBe("off");
    unit.mockReturnValue({ siren: false } as never);
    expect(is(room).police).toBe("off");
    unit.mockReturnValue({ siren: true } as never);
    expect(is(room).police).toBe("on");
    expect([has.mock.lastCall, unit.mock.lastCall]).toEqual([[c], [c]]);
    // It is still theirs, but nobody sits in it.
    has.mockReturnValue(false);
    expect(is(room).police).toBeNull();
  });

  test("whether somebody has it on their hook", () => {
    const room = openSea();
    const [a, b] = [stands(room, "merrow", 6), stands(room, "merrow", 7)];
    room.bo.load = b;
    expect(room.hears().cars.map((c) => [c.id, c.held])).toEqual([
      [a.id, false],
      [b.id, true],
    ]);
  });

  test("who drives it by their seat, who sits beside them, and what only a driver does", () => {
    const room = openSea();
    const { live, ann, bo } = room;
    const c = stands(room, "merrow", 6, { burst: true, dim: true });
    const who = () => {
      const { driver, along, burst, dim } = is(room);
      return [driver, along, burst, dim];
    };
    // Whoever jumped out took their foot off the gas.
    expect(who()).toEqual([null, 0, false, false]);
    bo.hero.car = c;
    expect(who()).toEqual([1, 0, true, true]);
    ann.hero.car = c;
    expect(who()).toEqual([0, 0, true, true]);
    ann.hero.car = null;
    ann.hero.rides = c;
    live.join("cy").hero.rides = c;
    expect(who()).toEqual([1, 2, true, true]);
    // Only the one of the two that it does.
    Object.assign(c, { burst: false });
    expect(who()).toEqual([1, 2, false, true]);
    Object.assign(c, { burst: true, dim: false });
    expect(who()).toEqual([1, 2, true, false]);
    // Somebody that nobody counts, such as a player who just came in.
    live.seats = ["ann"];
    expect(who()).toEqual([null, 0, false, false]);
  });

  test("the wheel is free for who sits beside somebody who said nothing for a second", () => {
    const room = openSea();
    const { ann, bo } = room;
    const c = stands(room, "merrow", 6, { burst: true, dim: true });
    bo.hero.car = c;
    const driver = (silent: number) => {
      bo.silent = silent;
      return is(room).driver;
    };
    // For who only looks at it they still drive.
    expect(driver(5)).toBe(1);
    ann.hero.rides = c;
    expect([driver(0.99), driver(1)]).toEqual([1, null]);
    expect(is(room)).toMatchObject({ burst: false, dim: false });
    ann.hero.rides = stands(room, "merrow", 7);
    expect(room.hears().cars.map((o) => o.driver)).toEqual([null, 1]);
  });
});
