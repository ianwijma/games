/**
 * Who of the police there is, and what they drive: which car comes at which heat, how many of them and in which order, the army, and how much
 * of a blow each car feels. One look at a time, so it says exactly when something comes. Who has their turn first, what they forget, and whose
 * car it is: `policelists-look.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { FLEET, vehicleOf } from "../drive/vehicles";
import { CREW, lookOf } from "../people/folk";
import type { Body } from "../traffic/body";
import type { Strength } from "./law";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import { ridersOf } from "./riders";
import type { World } from "./world";
import { RED, policeStreet } from "./testlists";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, start, friend, sending } = policeStreet();
type Own = ReturnType<typeof start>;
/** `3 patrol, 2 patrol-fbi`, in the order in which they came. */
const inARow = (names: readonly string[]) => {
  const out: [name: string, many: number][] = [];
  for (const name of names) {
    const last = out[out.length - 1];
    if (last?.[0] === name) last[1]++;
    else out.push([name, 1]);
  }
  return out.map(([name, many]) => `${many} ${name}`).join(", ");
};

describe("which car comes", () => {
  /** For somebody alone, in a minute and a half: at heat 1, 2, 3, 4, 5 and 6. */
  const COMES: Record<Strength, readonly string[]> = {
    off: ["", "", "", "", "", ""],
    low: [
      "1 patrol",
      "2 patrol",
      "4 patrol",
      "1 patrol-van, 3 patrol-fbi",
      "1 patrol-riot, 2 patrol-van, 2 patrol-fbi",
      "1 army-carrier, 1 army-tank",
    ],
    normal: [
      "1 patrol",
      "3 patrol",
      "5 patrol",
      "1 patrol-van, 4 patrol-fbi",
      "1 patrol-riot, 2 patrol-van, 3 patrol-fbi",
      "2 army-carrier, 1 army-tank",
    ],
    high: [
      "2 patrol",
      "4 patrol",
      "6 patrol",
      "1 patrol-van, 6 patrol-fbi",
      "1 patrol-riot, 2 patrol-van, 5 patrol-fbi",
      "2 army-carrier, 1 army-tank, 1 army-carrier",
    ],
  };
  test.each(Object.entries(COMES))("with police that are %s, at every heat", (strength, rows) => {
    const all = rows.map((_, k) => {
      const { me, police, came, look } = sending(strength as Strength);
      police.accuse(me, k + 1);
      look(90);
      vi.restoreAllMocks();
      return inARow(came.map(({ name }) => name));
    });
    expect(all).toEqual(rows);
  });

  test("the first one after a moment, and then one every four seconds", () => {
    const { me, police, came, look } = sending("normal");
    police.accuse(me, 5);
    look(60);
    const [first = 0, ...later] = came.map(({ at }) => at);
    expect(first).toBeCloseTo(3, 0);
    let before = first;
    for (const at of later) {
      expect(at - before).toBeCloseTo(4, 0);
      before = at;
    }
    expect(came).toHaveLength(6);
  });

  test("the one that is lost comes again: the riot truck before the van, and those before a black car", () => {
    const { me, police, came, look } = sending("normal");
    police.accuse(me, 5);
    look(60);
    const lose = (name: string) => {
      const unit = police.units.find((u) => u.name === name);
      if (!unit) throw new Error(`no ${name}`);
      unit.gone = true;
    };
    came.length = 0;
    for (const name of ["patrol-fbi", "patrol-van", "patrol-riot"]) lose(name);
    look(20);
    expect(came.map(({ name }) => name)).toEqual(["patrol-riot", "patrol-van", "patrol-fbi"]);
    // One that still drives there, but is on its way out, does not count either.
    came.length = 0;
    lose("patrol-van");
    look(10);
    expect(came.map(({ name }) => name)).toEqual(["patrol-van"]);
  });

  test("for two players at once: who they want most first, and each their own", () => {
    const own = sending("normal");
    const { me, police, look } = own;
    const other = friend(own, 5);
    police.accuse(me, 2);
    police.accuse(other, 5);
    look(60);
    const rows = police.units.map((u) => `${u.file?.who === me ? "me" : "other"} ${u.name}`);
    expect(rows).toEqual([
      ...["other patrol-riot", "me patrol", "other patrol-van", "me patrol"],
      ...["other patrol-van", "me patrol", "other patrol-fbi", "other patrol-fbi"],
      "other patrol-fbi",
    ]);
  });

  test("twice as many for two players, and never more than fourteen: who walks or stands guard comes on top", () => {
    const many = (players: number, extra: (unit: Patrol, k: number) => void) => {
      const own = sending("normal");
      const { me, police, came, look } = own;
      for (let k = 0; k < 3; k++) {
        const unit = new Patrol(police);
        extra(unit, k);
        police.units.push(unit);
      }
      const all = [me, ...Array.from({ length: players - 1 }, (_, k) => friend(own, k + 1))];
      for (const who of all) police.accuse(who, 5);
      look(90);
      vi.restoreAllMocks();
      return came.length;
    };
    const foot = (unit: Patrol) => {
      unit.foot = true;
      unit.look({ x: 1e6, y: 0 });
    };
    const post = (unit: Patrol) => {
      unit.post = { x: 0, y: 0, dir: 0 };
    };
    expect([1, 2, 3].map((players) => many(players, foot))).toEqual([6, 12, 14]);
    expect(many(3, post)).toBe(14);
    // Three that drive somewhere else take their place.
    expect(many(3, (unit) => unit.look({ x: 1e6, y: 0 }))).toBe(11);
  });

  test("after a call an ordinary patrol car comes, two when it was bad, and one that is close goes itself", () => {
    const { police, came, look, patrol, hero } = sending("normal");
    police.reported(hero, false);
    look(12);
    expect(came.map(({ name }) => name)).toEqual(["patrol"]);
    police.reported(hero, true);
    look(12);
    expect(came.map(({ name }) => name)).toEqual(["patrol", "patrol", "patrol"]);
    came.length = 0;
    const near = patrol(-40);
    police.reported(hero, false);
    look(12);
    expect(came).toEqual([]);
    expect(near.place).toMatchObject({ x: hero.x, y: hero.y });
  });
});

describe("who goes where", () => {
  /** One of theirs, so many metres from the player, that does not do anything by itself. */
  const at = ({ police, hero }: Own, x: number, is: Partial<Patrol> = {}) => {
    const unit = new Patrol(police);
    unit.body = { x: hero.x + x, y: hero.y, vehicle: vehicleOf("patrol") } as Body;
    Object.assign(unit, is);
    police.units.push(unit);
    return unit;
  };

  test("two players with heat 5 each get a riot truck and two vans", () => {
    const own = sending("normal");
    const { me, police, look } = own;
    const other = friend(own, 5);
    for (const who of [me, other]) police.accuse(who, 5);
    look(60);
    for (const who of [me, other]) {
      const names = police.units.filter((u) => u.file?.who === who).map((u) => u.name);
      const count = (name: string) => names.filter((n) => n === name).length;
      expect(["patrol-riot", "patrol-van", "patrol-fbi"].map(count)).toEqual([1, 2, 3]);
    }
  });

  test("a riot truck that is gone in this very look does not count any more", () => {
    const { me, police, came, look } = sending("normal");
    police.accuse(me, 5);
    look(4);
    const [truck] = police.units;
    if (truck?.name !== "patrol-riot") throw new Error("no riot truck");
    truck.gone = true;
    look(5, () => {
      if (!police.units.includes(truck)) police.units.unshift(truck);
    });
    expect(came.map(({ name }) => name)).toEqual(["patrol-riot", "patrol-riot"]);
  });

  test("who stands guard for them, or walks, does not count for how many come", () => {
    const own = sending("normal");
    const { me, police, came, look } = own;
    police.accuse(me, 3);
    const file = police.fileOf(me);
    at(own, 1e6, { file, post: { x: 0, y: 0, dir: 0 } });
    at(own, 1e6, { file, foot: true });
    look(60);
    expect(inARow(came.map(({ name }) => name))).toBe("5 patrol");
  });

  test("one that is close and free goes after them, the closest first, and nobody else is sent then", () => {
    const goes = (...is: (readonly [x: number, is?: Partial<Patrol>])[]) => {
      const own = sending("normal");
      const { me, police, came, look } = own;
      const other = friend(own, 1e5);
      const units = is.map(([x, more]) => at(own, x, more));
      for (const u of units) {
        if (u.file) u.file = police.fileOf(other);
        if (u.prisoners.length > 0) u.prisoners.splice(0, 1, other);
      }
      police.accuse(me, 1);
      look(TICK);
      const who = units.findIndex((u) => u.file?.who === me);
      look(5);
      vi.restoreAllMocks();
      return [who, came.length];
    };
    expect(goes([129])).toEqual([0, 0]);
    expect(goes([131])).toEqual([-1, 1]);
    expect(goes([-90], [60], [-70])).toEqual([1, 0]);
    expect(goes([50, { army: true }], [90])).toEqual([1, 0]);
    // Who has somebody to go after already, or somebody in the back, does not turn round.
    expect(goes([50, { file: {} as never }], [90])).toEqual([1, 0]);
    expect(goes([50, { prisoners: [{}] as never }], [90])).toEqual([1, 0]);
  });

  test("one that is on its way out does not join, and who walks goes after them besides a car", () => {
    const own = sending("normal");
    const { me, police, look } = own;
    const [gone, walks, drives] = [at(own, 40), at(own, 50, { foot: true }), at(own, 90)];
    gone.gone = true;
    police.accuse(me, 1);
    look(TICK);
    expect([gone, walks, drives].map((u) => u.file?.who === me)).toEqual([false, true, true]);
  });

  test("a patrol car that drives by joins: the closest, no other kind, and not one that stands still", () => {
    const own = sending("normal");
    const { me, hero, town, flow, police, came, look, seat } = own;
    const drives = (x: number, name: string, stop: number | null = null) =>
      ({ x: hero.x + x, y: hero.y, h: 0, dx: 1, dy: 0, vehicle: vehicleOf(name), stop }) as Body;
    const near = drives(-80, "patrol");
    flow.bodies = [
      ...[drives(-30, "patrol", 12), drives(-40, "patrol-fbi"), drives(-50, "merrow")],
      ...[drives(120, "patrol"), near, drives(-100, "patrol")],
    ];
    const car = seat("patrol");
    hero.car = null;
    const out = vi.spyOn(town, "outOfTraffic").mockReturnValue(car);
    police.accuse(me, 1);
    look(TICK);
    expect(out.mock.calls.map(([body]) => body === near)).toEqual([true]);
    expect(police.units.map((u) => [u.car === car, u.file?.who === me])).toEqual([[true, true]]);
    expect(car.by?.police).toBe(true);
    look(5);
    expect(came).toEqual([]);
  });

  test("and when it cannot leave the traffic, or is too far away, one is sent", () => {
    for (const [x, asks] of [
      [-129, true],
      [-131, false],
    ] as const) {
      const { me, hero, town, flow, police, came, look } = sending("normal");
      const body = { x: hero.x + x, y: hero.y, h: 0, dx: -1, dy: 0, vehicle: vehicleOf("patrol") };
      flow.bodies = [{ ...body, stop: null } as Body];
      const out = vi.spyOn(town, "outOfTraffic").mockReturnValue(null as never);
      police.accuse(me, 1);
      look(4);
      expect(out.mock.calls.length > 0).toBe(asks);
      expect(came).toHaveLength(1);
      vi.restoreAllMocks();
    }
  });

  test("after calls: no more than there are, two for one call four seconds apart, and again when there is no way", () => {
    const { police, came, look, flow } = sending("normal");
    police.reported({ x: 5000, y: 0 }, true);
    look(12);
    const [first = 0, second = 0] = came.map(({ at }) => at);
    expect(second - first).toBeCloseTo(4, 0);
    const way = vi.mocked(flow.rescue.routeTo).mockReturnValue(null as never);
    police.reported({ x: 9000, y: 0 }, false);
    look(10);
    expect(came).toHaveLength(2);
    way.mockReturnValue([] as never);
    look(5);
    expect(came).toHaveLength(3);
    for (let k = 0; k < 9; k++) police.reported({ x: 1e4 * (k + 2), y: 0 }, false);
    look(30);
    expect(came).toHaveLength(7);
  });

  test("two places where somebody called: both get a car in the same look", () => {
    const own = sending("normal");
    const { police, town, hero, look } = own;
    const units = [at(own, -30), at(own, 30)];
    for (const x of [-100, 100]) police.reported({ x: hero.x + x, y: hero.y }, false);
    for (const job of police.jobs) job.next = town.now + TICK / 2;
    look(TICK);
    expect(police.jobs).toEqual([]);
    expect(units.map((u) => u.place && Math.round(u.place.x - hero.x))).toEqual([-100, 100]);
  });

  test("for a call one joins from further away than for somebody they chase", () => {
    const sent = (x: number) => {
      const own = sending("normal");
      const unit = at(own, x);
      own.police.reported(own.hero, false);
      own.look(5);
      return [unit.place !== null, own.came.length];
    };
    expect([sent(219), sent(221)]).toEqual([
      [true, 0],
      [false, 1],
    ]);
  });

  test("who walks a beat goes after the closest one they want, for as long as somebody saw that one just now", () => {
    const picks = (does: (own: Own & { other: World; unit: Patrol }) => void) => {
      const own = sending("off");
      own.police.strength = "normal";
      const { me, town, police } = own;
      const other = friend(own, 30);
      const unit = at(own, 0, { foot: true });
      town.now += TICK;
      police.tick();
      for (const who of [me, other]) police.accuse(who, 1);
      does({ ...own, other, unit });
      town.now += TICK;
      police.tick();
      const who = unit.file?.who;
      vi.restoreAllMocks();
      return who === me ? "me" : who === other ? "other" : "nobody";
    };
    const moves = (x: number) => (own: Own & { unit: Patrol }) => {
      Object.assign(own.unit.body as Body, { x: own.hero.x + x });
    };
    expect([0, 14, 16, 60, 87, 89, -57, -59].map((x) => picks(moves(x)))).toEqual([
      ...["me", "me", "other", "other", "other", "nobody", "me", "nobody"],
    ]);
    expect(picks(({ police, me }) => Object.assign(police.fileOf(me), { hidden: 2 }))).toBe(
      "other",
    );
    expect(picks(({ police, me }) => police.accuse(me, 6))).toBe("other");
    expect(
      picks(({ unit, other }) => {
        unit.prisoners.push(other);
      }),
    ).toBe("nobody");
    expect(
      picks(({ unit }) => {
        unit.foot = false;
        unit.post = { x: 0, y: 0, dir: 0 };
        unit.army = true;
      }),
    ).toBe("nobody");
  });
});

describe("the army", () => {
  test("takes over: whoever of the police was after them has nothing to do any more, but for who stands guard", () => {
    const { me, police, came, look } = sending("normal");
    police.accuse(me, 5);
    look(10);
    const [first, second] = police.units;
    if (!first || !second) throw new Error("nobody came");
    second.post = { x: 0, y: 0, dir: 0 };
    came.length = 0;
    police.accuse(me, 6);
    look(TICK);
    expect(first.file).toBeNull();
    expect(second.file?.who).toBe(me);
    look(4);
    expect(came.map(({ name }) => name)).toEqual(["army-carrier"]);
    look(1);
    expect(police.units[police.units.length - 1]?.file?.who).toBe(me);
  });

  test("a carrier every sixteen seconds, and none for who stands guard at a bridge", () => {
    const { me, police, came, look } = sending("high");
    police.accuse(me, 6);
    const guards = new Patrol(police);
    Object.assign(guards, { file: police.fileOf(me), post: { x: 0, y: 0, dir: 0 } });
    police.units.push(guards);
    look(90);
    const at = came.filter(({ name }) => name === "army-carrier").map((c) => c.at);
    expect(at).toHaveLength(3);
    expect((at[1] ?? 0) - (at[0] ?? 0)).toBeCloseTo(16, 0);
    expect((at[2] ?? 0) - (at[1] ?? 0)).toBeCloseTo(16, 0);
  });

  test.each([
    ["low", 2],
    ["normal", 3],
    ["high", 4],
  ] as const)("with police that are %s one tank at a time, and %i in a war", (strength, most) => {
    const { me, police, came, look } = sending(strength);
    police.accuse(me, 6);
    const tanks = () => came.filter(({ name }) => name === "army-tank").map(({ at }) => at);
    look(120);
    expect(tanks()).toHaveLength(1);
    expect(tanks()[0]).toBeCloseTo(25, 0);
    for (let n = 1; n < most + 2; n++) {
      const tank = police.units.find((u) => u.tank);
      if (tank) tank.gone = true;
      look(39);
      expect(tanks()).toHaveLength(Math.min(n, most));
      look(3);
      expect(tanks()).toHaveLength(Math.min(n + 1, most));
    }
    // Another war has tanks of its own.
    police.forgives(me);
    police.accuse(me, 6);
    look(24);
    expect(tanks()).toHaveLength(most);
    look(2);
    expect(tanks()).toHaveLength(most + 1);
  });

  test("when there is no way for a tank it tries again in a moment, and that one does not count", () => {
    const { me, police, came, look, flow } = sending("low");
    police.accuse(me, 6);
    look(20);
    const way = vi.mocked(flow.rescue.routeTo).mockReturnValue(null as never);
    look(7);
    expect(police.fileOf(me).tanks).toBe(0);
    way.mockReturnValue([] as never);
    const tanks = () => came.filter(({ name }) => name === "army-tank").length;
    look(1.5);
    expect(tanks()).toBe(0);
    look(1.5);
    expect([tanks(), police.fileOf(me).tanks]).toEqual([1, 1]);
  });

  test("comes for one player, and leaves the police that are after another one alone", () => {
    const own = sending("normal");
    const { me, police, came, look } = own;
    const other = friend(own, 5);
    police.accuse(other, 1);
    look(5);
    const [theirs] = police.units;
    police.accuse(me, 6);
    look(60);
    expect(theirs?.file?.who).toBe(other);
    expect(inARow(came.map(({ name }) => name))).toBe("1 patrol, 2 army-carrier, 1 army-tank");
    // For the second one as many come as for the first.
    came.length = 0;
    police.accuse(other, 6);
    look(60);
    expect(inARow(came.map(({ name }) => name))).toBe("2 army-carrier, 1 army-tank");
  });

  test("a crew that lost its tank still counts as nobody's squad, and the next one comes", () => {
    const { me, police, came, look } = sending("low");
    police.accuse(me, 6);
    look(60);
    const tank = police.units.find((u) => u.tank);
    if (!tank) throw new Error("no tank");
    [tank.body, tank.car] = [null, null];
    look(45);
    expect(inARow(came.map(({ name }) => name))).toBe("1 army-carrier, 2 army-tank");
  });

  test("when both can come in the same look the tank goes before the carrier", () => {
    const { me, police, came, look } = sending("normal");
    police.accuse(me, 6);
    Object.assign(police.fileOf(me), { next: 0, tank: 0 });
    look(TICK);
    expect(came.map(({ name }) => name)).toEqual(["army-tank", "army-carrier"]);
  });

  test("the tanks that came for one player do not count for another one", () => {
    const own = sending("normal");
    const { me, police, came, look } = own;
    const other = friend(own, 5);
    for (const who of [me, other]) {
      police.accuse(who, 6);
      Object.assign(police.fileOf(who), { next: Number.POSITIVE_INFINITY, tank: 0 });
    }
    police.fileOf(me).tanks = 3;
    look(1);
    expect(came.map(({ name }) => name)).toEqual(["army-tank"]);
    expect([me, other].map((who) => police.fileOf(who).tanks)).toEqual([3, 1]);
    expect(police.units.map((u) => u.file?.who === other)).toEqual([true]);
  });

  test("and who it is after has their turn before who they want less, in the same look", () => {
    const own = sending("normal");
    const { me, police, came, look } = own;
    const other = friend(own, 5);
    police.accuse(me, 1);
    police.accuse(other, 6);
    for (const who of [me, other]) police.fileOf(who).next = 0;
    look(TICK);
    expect(came.map(({ name }) => name)).toEqual(["army-carrier", "patrol"]);
  });
});

describe("what they drive", () => {
  test("of all there is to drive, driving off with one of these is taking it from the police", () => {
    const { me, police, town } = start();
    const theirs = FLEET.filter((vehicle) => {
      const car = town.free(vehicle, RED, 0.5, HERE.x, HERE.y, 0);
      Object.assign(car, { by: null, aboard: [] });
      const was = police.stolen(car, me);
      town.remove(car);
      return was;
    });
    expect(theirs.map(({ name }) => name).sort()).toEqual([
      ...["army-carrier", "army-tank"],
      ...["patrol", "patrol-boat", "patrol-fbi", "patrol-riot", "patrol-van"],
    ]);
  });

  test("their crews see from every one of those that drives by in the traffic", () => {
    const { me, police, flow } = start();
    const sees = (vehicle: Body["vehicle"]) => {
      police.forgives(me);
      const { x, y } = me.hero;
      flow.bodies = [{ x: x - 20, y, h: 0, dx: 1, dy: 0, vehicle } as Body];
      police.crime(me, "theft", x, y);
      flow.bodies = [];
      return police.fileOf(me).heat > 0;
    };
    const theirs = FLEET.filter(sees).map(({ name }) => name);
    expect(theirs.sort()).toEqual([
      ...["army-carrier", "army-tank"],
      ...["patrol", "patrol-boat", "patrol-fbi", "patrol-riot", "patrol-van"],
    ]);
    // Not everything out there is one of the fleet.
    expect(sees(undefined as never)).toBe(false);
  });

  test("and who drives by sees only what is before them, close enough and on the same level", () => {
    const { me, police, flow } = start();
    vi.spyOn(police, "clear").mockReturnValue(true);
    const sees = (is: Partial<Body>) => {
      police.forgives(me);
      const { x, y } = me.hero;
      const body = { x: x - 20, y, h: 0, dx: 1, dy: 0, vehicle: vehicleOf("patrol"), ...is };
      flow.bodies = [body as Body];
      police.crime(me, "theft", x, y);
      flow.bodies = [];
      return police.fileOf(me).heat > 0;
    };
    const { x, y } = me.hero;
    expect([sees({}), sees({ x: x - 54 }), sees({ x: x - 56 })]).toEqual([true, true, false]);
    expect([sees({ y: y + 12 }), sees({ y: y + 60 })]).toEqual([true, false]);
    expect([sees({ dx: -1 }), sees({ h: 5 }), sees({ h: 7 })]).toEqual([false, true, false]);
  });

  test("a blow hurts these less than any other car, and nothing else is of steel", () => {
    const { town } = start();
    const hurts = FLEET.flatMap((vehicle) => {
      const car = town.free(vehicle, RED, 0.5, HERE.x, HERE.y, 0);
      town.dent(car, 50, 0, 0, null);
      town.remove(car);
      return car.damage === 50 ? [] : [[vehicle.name, Math.round(car.damage * 1000) / 1000]];
    });
    expect(Object.fromEntries(hurts)).toEqual({
      ...{ "patrol-fbi": 40, "patrol-van": 25, "patrol-riot": 17.5, "patrol-boat": 40 },
      ...{ "army-carrier": 12.5, "army-tank": 1.5 },
      // A ship of a hundred metres. It has nothing to do with the police.
      debtor: 0.5,
    });
  });

  test("who sits in one: two officers, agents in what is black, four in a van, and a squad in a carrier", () => {
    /** Whatever the dice say. */
    const crew = (name: string) => {
      const all = Array.from({ length: 40 }, (_, id) => {
        const riders = ridersOf({ id, dice: id / 40, vehicle: vehicleOf(name) }, "downtown", 14);
        return inARow(riders.map(({ kind }) => kind.name));
      });
      return [...new Set(all)].join(" or ");
    };
    expect(crew("patrol")).toBe("2 officer");
    expect(crew("patrol-fbi")).toBe("2 agent");
    expect(crew("patrol-riot")).toBe("2 agent");
    expect(crew("patrol-van")).toBe("4 agent");
    expect(crew("army-carrier")).toBe("1 soldier, 1 sharpshooter, 1 warmedic, 3 soldier");
    expect(crew("army-tank")).toBe("2 soldier");
    // Of the others with a siren nothing is of the police.
    expect(crew("ambulance")).toBe("2 medic");
    expect(crew("fire-engine")).toBe("2 firefighter");
  });

  test("out of the window shoots the police, the FBI or the army, by what they sit in, and the army from further away", () => {
    const shoots = (name: string, far: number, aboard = 2) => {
      const { me, police, town, hero } = start();
      police.accuse(me, 3);
      const car = town.free(vehicleOf(name), RED, 0.4, hero.x - far, hero.y, 0);
      car.aboard = Array.from({ length: aboard }, (_, k) => lookOf(CREW.officer, k));
      const unit = new Patrol(police);
      unit.adopt(car);
      police.units.push(unit);
      unit.chase(police.fileOf(me));
      const fires = vi.spyOn(police, "fires").mockImplementation(() => {});
      unit.tick();
      return fires.mock.calls.map(([, who, , how, at]) => [who === me, how, at?.gun?.arm]);
    };
    expect(shoots("patrol", 9)).toEqual([[true, "police", "pistol"]]);
    for (const name of ["patrol-fbi", "patrol-van", "patrol-riot"]) {
      expect(shoots(name, 9), name).toEqual([[true, "fbi", "pistol"]]);
    }
    expect(shoots("army-carrier", 9)).toEqual([[true, "army", "rifle"]]);
    expect([shoots("patrol", 13), shoots("army-carrier", 13)].map((all) => all.length)).toEqual([
      0, 1,
    ]);
    // Whoever is alone in there has both hands at the wheel.
    expect(shoots("patrol", 9, 1)).toEqual([]);
  });
});
