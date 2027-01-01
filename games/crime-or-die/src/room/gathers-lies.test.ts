/** What the owner's device tells one player of what lies, burns and floats there, of what they heard before, and of themselves. See `gathers.test.ts`. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { at, flying, idsOf, must, outside, pool, rig } from "./testgathers";
import { drives, floats, openSea, pose, SEA, type Sea, stands, walks } from "./testsea";
import type { Near } from "./wire";

afterEach(() => {
  vi.restoreAllMocks();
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
      town.systems.shells.pools.splice(0, 9, pool({ ...at(2 + k, 0), shop: place }));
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
      town.systems.shells.pools.push(pool({ ...at(dx, 1), shop }));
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
    const { pools } = live.town.systems.shells;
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
