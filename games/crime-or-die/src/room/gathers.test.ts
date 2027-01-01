/**
 * What the owner's device tells one player of each thing that is there: from which distance, how many of them, in which order, and what it
 * says of one. Everything stands where it just counts, and just does not. How often it comes along, and what did not fit: `told.test.ts`.
 *
 * It looks at the message as a page reads it, and not at who puts it together. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { giveHeft } from "../drive/heft";
import { vehicleOf } from "../drive/vehicles";
import type { Rig } from "../features/docks/types";
import type { Flying } from "../features/helicopters/types";
import { hashText } from "../map/num";
import type { Pool } from "../play/shells";
import { SHIP } from "../play/vessel";
import { drives, floats, openSea, pose, SEA, type Sea, stands, walks } from "./testsea";
import { fleetAt, type Near } from "./wire";

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
interface Spot {
  x: number;
  y: number;
}
const at = (dx: number, dy: number): Spot => ({ x: SEA.x + dx, y: SEA.y + dy });
const idsOf = (all: readonly { id: number }[]) => all.map((o) => o.id);
/** How many metres to the east of Ann each of them is. */
const eastOf = (all: readonly { x: number }[]) => all.map((o) => Math.round(o.x - SEA.x));

const pool = (more: Partial<Pool> = {}): Pool => ({
  ...{ ...SEA, h: 0.5, left: 3, by: null, shop: 0, wide: 2.6 },
  ...more,
});
const flying: Flying = {
  ...{ ...SEA, h: 9, dir: 1, lx: SEA.x, ly: SEA.y, sees: false, whole: 1, falls: false },
  ...{ army: false, gun: "off", gx: SEA.x, gy: SEA.y },
};
const rig = (crane: string, more: Partial<Rig> = {}): Rig => ({
  ...{ crane, turn: 1, out: 10, high: 20, ...SEA, load: null },
  ...more,
});
/** Pushes it, and gives it back. */
const puts = <T>(list: unknown[], one: T): T => {
  list.push(one);
  return one;
};
/** What the fire of a building looks like from the street: that follows from the building, and there is none out here. */
const outside = ({ live }: Sea, what: "smoke" | "walls", all: unknown[]) =>
  vi.spyOn(live.town.systems.fire.spread, what, "get").mockReturnValue(all as never);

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
  ["pools", 9, ({ live }) => puts(live.town.shells.pools, pool())],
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
    const { shells } = room.live.town;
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
    const { shells, stands: doors, systems } = room.live.town;
    const { finds } = systems;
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

describe("what lies, burns and hangs there", () => {
  test("a trailer, and a tree that burns, but not a car that does", () => {
    const room = openSea();
    const { town } = room.live;
    town.leaveAgain({ id: 40, kind: "tank", ...at(3, 4), dir: 1 });
    const fire = { ...at(5, 6), h: 2.5, left: 21, water: 1.5 };
    town.systems.fire.all.push(
      { ...fire, tree: {} } as never,
      { ...fire, ...SEA, tree: null } as never,
    );
    const { trailers, fires } = room.hears();
    expect(trailers).toEqual([{ id: 40, kind: "tank", ...at(3, 4), dir: expect.closeTo(1, 3) }]);
    expect(fires).toEqual([fire]);
  });

  test("water: of who plays first, and then of the fire brigade", () => {
    const room = openSea();
    const { live, bo } = room;
    const jet = (dx: number) => ({ ...at(dx, 1), tx: SEA.x + dx, ty: SEA.y + 9 });
    bo.hero.car = stands(room, "fire-engine", 3);
    bo.pose = pose({ sprays: true, state: "drive" });
    const spray = vi.spyOn(live.town.systems.fire, "spray").mockReturnValue(jet(3));
    live.step([]);
    live.flow.brigade.jets.push(jet(-7), jet(400));
    expect(room.hears().jets).toEqual([jet(3), jet(-7)]);
    // As often as the town steps, and a page only has to draw one.
    expect(spray.mock.calls.length).toBeGreaterThan(1);
  });

  test("the cranes that players work, and which one is theirs", () => {
    const room = openSea();
    const { ann, bo } = room;
    ann.rig = rig("spot:0:1", { ...at(9, 9), turn: 1.5, out: 11, high: 12 });
    bo.rig = rig("spot:0:2", { ...at(20, 9), turn: 2.5, out: 13, high: 14 });
    // A forklift has no name.
    room.live.join("cy").rig = rig("");
    const [mine, other] = [
      { key: "spot:0:1", turn: expect.closeTo(1.5, 3), out: 11, high: 12 },
      { key: "spot:0:2", turn: expect.closeTo(2.5, 3), out: 13, high: 14 },
    ];
    const cranes = [
      { ...mine, mine: true },
      { ...other, mine: false },
    ];
    expect(room.hears("ann").cranes).toEqual(cranes);
    expect(room.hears("bo").cranes).toEqual(cranes.map((c) => ({ ...c, mine: !c.mine })));
  });

  test("things to pick up in the same place as they are", () => {
    const room = openSea();
    const { town } = room.live;
    town.systems.finds.drop("pistol", { ...at(2, 3), h: -1.5 });
    town.systems.finds.drop("health", { ...at(4, 5), h: 0 }, { shop: 777_777 });
    const drop = () => room.hears().drops.map(({ what, x, y, h }) => ({ what, x, y, h }));
    expect(drop()).toEqual([{ what: "pistol", ...at(2, 3), h: -1.5 }]);
    room.ann.pose = pose({ shop: 777_777 });
    expect(drop()).toEqual([{ what: "health", ...at(4, 5), h: 0 }]);
  });

  test("a hose as soon as one bend of it is close, with all of it", () => {
    const room = openSea();
    const hosesFor = vi.spyOn(room.live.town.systems.fire, "hosesFor").mockReturnValue([
      { line: [at(70, 0), at(20, 0)], spray: at(1, 2) },
      { line: [at(70, 0), at(80, 0)], spray: null },
    ]);
    expect(room.hears().hoses).toEqual([{ line: [at(70, 0), at(20, 0)], spray: at(1, 2) }]);
    expect(hosesFor.mock.calls).toEqual([[room.ann]]);
  });

  test("spikes, a bridge that is closed far away, and buses that are gone", () => {
    const room = openSea();
    const { town, flow } = room.live;
    const strip = { id: 3, ...at(2, 3), long: 5, out: true };
    town.systems.desk.strips.push({ ...strip, dir: 1 });
    town.systems.desk.closed.push({ ...at(600, 500), dx: 1, dy: 0, half: 6 });
    vi.spyOn(flow, "stolen").mockReturnValue([{ service: 2, number: 3 }]);
    const { strips, closed, missing } = room.hears();
    expect(strips).toEqual([{ ...strip, dir: expect.closeTo(1, 1) }]);
    expect(closed).toMatchObject([{ ...at(600, 500), half: 6 }]);
    expect(missing).toEqual([{ service: 2, number: 3 }]);
  });

  test("the helicopter as it is", () => {
    const room = openSea();
    const own = { ...flying, ...at(9, 8), sees: true, falls: true };
    vi.spyOn(room.live.town.systems.helicopters, "flying", "get").mockReturnValue(own);
    const { air } = room.hears();
    expect(air).toMatchObject({ ...at(9, 8), sees: true, falls: true, h: 9 });
  });
});

describe("fire, as they see it from where they are", () => {
  const [OWN, OTHER, STATION] = [777_777, 888_888, 1_001] as const;
  /** What Ann, who is there, sees of a fire in each of those places. */
  const sees = (shop: number, isOpen = false) => {
    const room = openSea();
    const { town } = room.live;
    if (shop !== 0) room.ann.pose = pose({ shop });
    vi.spyOn(town.stands, "isOpenAt").mockReturnValue(isOpen);
    return [0, OWN, OTHER, STATION].map((place, k) => {
      town.shells.pools.splice(0, 9, pool({ ...at(2 + k, 0), shop: place }));
      const [p, ...more] = room.hears().pools;
      expect(more).toEqual([]);
      return p ? (p.behind ?? "fire") : "nothing";
    });
  };
  test("on the street: smoke out of a shop that is closed, and nothing of a station below it", () => {
    expect(sees(0)).toEqual(["fire", "smoke", "smoke", "nothing"]);
    expect(sees(0, true)).toEqual(["fire", "fire", "fire", "fire"]);
  });
  test("in a shop: only of that one, and the street when it is open to that", () => {
    expect(sees(OWN)).toEqual(["nothing", "fire", "nothing", "nothing"]);
    expect(sees(OWN, true)).toEqual(["fire", "fire", "nothing", "nothing"]);
  });

  test("whether a shop is open to them is asked once, at the closest flame in there", () => {
    const room = openSea();
    const { town } = room.live;
    const together = vi.spyOn(town, "together").mockReturnValue(false);
    for (const [dx, shop] of [
      [9, OWN],
      [3, OWN],
      [5, OTHER],
      [6, OWN],
    ] as const) {
      town.shells.pools.push(pool({ ...at(dx, 1), shop }));
    }
    expect(room.hears().pools).toHaveLength(4);
    expect(together.mock.calls).toEqual([
      [OWN, 0, SEA.x + 3, SEA.y + 1],
      [OTHER, 0, SEA.x + 5, SEA.y + 1],
    ]);
  });

  test("a flame: whose it is, how wide, and for how long, up to seven seconds", () => {
    const room = openSea();
    const { ann, bo, live } = room;
    const { pools } = live.town.shells;
    pools.push(pool({ ...at(1, 2), by: ann, left: 3, wide: 2.6, h: 1.5 }));
    pools.push(pool({ ...at(3, 2), by: bo, left: 7.5, wide: 1.1, h: 0 }));
    const [mine, other] = room.hears().pools;
    expect(mine).toMatchObject({ ...at(1, 2), h: 1.5, mine: true, left: 3, wide: 2.6 });
    // Not one bit more, or it is the bit that says whose it is.
    expect(other).toMatchObject({ ...at(3, 2), h: 0, mine: false, left: 7, wide: 1.1 });
  });

  test("the outside of a building: smoke, flames on the walls, and nothing of it in a shop", () => {
    const room = openSea();
    const [smoke, wall] = [
      { ...at(2, 3), h: 12 },
      { ...at(4, 5), h: 3, behind: "wall", out: Math.PI / 2 },
    ];
    outside(room, "smoke", [smoke]);
    outside(room, "walls", [wall]);
    const { pools } = room.hears();
    expect(pools).toMatchObject([{ ...smoke, behind: "smoke" }, wall]);
    room.ann.pose = pose({ shop: OWN });
    expect(room.hears().pools).toEqual([]);
  });
});

describe("what floats", () => {
  test("a raft: how it goes, and what it is made of for the three closest", () => {
    const room = openSea();
    const rafts = [40, 30, 20, 10].map((dx, k) => {
      const raft = floats(room);
      raft.place({ ...at(dx, 5), dir: 0.5 + k / 10 });
      return Object.assign(raft, { vx: 1 + k, vy: -2, spin: 0.25 });
    });
    const told = must(room.hears().rafts);
    expect(idsOf(told)).toEqual(idsOf([...rafts].reverse()));
    const [closest] = told;
    expect(closest).toMatchObject({ vx: 4, vy: -2, spin: 0.25, ...at(10, 5) });
    expect(closest?.dir).toBeCloseTo(0.8, 3);
    const [, , , last] = rafts;
    expect(closest?.look).toEqual({
      stamp: must(last).stamp,
      keys: [...must(last).planks.keys()],
    });
    expect(told.map((r) => r.look !== null)).toEqual([true, true, true, false]);
  });

  test("a new one comes at once, and from there they wait again", () => {
    const room = openSea();
    const { ann, bo } = room;
    floats(room);
    const told = (id?: string) => room.hears(id).rafts?.length ?? 0;
    expect([told(), told(), told()]).toEqual([1, 0, 0]);
    // Everybody has turns of their own, however often the others heard something in between.
    expect([told("bo"), told("bo")]).toEqual([1, 0]);
    expect([told(), told()]).toEqual([0, 1]);
    expect([told("bo"), told("bo"), told("bo")]).toEqual([0, 0, 1]);
    floats(room);
    expect([told(), told(), told(), told(), told()]).toEqual([2, 0, 0, 0, 2]);
    expect(ann.adrift).toEqual({ quiet: 0, stamps: 2 });
    expect(bo.adrift).toEqual({ quiet: 0, stamps: 1 });
    expect(told("bo")).toBe(2);
  });

  test("oil: only what they did not hear of yet, up to twelve patches", () => {
    const room = openSea();
    const { oil } = room.live.town.systems;
    for (let k = 0; k < 14; k++)
      oil.spill(SEA.x + k, SEA.y + 4, 5, { lit: k - 1, burns: 40, old: 2 });
    const ids = () => idsOf(room.hears().oil);
    const [first, last] = [Array.from({ length: 12 }, (_, k) => k + 1), [13, 14]];
    expect([ids(), ids(), ids(), ids()]).toEqual([first, first, first, last]);
    // Those two went out as well, though there are fourteen of them: three times, as all others.
    expect([ids(), ids(), ids(), ids()]).toEqual([last, last, [], []]);
    room.ann.told.clear();
    const [cold, burns] = room.hears().oil;
    expect(cold).toEqual({ id: 1, ...at(0, 4), wide: 5, old: 2, lit: -1, burns: 40 });
    expect(burns).toMatchObject({ id: 2, lit: 0 });
  });
});

describe("what they heard of before", () => {
  test("is kept by names that never mean two things", () => {
    const room = openSea();
    drives(room, 6);
    walks(room, 5);
    stands(room, "merrow", 7);
    for (let k = 0; k < 2; k++) {
      floats(room);
      room.live.town.systems.oil.spill(SEA.x + k, SEA.y, 5);
    }
    room.hears();
    const { told } = room.ann;
    expect([...told.keys()]).toEqual([1, 2, -1, -100_001, -100_002, -200_001, -200_002]);
    expect(told.get(-1)).toEqual({ times: 1, at: 0 });
  });

  test("what is not close any more is forgotten, but not before there are more than 600", () => {
    const room = openSea();
    const { told } = room.ann;
    drives(room, 6);
    stands(room, "merrow", 7);
    for (let k = 0; k < 4; k++) room.hears();
    const old = (many: number) => {
      for (let k = 0; told.size < many; k++) told.set(5000 + k, { times: 1, at: 0 });
    };
    old(600);
    room.hears();
    expect(told.size).toBe(600);
    old(601);
    room.hears();
    // What is still there does not come with its looks again.
    expect([...told]).toEqual([
      [1, { times: 3, at: 0 }],
      [-1, { times: 3, at: 0 }],
    ]);
  });

  test("a raft and oil are not forgotten either, when this message is about them", () => {
    const room = openSea();
    const { ann, live } = room;
    const { rafts, oil } = live.town.systems;
    floats(room);
    oil.spill(SEA.x, SEA.y, 5);
    const names = () => [-100_001, -200_001].map((key) => ann.told.get(key)?.times);
    const hears = (quiet: number) => {
      for (let k = 0; ann.told.size < 601; k++) ann.told.set(5000 + k, { times: 1, at: 0 });
      ann.adrift = { quiet, stamps: rafts.stamps };
      room.hears();
      return names();
    };
    room.hears();
    expect(names()).toEqual([1, 1]);
    // It is their turn: they go on counting, and what is not there any more is gone.
    expect(hears(3)).toEqual([2, 2]);
    expect(ann.told.size).toBe(2);
    // Between two turns a message is not about rafts.
    expect(hears(0)).toEqual([undefined, 3]);
  });

  /** Another street every time: 14 new ones in the traffic and 20 new people, that all come with their looks. */
  function streets(room: Sea, many: number) {
    const { flow } = room.live;
    return Array.from({ length: many }, () => {
      [flow.bodies, flow.people.walkers] = [[], []];
      for (let k = 1; k <= 14; k++) drives(room, k);
      for (let k = 1; k <= 20; k++) walks(room, k);
      return { bodies: flow.bodies, walkers: flow.people.walkers };
    });
  }
  const lookedAt = ({ bodies, walkers }: Near) =>
    [bodies, walkers].map((all) => all.filter((o) => o.look !== null).length);

  test("somebody who drives past 700 names: at the first message after 600 the old ones go", () => {
    const room = openSea();
    const { ann, live } = room;
    const sizes: number[] = [];
    const says = () => {
      const looks = lookedAt(room.hears());
      sizes.push(ann.told.size);
      return looks;
    };
    const [first] = streets(room, 1);
    for (let k = 0; k < 4; k++) says();
    expect(sizes).toEqual([34, 34, 34, 34]);
    for (let k = 0; k < 16; k++) {
      streets(room, 1);
      says();
    }
    expect(sizes.slice(-2)).toEqual([544, 578]);
    // The first street again: they know it all still, and it comes without its looks.
    const back = () => {
      live.flow.bodies = must(first).bodies;
      live.flow.people.walkers = must(first).walkers;
      return says();
    };
    expect(back()).toEqual([0, 0]);
    streets(room, 1);
    says();
    expect(sizes.at(-1)).toBe(612);
    // Now there are more than 600, so what is not there at this moment goes. This street is there.
    says();
    expect(sizes.at(-1)).toBe(34);
    expect(back()).toEqual([14, 20]);
    expect(sizes.at(-1)).toBe(68);
  });

  test("whoever leaves and comes back heard of nothing, and the others go on as they were", () => {
    const room = openSea();
    const { live, bo } = room;
    drives(room, 6);
    walks(room, 5);
    stands(room, "merrow", 7);
    floats(room);
    for (let k = 0; k < 4; k++) for (const id of ["ann", "bo"]) room.hears(id);
    const looks = (id: string) => {
      const { bodies, walkers, cars, rafts } = room.hears(id);
      return [...[bodies, walkers, cars].map((all) => all[0]?.look !== null), rafts?.length ?? 0];
    };
    live.leave("ann");
    expect(live.message("ann")).toBeNull();
    const again = live.join("ann");
    expect([again.told.size, again.adrift]).toEqual([0, { quiet: 0, stamps: 0 }]);
    Object.assign(again.hero, SEA);
    expect(looks("ann")).toEqual([true, true, true, 1]);
    // It is Bo's turn for the raft: that is in every fourth message.
    expect(looks("bo")).toEqual([false, false, false, 1]);
    expect(bo.told.size).toBe(4);
    // The numbers are those of before.
    expect(idsOf(room.hears("ann").bodies)).toEqual([1]);
  });

  test("three times right away, and then at exactly three seconds again", () => {
    const room = openSea();
    stands(room, "merrow", 7);
    const looks = (ticks: number) => {
      room.live.ticks = ticks;
      return room.hears().cars[0]?.look !== null;
    };
    expect([0, 0, 0, 0, 89, 90, 91, 179, 180].map(looks)).toEqual([
      ...[true, true, true, false, false, true],
      ...[false, false, true],
    ]);
  });

  test("whoever has their looks already leaves room for the next ones", () => {
    const room = openSea();
    for (let k = 0; k < 13; k++) stands(room, "pipkin", 3 + k);
    const looks = () => idsOf(room.hears().cars.filter((c) => c.look !== null));
    const first = Array.from({ length: 10 }, (_, k) => k + 1);
    const last = [11, 12, 13];
    expect([looks(), looks(), looks()]).toEqual([first, first, first]);
    expect([looks(), looks(), looks(), looks()]).toEqual([last, last, last, []]);
  });
});

describe("what they hear of themselves", () => {
  test("their money, how they are, what they have and what they said last", () => {
    const room = openSea();
    const { ann } = room;
    ann.done = 17;
    Object.assign(ann, { money: 4321, health: 42, armour: 55, helped: 3, asks: true, jails: 2 });
    ann.gear = [0, 24, -1, 3];
    ann.ups = { body: 1, vest: 2, aid: 3, bag: 1 };
    Object.assign(ann.law, { heat: 2, seen: true, cuffs: true });
    const near = room.hears();
    expect(near).toMatchObject({ ack: 17, money: 4321, helped: 3, asks: true, jails: 2 });
    expect([Math.round(near.health), Math.round(near.armour)]).toEqual([42, 55]);
    expect(near.gear.slice(0, 4)).toEqual([0, 24, -1, 3]);
    expect(near.ups).toEqual(ann.ups);
    expect(near.law).toMatchObject({ heat: 2, seen: true, cuffs: true });
    expect([near.x, near.y]).toEqual([SEA.x, SEA.y]);
    expect([near.car, near.along, near.load]).toEqual([0, 0, 0]);
  });

  test("what the casino, the job and the bags are for them, and not for somebody else", () => {
    const room = openSea();
    const { live, ann } = room;
    const { town } = live;
    const [table, job] = [{ game: "one", sum: 3 } as never, { part: 0.5, can: "take" } as never];
    const watched = { nerves: 1, blind: false, card: 5, told: true } as const;
    const { casinos } = town.systems;
    const asked = [
      vi.spyOn(casinos, "view").mockImplementation((by) => (by === ann ? table : null)),
      vi.spyOn(casinos, "watched").mockImplementation((by) => (by === ann ? watched : null)),
      vi.spyOn(casinos, "barred").mockImplementation((by) => (by === ann ? [4, 5] : [])),
      vi.spyOn(town.systems.jobs, "sight").mockImplementation((by) => (by === ann ? job : null)),
      vi.spyOn(town.systems.finds, "bagsFor"),
    ];
    vi.spyOn(town.systems.jobs, "locked", "get").mockReturnValue(8);
    town.systems.finds.drop("cash", { ...at(300, 0), h: 0 }, { much: 99, whose: "ann" });
    const own = { table, watched, barred: [4, 5], job, locked: 8 };
    expect(room.hears("ann")).toMatchObject(own);
    expect(room.hears("ann").bags).toMatchObject([{ ...at(300, 0), much: 99, mine: true }]);
    const none = { table: null, watched: null, barred: [], job: null, locked: 8 };
    expect(room.hears("bo")).toMatchObject(none);
    // Once in a message.
    for (const spy of asked) expect(spy).toHaveBeenCalledTimes(3);
  });
});

describe("where somebody is, for all the others", () => {
  test("as their own page says, and in somebody else's car where that is", () => {
    const { live, ann, bo } = openSea();
    expect(live.seen("ann")).toBeNull();
    expect(live.seen("nobody")).toBeNull();
    ann.money = 0;
    ann.pose = pose({ h: 2, dir: 1.5 });
    expect(live.seen("ann")).toEqual({ ...ann.pose, car: 0, cash: false, flashy: false });
    const car = live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, SEA.x + 40, SEA.y, 1);
    Object.assign(car, { h: -1 });
    bo.pose = pose();
    bo.hero.car = car;
    ann.hero.rides = car;
    ann.money = 1;
    const there = { x: car.x, y: car.y, h: -1, car: car.id };
    // Which way they look stays: they can shoot out of the window.
    expect(live.seen("ann")).toEqual({ ...ann.pose, ...there, cash: true, flashy: false });
    expect(live.seen("bo")).toMatchObject({ x: SEA.x, y: SEA.y, h: 0, car: car.id });
    vi.spyOn(ann, "flashy", "get").mockReturnValue(true);
    expect(live.seen("ann")?.flashy).toBe(true);
  });

  test("on a ferry where that is by now", () => {
    const { live, ann } = openSea();
    ann.pose = pose();
    const sailed = vi.spyOn(live.flow.ferries, "sailed").mockImplementation((s) => {
      return { ...s, x: 5, y: 6 };
    });
    expect(live.seen("ann")).toMatchObject(SEA);
    expect(sailed).not.toHaveBeenCalled();
    ann.at = 99.5;
    live.time = 100.25;
    expect(live.seen("ann")).toMatchObject({ x: 5, y: 6 });
    expect(sailed.mock.calls).toEqual([[{ ...ann.pose, t: 99.5 }, 100.25]]);
  });
});
