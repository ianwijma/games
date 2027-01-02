/**
 * In the hands of the police, as whoever it happens to has it: cuffs, the way to a cell, and the officers in a station that see what they
 * do, hold on to them, or shoot. What the police want and who they send: `rules.test.ts`. Real stations: `play/station.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { hash, unit } from "../../map/num";
import { defaults } from "../../map/settings";
import { numberOfArm } from "../../people/arms";
import { chanceOf, FORCES, HOLD, RUNS, SLIPS, WAR } from "../../play/law";
import { PLAIN, testSpot } from "../../play/testspot";
import { asked, newcomer, sameStreet } from "../../play/teststreet";
import type { Wish } from "../../play/wish";
import { GUN } from "../../shops/lawconsts";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = {
  ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
};
const nothing = () => {};
const street = sameStreet(city, HERE);

const POLICE = { mall: { civic: { site: { what: "police" } } } };
/** In a station of the police, turned a quarter: along it is north on the map. */
const start = (isNew = false, where: object = POLICE) => {
  const own = street();
  const me = isNew ? newcomer(own) : own.me;
  const { town, hero } = { town: own.town, hero: me.hero };
  const inside = {
    ...{ id: 9, unit: where, people: [] as object[], nerves: { blows: [] }, step: nothing },
    toRoom: (x: number, y: number) => ({ a: y - HERE.y, b: HERE.x - x }),
    toMap: (a: number, b: number) => [HERE.x - b, HERE.y + a],
    ...{ holds: () => true, covers: () => false },
    alert: vi.fn((..._: unknown[]) => 0),
    holdsOn: vi.fn((..._: unknown[]) => false),
    shoots: vi.fn((..._: unknown[]) => [] as object[]),
    lowers: vi.fn(),
    calm: vi.fn(),
  };
  Object.assign(me, { inside });
  Object.assign(hero, { x: HERE.x + 1, y: HERE.y + 2 });
  me.was = { x: hero.x, y: hero.y };
  const at = inside.toRoom(hero.x, hero.y);
  const { desk } = town.systems;
  const policed = vi.spyOn(desk, "policed").mockReturnValue(true);
  const forces = vi.spyOn(desk, "forces").mockReturnValue("normal");
  const caught = vi.spyOn(desk, "caught").mockImplementation(nothing);
  const suspects = vi.spyOn(desk, "suspects").mockImplementation(nothing);
  const guards = vi.spyOn(me.security, "offends").mockImplementation(nothing);
  const seen = vi.spyOn(me.fight, "seen").mockImplementation(nothing);
  const beaten = vi.spyOn(me.fight, "beaten").mockImplementation(nothing);
  // They stand there, and nothing else happens to them.
  vi.spyOn(me.security, "step").mockImplementation(nothing);
  vi.spyOn(me.fight, "step").mockImplementation(nothing);
  vi.spyOn(me.helping, "tend").mockReturnValue(true);
  vi.spyOn(me, "peep").mockImplementation(nothing);
  vi.spyOn(me as unknown as { openShops(): void }, "openShops").mockImplementation(nothing);
  vi.spyOn(me, "keepsOut").mockImplementation(nothing);
  const steps = (many = 1) => {
    for (let k = 0; k < many; k++) me.move(HANDS);
  };
  const spies = { policed, forces, caught, suspects, guards, seen, beaten };
  return { ...own, me, hero, town, inside, at, ...spies, steps };
};

describe("cuffs", () => {
  test("end whatever they were busy with, and they sit in the back of that car", () => {
    const { me, hero, seat } = start();
    const [own, patrol] = [seat(), seat("patrol")];
    Object.assign(hero, { car: own, v: 3, z: 1, vz: 2 });
    Object.assign(me, { tending: {}, inBed: {}, givesIn: true });
    Object.assign(me.climbs, { climbing: {}, above: 0.5 });
    const stop = vi.spyOn(me.machines, "stop").mockImplementation(nothing);
    const forgets = vi.spyOn(me.hideout, "forgets").mockImplementation(nothing);
    me.cuffed(patrol);
    expect(hero).toMatchObject({ car: null, v: 0, z: 0, vz: 0 });
    expect(hero.rides).toBe(patrol);
    expect([me.law.cuffs, me.held, me.givesIn]).toEqual([true, true, false]);
    expect([stop.mock.calls.length, forgets.mock.calls.length]).toEqual([1, 1]);
    expect([me.climbs.climbing, me.climbs.above, me.tending, me.inBed]).toEqual([
      ...[null, 0, null, null],
    ]);
  });

  test("come off, and they stand beside that car", () => {
    const { me, hero, seat } = start();
    const patrol = seat("patrol", 2.2);
    Object.assign(patrol, { x: HERE.x + 3, y: HERE.y - 4, h: 1.5 });
    Object.assign(hero, { car: null, rides: patrol, v: 3 });
    me.law.cuffs = true;
    me.freed();
    const off = patrol.wide / 2 + 0.7;
    expect(hero).toMatchObject({ rides: null, h: 1.5, v: 0 });
    expect(hero.x).toBeCloseTo(patrol.x - Math.sin(2.2) * off, 9);
    expect(hero.y).toBeCloseTo(patrol.y + Math.cos(2.2) * off, 9);
    expect([me.law.cuffs, me.held]).toEqual([false, false]);
    // On the street they only come off.
    const { x, y } = hero;
    me.law.cuffs = true;
    hero.v = 3;
    me.freed();
    expect([me.held, hero.x, hero.y, hero.v]).toEqual([false, x, y, 3]);
  });

  test("and at the station they cannot do a thing either", () => {
    const { me } = start();
    expect(me.held).toBe(false);
    me.arrested = true;
    expect(me.held).toBe(true);
  });
});

describe("the way to a cell", () => {
  const jailed = (so: (own: ReturnType<typeof start>) => void = nothing) => {
    const own = start();
    const { me, town } = own;
    const lose = vi.spyOn(town, "lose").mockImplementation(nothing);
    const leave = vi.spyOn(me.vitals, "leave").mockImplementation(nothing);
    const stop = vi.spyOn(me.machines, "stop").mockImplementation(nothing);
    /** How they are when the town hears that it is over. */
    const then: unknown[] = [];
    const ends = vi.spyOn(town, "ends").mockImplementation(() => {
      then.push(me.arrested, me.score, me.bill);
    });
    Object.assign(me, { score: 700, lost: 0, bill: {} });
    so(own);
    me.jailed();
    return { ...own, lose, leave, stop, ends, then };
  };

  test("takes all their cash, and nothing hurts them", () => {
    const { me, lose, leave, stop, ends, then } = jailed();
    expect(leave.mock.calls).toEqual([[true]]);
    expect(lose.mock.calls).toEqual([[700]]);
    expect([me.lost, me.score, me.arrested, me.bill]).toEqual([700, 0, true, null]);
    expect(ends.mock.calls).toEqual([["arrest"]]);
    expect(then).toEqual([true, 0, null]);
    // Whatever they were busy with ends too.
    expect(stop).toHaveBeenCalledTimes(1);
  });

  test("says nothing of cash when they have none", () => {
    for (const [score, times] of [
      [0, 0],
      [1, 1],
    ] as const) {
      // What they lost in the life before this one does not count again.
      const { me, lose, ends } = jailed((own) => Object.assign(own.me, { score, lost: 500 }));
      expect([lose.mock.calls.length, ends.mock.calls.length, me.lost]).toEqual([times, 1, score]);
    }
  });

  test("begins where their car stands, or beside the one that brought them", () => {
    const drove = jailed(({ seat }) => Object.assign(seat(), { x: HERE.x + 8, y: HERE.y - 3 }));
    expect(drove.hero).toMatchObject({ car: null, x: HERE.x + 8, y: HERE.y - 3 });
    const brought = jailed(({ me, hero, seat }) => {
      const patrol = seat("patrol");
      Object.assign(patrol, { x: HERE.x + 8, y: HERE.y - 3 });
      Object.assign(hero, { car: null, rides: patrol });
      me.law.cuffs = true;
    });
    expect(brought.hero.rides).toBeNull();
    expect(brought.hero.y).toBeGreaterThan(HERE.y - 3);
    expect(brought.me.law.cuffs).toBe(false);
  });

  test("not once more when they are gone already", () => {
    const { me, lose, leave, ends } = jailed((own) => {
      Object.assign(own.me.vitals, { condition: "gone" });
    });
    expect([me.gone, me.helpless]).toEqual([true, true]);
    expect([me.score, me.arrested]).toEqual([700, false]);
    for (const spy of [lose, leave, ends]) expect(spy).not.toHaveBeenCalled();
    // Who only lies there can be brought away.
    const down = jailed((own) => Object.assign(own.me.vitals, { condition: "down" }));
    expect([down.me.gone, down.me.helpless, down.me.arrested]).toEqual([false, true, true]);
  });
});

describe("something that nobody in there likes", () => {
  type Own = ReturnType<typeof start>;
  /** Whether the town hears of it. */
  const hears = (own: Own, person: number | null = null, loud = false) => {
    own.suspects.mockClear();
    own.me.offends(own.inside as never, person, loud);
    return asked(own.suspects, { me: own.me });
  };

  test("only counts when an officer sees or hears it", () => {
    const own = start();
    const { me, inside, at, guards } = own;
    expect(hears(own)).toEqual([]);
    expect(inside.alert).toHaveBeenLastCalledWith(at, false);
    expect(guards).toHaveBeenLastCalledWith(inside, null, false);
    inside.alert.mockReturnValue(1);
    expect(hears(own, null, true)).toEqual([["me", 2]]);
    expect(inside.alert).toHaveBeenLastCalledWith(at, true);
    expect(guards).toHaveBeenLastCalledWith(inside, null, true);
    // It is quiet when nobody says that it is loud.
    me.offends(inside as never, null);
    expect(inside.alert).toHaveBeenLastCalledWith(at, false);
  });

  test("or when it is one of them who gets hit", () => {
    const own = start();
    const who = (works?: boolean) => (works === undefined ? {} : { duty: { crew: { works } } });
    own.inside.people = [who(true), who(false), who()];
    expect([0, 1, 2, 3].map((n) => hears(own, n).length)).toEqual([1, 0, 0, 0]);
    expect(hears(own).length).toBe(0);
  });

  test("not in another shop, in one without police, or with an officer who has them already", () => {
    const own = start();
    const { me, town, inside, guards, policed } = own;
    inside.alert.mockReturnValue(1);
    me.offends({} as never, null, false);
    expect(guards).not.toHaveBeenCalled();
    Object.assign(me, { inside: null });
    me.offends(inside as never, null, false);
    expect(guards).not.toHaveBeenCalled();
    Object.assign(me, { inside });
    me.law.cuffs = true;
    expect(hears(own)).toEqual([]);
    me.law.cuffs = false;
    // The guards of a hospital mind it, wherever the police are.
    policed.mockReturnValue(false);
    guards.mockClear();
    expect(hears(own)).toEqual([]);
    expect(guards).toHaveBeenCalledTimes(1);
    policed.mockReturnValue(true);
    expect(hears(own).length).toBe(1);
    expect(town.systems.desk.policed()).toBe(true);
    for (const what of ["hospital", "prison"]) {
      const other = start(false, { mall: { civic: { site: { what } } } });
      other.inside.alert.mockReturnValue(1);
      expect(hears(other), what).toEqual([]);
    }
    for (const unit of [{}, { mall: {} }]) {
      const other = start(false, unit);
      other.inside.alert.mockReturnValue(1);
      expect(hears(other)).toEqual([]);
    }
  });
});

describe("officers in a station who want them", () => {
  test("look for them twice in a second, for as long as the police want them", () => {
    const { me, inside, at, steps } = start();
    steps(5);
    expect(inside.alert).not.toHaveBeenCalled();
    me.law.heat = 1;
    const when: number[] = [];
    for (let k = 0; k < 100; k++) {
      inside.alert.mockClear();
      steps();
      if (inside.alert.mock.calls.length === 0) continue;
      expect(inside.alert.mock.calls).toEqual([[at]]);
      when.push(k);
    }
    let [left, many] = [0.5, 0];
    for (; left > 0; many++) left -= STEP;
    expect(when.slice(0, 3)).toEqual([0, many, many * 2]);
    // Not wanted for a moment does not make them look sooner.
    inside.alert.mockClear();
    for (const heat of [0, 1]) {
      me.law.heat = heat;
      steps();
    }
    expect(inside.alert).not.toHaveBeenCalled();
    // Whoever never was in one is seen at once too.
    const first = start(true);
    first.me.law.heat = 1;
    first.steps();
    expect(first.inside.alert).toHaveBeenCalledTimes(1);
  });

  test("hold on to them for a second and a half, and then they are caught", () => {
    const { me, inside, at, caught, steps } = start();
    const jailed = vi.spyOn(me, "jailed").mockImplementation(nothing);
    inside.holdsOn.mockReturnValue(true);
    steps();
    expect(inside.holdsOn).toHaveBeenLastCalledWith(at);
    expect(inside.lowers).toHaveBeenCalledTimes(1);
    expect(me.grab).toBeCloseTo(STEP / HOLD.stands, 12);
    // Loose again it is over much sooner, and never less than nothing.
    me.grab = 0.5;
    inside.holdsOn.mockReturnValue(false);
    steps();
    expect(me.grab).toBeCloseTo(0.5 - STEP / 0.7, 12);
    me.grab = 0.001;
    steps();
    expect(me.grab).toBe(0);
    inside.holdsOn.mockReturnValue(true);
    me.grab = 1 - (STEP / HOLD.stands) * 1.5;
    steps();
    expect([caught.mock.calls.length, inside.calm.mock.calls.length]).toEqual([0, 0]);
    // The town hears it while they are still there.
    caught.mockImplementation(() => expect(jailed).not.toHaveBeenCalled());
    steps();
    expect([asked(caught, { me }), inside.calm.mock.calls.length]).toEqual([[["me"]], 1]);
    expect([jailed.mock.calls.length, me.grab]).toEqual([1, 0]);
  });

  test("have less hold on who runs", () => {
    const { me, hero, inside, steps } = start();
    inside.holdsOn.mockReturnValue(true);
    for (const [v, firm] of [
      [RUNS - 0.1, 1],
      [RUNS + 0.1, SLIPS],
    ] as const) {
      Object.assign(hero, { v });
      me.grab = 0;
      steps();
      expect(me.grab).toBeCloseTo((STEP / HOLD.stands) * firm, 12);
    }
  });

  test("let go when they are somewhere else, or when somebody has them", () => {
    const { me, inside, policed, steps } = start();
    inside.holdsOn.mockReturnValue(true);
    const grabs = () => {
      me.grab = 0.5;
      inside.holdsOn.mockClear();
      steps();
      return [me.grab > 0.4, inside.holdsOn.mock.calls.length];
    };
    expect(grabs()).toEqual([true, 1]);
    policed.mockReturnValue(false);
    expect(grabs()).toEqual([false, 0]);
    policed.mockReturnValue(true);
    me.law.cuffs = true;
    expect(grabs()).toEqual([false, 0]);
  });
});

describe("from heat 3 on they shoot in there", () => {
  test("instead of holding on to them", () => {
    const { me, inside, at, forces, steps } = start();
    inside.holdsOn.mockReturnValue(true);
    me.law.heat = WAR - 1;
    me.grab = 0.5;
    steps();
    expect(inside.shoots).not.toHaveBeenCalled();
    expect(me.grab).toBeGreaterThan(0.5);
    me.law.heat = WAR;
    steps();
    expect(inside.shoots.mock.calls).toEqual([[at, STEP]]);
    expect(me.grab).toBe(0);
    inside.shoots.mockClear();
    forces.mockReturnValue("off");
    steps();
    expect(inside.shoots).not.toHaveBeenCalled();
  });

  test("also at who lies on the ground there", () => {
    const { me, hero, inside, seen, steps } = start();
    me.law.heat = WAR;
    inside.shoots.mockReturnValue([{ a: 5, b: 0 }]);
    for (const [of, so] of [
      [hero, { down: 1 }],
      [me.vitals, { condition: "down" }],
    ] as const) {
      seen.mockClear();
      Object.assign(of, so);
      steps();
      expect(seen, Object.keys(so)[0]).toHaveBeenCalledTimes(1);
    }
  });

  test("all of them, and the more there are the less each of them hits (feedback 367)", () => {
    const hits = (many: number, strength: "low" | "normal" | "high") => {
      const { me, hero, inside, forces, beaten, steps } = start(true);
      Object.assign(hero, { v: 0 });
      me.law.heat = WAR;
      forces.mockReturnValue(strength);
      // So many have a gun out. One of them shoots in every step, from as close as they get.
      inside.people.push({ duty: undefined }, { duty: { aims: 0 } });
      for (let k = 0; k < many; k++) inside.people.push({ duty: { aims: 1 } });
      const { a, b } = inside.toRoom(hero.x, hero.y);
      inside.shoots.mockReturnValue([{ a: a + 2, b }]);
      steps(900);
      return beaten.mock.calls.length / 900;
    };
    for (const strength of ["low", "normal", "high"] as const) {
      const { aims, guns } = FORCES[strength];
      for (const many of [1, guns, guns * 4, guns * 9]) {
        const less = many <= guns ? 1 : Math.sqrt(guns / many);
        const off = Math.abs(hits(many, strength) - aims * less);
        expect(off, `${strength}, ${many}`).toBeLessThan(0.05);
      }
    }
  });

  test("the first shot of each of them goes past, as on the street", () => {
    const { me, hero, inside, seen, beaten, steps } = start(true);
    Object.assign(hero, { v: 0 });
    me.law.heat = WAR;
    const { a, b } = inside.toRoom(hero.x, hero.y);
    const fresh = () => ({ a: a + 2, b, duty: { aims: 0, warned: false } });
    inside.shoots.mockReturnValue(Array.from({ length: 60 }, fresh));
    steps();
    expect(seen).toHaveBeenCalledTimes(60);
    expect(beaten).not.toHaveBeenCalled();
    steps();
    expect(seen).toHaveBeenCalledTimes(120);
    expect(beaten.mock.calls.length).toBeGreaterThan(8);
  });

  test("as well as those on the street: the next one is another throw", () => {
    const { me, hero, inside, seen, beaten, steps } = start(true);
    Object.assign(hero, { h: 0, v: 2 });
    me.law.heat = WAR;
    // All around them, from right beside them to the other end of the hall.
    const all = Array.from({ length: 40 }, (_, k) => ({
      a: 2 + (k % 7) - 3,
      b: (k % 9) * 1.7 - 5,
    }));
    // Two at a time, as they do. The throws go on from one step to the next.
    let n = 0;
    let [hits, misses] = [0, 0];
    const sides = new Set<boolean>();
    for (let k = 0; k < all.length; k += 2) {
      const two = all.slice(k, k + 2);
      inside.shoots.mockReturnValue(two);
      for (const spy of [seen, beaten]) spy.mockClear();
      Object.assign(hero, { v: 2 });
      steps();
      const [shots, blows]: [unknown[], unknown[]] = [[], []];
      for (const p of two) {
        const [x, y] = inside.toMap(p.a, p.b) as [number, number];
        const [dx, dy] = [hero.x - x, hero.y - y];
        const far = Math.hypot(dx, dy);
        const [a, b] = [unit(hash(n, 0, 13, 97)), unit(hash(n, 1, 13, 97))];
        n++;
        const isHit = a < chanceOf(FORCES.normal.aims, far, 2, false);
        // Beside them it still goes past them, by a metre or more.
        const off = Math.atan2(0.8 + b * 1.8, Math.max(2, far)) * (b < 0.5 ? -1 : 1);
        const dir = Math.atan2(dy, dx) + (isHit ? 0 : off);
        const [c, s] = [Math.cos(dir), Math.sin(dir)];
        const near = (v: number) => expect.closeTo(v, 9);
        const from = { x: near(x + c * 0.6), y: near(y + s * 0.6), h: hero.h, dir: near(dir) };
        shots.push([from, numberOfArm("pistol")]);
        if (isHit) blows.push([GUN.hurts, near(c * GUN.push), near(s * GUN.push), "police"]);
        else sides.add(b < 0.5);
        [hits, misses] = isHit ? [hits + 1, misses] : [hits, misses + 1];
      }
      expect(seen.mock.calls, `${k}`).toEqual(shots);
      expect(beaten.mock.calls, `${k}`).toEqual(blows);
    }
    expect(hits).toBeGreaterThan(3);
    expect(misses).toBeGreaterThan(8);
    expect(sides.size).toBe(2);
  });
});
