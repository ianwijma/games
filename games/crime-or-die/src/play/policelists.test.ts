/**
 * Who of the police there is, and what they drive: which car comes at which heat, how many of them and in which order, who has their turn
 * first, whose car it is, and how much of a blow each car feels. One look at a time, so it says exactly when something comes.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF } from "../drive/car";
import { FLEET, type Rgb, vehicleOf } from "../drive/vehicles";
import { Cutter } from "../features/police/rules-cutters";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { CREW, lookOf } from "../people/folk";
import { KNOWN } from "../shops/lawconsts";
import type { Body } from "../traffic/body";
import { policeOf } from "./branches";
import type { Guest } from "./guest";
import { QUIET_BEAT, type Strength } from "./law";
import type { Loose } from "./loose";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { Premises } from "./premises";
import { ridersOf } from "./riders";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];
const street = sameStreet(city, HERE);
/** The same street every time, with police who know nothing of the test before this one. */
function start() {
  const own = street();
  const { me, town } = own;
  const police = policeOf(town);
  // The spot lies downtown, and there they are stricter.
  Object.assign(police, { strength: "normal", beat: () => QUIET_BEAT });
  Object.assign(town, { police });
  // What a test put in the place of a method of theirs.
  for (const name of ["freed", "jailed", "cuffed"]) Reflect.deleteProperty(me, name);
  /** A patrol car with two officers, so many metres to the side. */
  const patrol = (x: number) => {
    const car = town.free(vehicleOf("patrol"), RED, 0.4, HERE.x + x, HERE.y, 0);
    car.aboard = [1, 2].map((k) => lookOf(CREW.officer, k));
    const unit = new Patrol(police);
    unit.adopt(car);
    police.units.push(unit);
    return unit;
  };
  return { ...own, police, patrol };
}
type Own = ReturnType<typeof start>;

/** Somebody else who plays, so many metres further on. */
function friend({ me, town }: Own, x: number): World {
  const hero = { ...me.hero, x: me.hero.x + x };
  const law = { ...me.law };
  const focus = () => hero;
  const other = { hero, law, focus, shop: 0, away: false, gone: false, helpless: false };
  town.guests.push(other as unknown as Guest);
  return other as unknown as World;
}
/**
 * The street, where every car that is sent comes from far away and never gets there. `came`: which ones were sent, for whom and after how
 * many seconds. `look`: so many looks of the police, in which they see everybody.
 */
function sending(strength: Strength) {
  const own = start();
  const { town, police, flow } = own;
  police.strength = strength;
  vi.spyOn(police.blocks, "tick").mockImplementation(() => {});
  vi.spyOn(flow.rescue, "routeTo").mockReturnValue([] as never);
  vi.spyOn(Patrol.prototype, "tick").mockImplementation(() => {});
  const came: { name: string; at: number }[] = [];
  const began = town.now;
  vi.spyOn(flow, "dispatch").mockImplementation((name) => {
    came.push({ name, at: Math.round((town.now - began) * 10) / 10 });
    return { x: 1e6, y: 0, vehicle: vehicleOf(name) } as Body;
  });
  const look = (seconds: number, each?: () => void) => {
    for (let k = Math.round(seconds / TICK); k > 0; k--) {
      town.now += TICK;
      for (const who of town.guests) Object.assign(police.fileOf(who), { hidden: 0, circle: null });
      police.tick();
      each?.();
    }
  };
  return { ...own, came, look };
}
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

describe("a look of the police", () => {
  /** Writes down who has their turn, instead of what they do. */
  function turns() {
    const own = sending("normal");
    const { police } = own;
    const all: string[] = [];
    const names = new Map<Patrol, string>();
    for (const [name, of] of Object.entries({
      ...{ blocks: police.blocks, beats: police.beats },
      ...{ chopper: police.chopper, cutters: police.cutters },
    })) {
      for (const what of ["tick", "fly", "rest"]) {
        if (!(what in of)) continue;
        vi.spyOn(of as unknown as Record<string, () => void>, what).mockImplementation(() => {
          all.push(what === "rest" ? `${name} rest` : name);
        });
      }
    }
    vi.mocked(Patrol.prototype.tick).mockImplementation(function (this: Patrol) {
      all.push(names.get(this) ?? "a new one");
    });
    return { ...own, all, names };
  }

  test("first who is sent, then bridges, who walks a beat, every car, and the boats last", () => {
    const { me, police, all, names, came, look, patrol } = turns();
    names.set(patrol(-400), "one").set(patrol(-440), "two");
    for (const u of police.units) u.look({ x: 1e6, y: 0 });
    police.accuse(me, 1);
    look(2.5);
    expect(new Set(all)).toEqual(new Set(["blocks", "beats", "one", "two", "cutters"]));
    let sent: string[] = [];
    look(1.5, () => {
      if (came.length > 0 && sent.length === 0) sent = [...all];
      all.length = 0;
    });
    // Who was sent in this look has a turn in it already.
    expect(sent).toEqual(["blocks", "beats", "one", "two", "a new one", "cutters"]);
  });

  test("who comes out of a station goes before who is sent, and that before the bridges", () => {
    const own = turns();
    const { me, police, flow, all, look } = own;
    const other = friend(own, 5);
    const shop = (id: number) => Object.assign(other, { shop: id });
    shop(7);
    police.raided(other, 2);
    look(TICK);
    shop(0);
    police.accuse(me, 1);
    const [joins, sends] = [flow.people.join.bind(flow.people), vi.mocked(flow.dispatch)];
    const sent = sends.getMockImplementation() as typeof flow.dispatch;
    sends.mockImplementation((...given) => {
      all.push("sent");
      return sent(...given);
    });
    vi.spyOn(flow.people, "join").mockImplementation((...given) => {
      all.push("out");
      return joins(...given);
    });
    let both: string[] = [];
    look(2, () => {
      if (all.includes("out")) both = [...new Set(all)];
      // In every look somebody has to be sent.
      police.units.length = 0;
      for (const who of [me, other]) police.fileOf(who).next = 0;
      all.length = 0;
    });
    expect(both).toEqual(["out", "sent", "blocks", "beats", "a new one", "cutters"]);
  });

  test("a hold-up is known before a call that ends in the same look", () => {
    const { me, police, look, somebody, hero } = turns();
    const told = vi.spyOn(police, "reported");
    const w = somebody(9);
    expect(police.ranOut(me, w, hero.x, hero.y)).toBe(true);
    // Three seconds on the phone, from the look after the one in which they take it.
    look(TICK);
    police.heldUp(me, hero.x + 500, hero.y);
    const inOneLook: number[][] = [];
    look(5, () => {
      if (told.mock.calls.length > 0) inOneLook.push(told.mock.calls.map(([at]) => at.x - hero.x));
      told.mockClear();
    });
    expect(inOneLook).toEqual([[500, 0]]);
  });

  test("who goes in the middle of it costs nobody their turn, and who comes in it waits for the next one", () => {
    const { police, all, names, look, patrol } = turns();
    const units = [patrol(-400), patrol(-420), patrol(-440)];
    for (const [k, u] of units.entries()) names.set(u, `${k}`);
    for (const u of units) u.look({ x: 1e6, y: 0 });
    const write = vi.mocked(Patrol.prototype.tick).getMockImplementation();
    vi.mocked(Patrol.prototype.tick).mockImplementation(function (this: Patrol) {
      write?.call(this);
      if (names.get(this) === "0" && police.units.length === 3)
        police.units.push(new Patrol(police));
      if (names.get(this) === "1") this.gone = true;
    });
    look(TICK);
    expect(all).toEqual(["blocks", "beats", "0", "1", "2", "cutters"]);
    expect(police.units).not.toContain(units[1]);
    all.length = 0;
    look(TICK);
    expect(all).toEqual(["blocks", "beats", "0", "2", "a new one", "cutters"]);
  });

  test("the bridges, the boats and the helicopter hear of everybody who plays, also of who did nothing", () => {
    const own = turns();
    const { me, police, look } = own;
    const other = friend(own, 5);
    look(TICK);
    police.accuse(other, 3);
    for (const of of [police.blocks, police.cutters]) vi.mocked(of.tick).mockClear();
    look(TICK);
    police.fly(0.25);
    const files = [police.fileOf(me), police.fileOf(other)];
    expect(files.map(({ heat }) => heat)).toEqual([0, 3]);
    const whose = (given: unknown) => (given as typeof files).map(({ who }) => who === me);
    expect(whose(vi.mocked(police.blocks.tick).mock.calls[0]?.[0])).toEqual([true, false]);
    expect(whose(vi.mocked(police.cutters.tick).mock.calls[0]?.[0])).toEqual([true, false]);
    const [asked, dt] = vi.mocked(police.chopper.fly).mock.calls[0] ?? [];
    expect([whose(asked), dt]).toEqual([[true, false], 0.25]);
  });

  test("the helicopter flies in its own step, and not in a world without police", () => {
    const { police, all, look } = turns();
    look(1);
    expect(all).not.toContain("chopper");
    all.length = 0;
    police.fly(1 / 60);
    expect(all).toEqual(["chopper"]);
    police.strength = "off";
    police.fly(1 / 60);
    expect(all).toEqual(["chopper"]);
  });

  test("when the police go off everybody goes home once, and nobody is held or wanted any more", () => {
    const { me, police, all, look, patrol, town } = turns();
    police.accuse(me, 2);
    look(TICK);
    const units = [patrol(-30), patrol(-40)];
    const cars = units.map((u) => u.car as Loose);
    const freed = vi.fn();
    Object.assign(me, { freed });
    units[1]?.prisoners.push(me);
    for (const [k, u] of units.entries()) {
      for (const what of ["leaveCar", "dismiss"] as const) {
        const does = u[what].bind(u);
        vi.spyOn(u, what).mockImplementation(() => {
          all.push(`${what} ${k}`);
          does();
        });
      }
    }
    freed.mockImplementation(() => all.push("freed"));
    all.length = 0;
    police.strength = "off";
    police.tick();
    // Each of them only touches what is its own, so nobody sees which of these three is first, or whether the cars go before them.
    const isRest = (what: string) => what.endsWith(" rest");
    expect(all.filter(isRest).sort()).toEqual(["blocks rest", "chopper rest", "cutters rest"]);
    // One car after the other, and who sits in the back is free before the officers get out.
    expect(all.filter((what) => !isRest(what))).toEqual([
      ...["leaveCar 0", "dismiss 0", "freed", "leaveCar 1", "dismiss 1"],
    ]);
    expect(police.units).toEqual([]);
    expect(cars.map((car) => [car.by, town.loose.includes(car)])).toEqual([
      [null, true],
      [null, true],
    ]);
    expect(me.law).toMatchObject({ heat: 0, seen: false, cuffs: false });
    all.length = 0;
    police.tick();
    expect(all).toEqual([]);
    // Also when there is only a car left, and nobody that they know something about.
    police.units.push(new Patrol(police));
    police.tick();
    expect(all.filter(isRest)).toHaveLength(3);
    expect(police.units).toEqual([]);
  });
});

describe("what they forget", () => {
  /** The same street, without anybody who keeps seeing them. */
  function alone() {
    const own = sending("normal");
    const { town, police } = own;
    const tick = (seconds: number) => {
      for (let k = Math.round(seconds / TICK); k > 0; k--) {
        town.now += TICK;
        police.tick();
      }
    };
    const offAndOn = () => {
      police.strength = "off";
      tick(TICK);
      police.strength = "normal";
    };
    /** They leave the game, and are back a moment later. */
    const leaves = (who: Guest) => {
      town.guests.splice(town.guests.indexOf(who), 1);
      tick(TICK);
      town.guests.push(who);
    };
    /** How many officers came out of a door on foot. */
    const out = () => police.units.map((u) => u.officers.length).filter((n) => n > 0);
    return { ...own, tick, offAndOn, leaves, out };
  }

  test("who leaves the game: what they did, and that they sat in the back of a car. Not who still sits there", () => {
    const own = alone();
    const { me, police, tick, leaves } = own;
    const other = friend(own, 5);
    police.accuse(other, 3);
    const unit = new Patrol(police);
    unit.prisoners.push(me, other);
    police.units.push(unit);
    tick(TICK);
    expect(unit.prisoners).toEqual([me, other]);
    leaves(other);
    expect(unit.prisoners.map((who) => who === me)).toEqual([true]);
    expect(police.fileOf(other).heat).toBe(0);
  });

  test("two officers come out of a station after somebody, unless that one was gone, or nobody wants them any more", () => {
    const comes = (between: (own: ReturnType<typeof alone>, who: World) => void) => {
      const own = alone();
      const { police, tick, out } = own;
      const other = friend(own, 5);
      const at = (shop: number) => Object.assign(other, { shop });
      at(7);
      police.raided(other, 2);
      tick(0.5);
      between(own, other);
      at(0);
      tick(1);
      const soon = out();
      tick(0.5);
      const then = out();
      vi.restoreAllMocks();
      return [soon, then];
    };
    expect(comes(() => {})).toEqual([[], [2]]);
    expect(comes(({ police }, who) => police.forgives(who))).toEqual([[], []]);
    const again = ({ police }: Own, who: World) => police.accuse(who, 2);
    const left = comes((own, who) => {
      own.leaves(who);
      again(own, who);
    });
    expect(left).toEqual([[], []]);
    const off = comes((own, who) => {
      own.offAndOn();
      again(own, who);
    });
    expect(off).toEqual([[], []]);
  });

  test("their dice go on: two throws for who comes out, two for who saw it, and not from the start when they go off", () => {
    const own = alone();
    const { police, town, flow, tick, offAndOn, me } = own;
    /** What the first throws of any police are. */
    const other = policeOf(town);
    const row = Array.from({ length: 12 }, () => other.dice());
    const joins = vi.spyOn(flow.people, "join");
    const who = friend(own, 5);
    for (const _ of [1, 2]) {
      Object.assign(who, { shop: 7 });
      police.raided(who, 2);
      tick(TICK);
      Object.assign(who, { shop: 0 });
      tick(1.5);
    }
    // Four people, and not twice the same two.
    const looks = joins.mock.calls.map(([, , look]) => look.dice);
    expect(looks).toHaveLength(4);
    expect(new Set(looks).size).toBe(4);
    expect(police.dice()).toBe(row[4]);
    // With a bag that is too full somebody always wants to call, and then there is nobody.
    for (const u of police.units) for (const { w } of u.officers) if (w) flow.people.leave(w);
    police.units.length = 0;
    const flashy = Object.assign(friend(own, 9), { flashy: true });
    police.crime(flashy, "shots", me.hero.x, me.hero.y);
    expect(police.dice()).toBe(row[7]);
    offAndOn();
    tick(TICK);
    expect(police.dice()).toBe(row[8]);
  });

  test("when they go off and on again: a call that somebody makes, one that was made, and a hold-up", () => {
    const comes = (does: (own: ReturnType<typeof alone>) => void, off: boolean) => {
      const own = alone();
      own.tick(TICK);
      does(own);
      own.tick(0.5);
      if (off) own.offAndOn();
      own.tick(20);
      vi.restoreAllMocks();
      return own.came.length;
    };
    const calls = ({ me, police, somebody, hero }: Own) =>
      expect(police.ranOut(me, somebody(9), hero.x, hero.y)).toBe(true);
    const called = ({ police, hero }: Own) => police.reported(hero, false);
    const heldUp = ({ me, police, hero }: Own) => police.heldUp(me, hero.x, hero.y);
    expect([calls, called, heldUp].map((does) => comes(does, false))).toEqual([2, 1, 2]);
    expect([calls, called, heldUp].map((does) => comes(does, true))).toEqual([0, 0, 0]);
  });

  test("whoever is on the phone then hangs up, and who was not yet does not", () => {
    const own = alone();
    const { me, police, somebody, flow, hero, tick, offAndOn } = own;
    const other = friend(own, 5);
    tick(TICK);
    const [calls, waits] = [somebody(9), somebody(12)];
    Object.assign(waits, { state: "back" });
    police.ranOut(me, calls, hero.x, hero.y);
    tick(TICK);
    expect(calls.state).toBe("call");
    police.ranOut(other, waits, hero.x + 500, hero.y);
    waits.state = "wait";
    const hangUp = vi.spyOn(flow.people, "hangUp");
    offAndOn();
    expect(hangUp.mock.calls.map(([w]) => w === calls)).toEqual([true]);
    expect(calls.state).not.toBe("call");
  });

  /** The police lost them a moment ago: in a car, or on foot. */
  function lost(name?: string) {
    const own = alone();
    const { me, police, tick, seat } = own;
    const car = name ? seat(name) : null;
    police.accuse(me, 1);
    tick(TICK);
    police.fileOf(me).circle = { x: HERE.x + 500, y: HERE.y, r: 10 };
    tick(2);
    expect(me.law).toMatchObject({ heat: 0, circle: null });
    return { ...own, car: car as Loose };
  }

  test("the car they know: after three minutes, when it is gone, and when they go off", () => {
    const knows = (does: (own: ReturnType<typeof lost>) => void) => {
      const own = lost("merrow");
      expect(own.me.law.known).toBeGreaterThan(KNOWN - 5);
      does(own);
      const { me, patrol, police, tick } = own;
      patrol(-30);
      tick(TICK);
      vi.restoreAllMocks();
      return police.fileOf(me).heat;
    };
    expect(knows(() => {})).toBe(1);
    expect(knows(({ offAndOn }) => offAndOn())).toBe(0);
    expect(
      knows(({ town, tick }) => {
        town.now += KNOWN + 1;
        tick(TICK);
      }),
    ).toBe(0);
    expect(
      knows(({ town, car, tick }) => {
        town.loose.splice(town.loose.indexOf(car), 1);
        tick(TICK);
        town.loose.push(car);
      }),
    ).toBe(0);
  });

  test("the face they know: when that one leaves the game, and when they go off", () => {
    const own = lost();
    const { me, tick } = own;
    expect(me.law.looks).toBeGreaterThan(KNOWN - 5);
    own.leaves(me);
    tick(TICK);
    expect(me.law.looks).toBe(0);
    vi.restoreAllMocks();
    const second = lost();
    expect(second.me.law.looks).toBeGreaterThan(0);
    second.offAndOn();
    second.tick(TICK);
    expect(second.me.law.looks).toBe(0);
  });
});

describe("who has them, and who sees them", () => {
  /** Somebody at heat 2 with a patrol car close by, a friend, and a boat of the police that can hold on to them. */
  function held(heat = 2) {
    const own = sending("normal");
    const { me, police, town, patrol, look } = own;
    friend(own, 5);
    const boats = [60, 80].map((x) => {
      const car = town.free(vehicleOf("patrol-boat"), RED, 0.5, HERE.x + x, HERE.y, 0);
      return new Cutter(police, car, null);
    });
    police.cutters.all.push(...boats);
    vi.spyOn(police.cutters, "tick").mockImplementation(() => {});
    const holds = vi.spyOn(boats[1] as Cutter, "holds").mockReturnValue(true);
    vi.spyOn(boats[0] as Cutter, "holds").mockReturnValue(false);
    const [jailed, cuffed] = [vi.fn(), vi.fn()];
    Object.assign(me, { jailed, cuffed });
    const near = patrol(-20);
    police.accuse(me, heat);
    look(TICK);
    return { ...own, holds, jailed, cuffed, near };
  }

  test("a boat holds on to somebody until they are in its hands, and brings them straight to a cell", () => {
    const { me, police, look, jailed, cuffed, near } = held();
    expect(police.fileOf(me).grip).toBeCloseTo(TICK / 2.4, 9);
    expect(me.law.grip).toBeCloseTo(TICK / 2.4, 9);
    look(2);
    expect(jailed).not.toHaveBeenCalled();
    look(0.5);
    expect(jailed).toHaveBeenCalledTimes(1);
    expect([cuffed.mock.calls, near.prisoners]).toEqual([[], []]);
    expect(police.fileOf(me).heat).toBe(0);
  });

  test("it lets them go bit by bit, and from heat 3 on nobody is held", () => {
    const { me, police, look, holds } = held();
    look(1);
    const { grip } = police.fileOf(me);
    holds.mockReturnValue(false);
    look(TICK);
    expect(police.fileOf(me).grip).toBeCloseTo(grip - TICK / 0.7, 9);
    look(2);
    expect(police.fileOf(me).grip).toBe(0);
    const war = held(3);
    war.look(3);
    expect(war.police.fileOf(war.me).grip).toBe(0);
    expect(war.jailed).not.toHaveBeenCalled();
  });

  test("on land an officer does it, and with a friend they go in the back of the car", () => {
    const { me, police, look, holds, jailed, cuffed, near, hero } = held();
    holds.mockReturnValue(false);
    police.fileOf(me).grip = 0;
    near.leaveCar();
    const w = near.officers[0]?.w;
    if (!w) throw new Error("nobody got out");
    Object.assign(w, { x: hero.x + 1.2, y: hero.y, low: hero.h });
    look(TICK);
    expect(police.fileOf(me).grip).toBeCloseTo(TICK / 1.5, 9);
    look(1.6);
    expect(near.prisoners).toEqual([me]);
    expect([cuffed.mock.calls.length, jailed.mock.calls.length]).toEqual([1, 0]);
  });

  test("two fit in the back: with one in there they still go along, and a third one goes straight to a cell", () => {
    const goes = (before: number) => {
      const own = held();
      const { me, police, look, holds, jailed, near, hero } = own;
      holds.mockReturnValue(false);
      const friends = Array.from({ length: before }, (_, k) => friend(own, 10 + k));
      near.prisoners.push(...friends);
      near.leaveCar();
      Object.assign(near.officers[0]?.w as object, { x: hero.x + 1.2, y: hero.y, low: hero.h });
      police.fileOf(me).grip = 0.99;
      look(TICK);
      return [near.prisoners.includes(me), near.prisoners.length, jailed.mock.calls.length];
    };
    expect(goes(1)).toEqual([true, 2, 0]);
    expect(goes(2)).toEqual([false, 2, 1]);
  });

  test("the crew of a tank looks where its turret points, and a car without anybody in it sees nothing", () => {
    /** Before their eyes when the car or its turret points that way. */
    const sees = (name: string, x: number, is: Partial<Loose>, leaves = false, y = 0) => {
      const { me, hero, police, town } = sending("normal");
      vi.spyOn(police, "clear").mockReturnValue(true);
      const car = town.free(vehicleOf(name), RED, 0.5, hero.x + x, hero.y + y, 0);
      Object.assign(car, { aboard: [1, 2].map((k) => lookOf(CREW.officer, k)) }, is);
      const unit = new Patrol(police);
      unit.adopt(car);
      police.units.push(unit);
      if (leaves) {
        unit.leaveCar();
        // They are in a shop somewhere, so on the street nobody of them looks.
        for (const o of unit.officers) o.floor = { id: 7 } as Premises;
      }
      police.crime(me, "theft", hero.x, hero.y);
      return police.fileOf(me).heat > 0;
    };
    expect([sees("army-tank", 40, { arm: Math.PI }), sees("army-tank", 40, { arm: 0 })]).toEqual([
      ...[true, false],
    ]);
    expect(sees("army-tank", -40, { arm: Math.PI })).toBe(false);
    // A quarter turn, to the side where they are and to the other one.
    const aside = (arm: number) => sees("army-tank", 0, { arm }, false, -40);
    expect([aside(Math.PI / 2), aside(-Math.PI / 2)]).toEqual([true, false]);
    expect([sees("patrol", -30, {}), sees("patrol", -30, {}, true)]).toEqual([true, false]);
  });

  test("who is in the light of the helicopter is seen, and nobody else has to be there", () => {
    const { me, hero, police, town } = sending("normal");
    police.accuse(me, 4);
    const sees = vi.spyOn(police.chopper, "sees").mockReturnValue(false);
    const file = police.fileOf(me);
    const look = () => {
      town.now += TICK;
      police.tick();
      return file.seen;
    };
    expect(look()).toBe(false);
    expect(file.hidden).toBeCloseTo(TICK, 9);
    sees.mockReturnValue(true);
    Object.assign(hero, { x: hero.x + 3 });
    expect(look()).toBe(true);
    expect([file.hidden, file.last.x]).toEqual([0, hero.x]);
    expect(sees.mock.calls.every(([who]) => who === me)).toBe(true);
  });

  test("the crew of a boat sees as far as seventy-five metres, also when nobody is on the street", () => {
    const sees = (x: number) => {
      const { me, hero, police, town } = sending("normal");
      const car = town.free(vehicleOf("patrol-boat"), RED, 0.5, hero.x + x, hero.y, Math.PI);
      vi.spyOn(police, "clear").mockReturnValue(true);
      police.cutters.all.push(new Cutter(police, car, null));
      police.crime(me, "theft", hero.x, hero.y);
      return police.fileOf(me).heat;
    };
    expect([sees(74), sees(76)]).toEqual([1, 0]);
  });
});

describe("whose car it is", () => {
  /** Two patrol cars, a boat of theirs, and the car of somebody else. */
  function parked() {
    const own = start();
    const { town, police, patrol } = own;
    const units = [patrol(-30), patrol(-40)] as const;
    const car = (name: string, x: number) =>
      Object.assign(town.free(vehicleOf(name), RED, 0.5, HERE.x + x, HERE.y, 0), { driven: false });
    const boat = new Cutter(police, car("patrol-boat", 60), null);
    police.cutters.all.push(new Cutter(police, car("patrol-boat", 80), null), boat);
    return { ...own, units, boat, other: car("merrow", 20) };
  }

  test("a car is theirs also while they are out of it, and somebody is in it only until then", () => {
    const { police, units, other } = parked();
    const [first, second] = units;
    const car = second.car as Loose;
    const asks = (of: Loose) => [police.has(of), police.owns(of), police.unitOf(of)];
    expect(asks(car)).toEqual([true, true, second]);
    expect(asks(first.car as Loose)).toEqual([true, true, first]);
    second.leaveCar(1);
    expect(asks(car)[0]).toBe(true);
    second.leaveCar();
    expect(asks(car)).toEqual([false, true, second]);
    expect(asks(other)).toEqual([false, false, null]);
  });

  test("a boat is theirs for as long as it is there", () => {
    const { police, boat } = parked();
    const { car } = boat;
    expect([police.has(car), police.owns(car)]).toEqual([true, true]);
    expect(police.unitOf(car)).toBe(boat);
    police.cutters.all.length = 0;
    expect([police.has(car), police.owns(car), police.unitOf(car)]).toEqual([false, false, null]);
  });

  test("whoever is at the wheel steers it: of a car, of a boat, and of nothing else", () => {
    const { police, units, boat, other } = parked();
    const [first, second] = units;
    first.wish = { ...HANDS_OFF, gas: 0.1 };
    second.wish = { ...HANDS_OFF, gas: 0.2 };
    boat.wish = { ...HANDS_OFF, gas: 0.3 };
    const gas = [first.car as Loose, second.car as Loose, boat.car].map(
      (c) => police.wishOf(c).gas,
    );
    expect(gas).toEqual([0.1, 0.2, 0.3]);
    expect(police.wishOf(other)).toEqual(HANDS_OFF);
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
