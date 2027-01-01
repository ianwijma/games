/**
 * Officers on their feet from heat 3 on, when they shoot, two of them of whom only one can, and how they get past what stands in between. See
 * `patrolfoot.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { numberOfArm } from "../people/arms";
import type { Walker } from "../traffic/walker";
import { OFFICER, shooterFor } from "./army";
import { WAR } from "./law";
import type { Loose } from "./loose";
import type { Officer } from "./officer";
import { TICK } from "./patroltick";
import type { Premises } from "./premises";
import type { Player } from "./testlooks";
import { SPRINT, TIRED, JOG, TROT, onTheirFeet } from "./testafoot";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, on, afoot, hunts } = onTheirFeet();

describe("from heat 3 on", () => {
  /** An officer who sees them, with everything that they shoot written down. */
  const aims = (
    x: number,
    {
      kind = "officer",
      is = {} as Partial<Player>,
      floor = null as Premises | null,
      dice = 0.5,
    } = {},
  ) => {
    const own = hunts([[x]], { heat: WAR, is, kind });
    own.o.floor = floor;
    if (floor || is.shop) own.shop(is.shop ?? 1);
    const fires = vi.spyOn(own.police, "fires").mockImplementation(() => {});
    const bombs = vi.spyOn(own.town, "bombards").mockImplementation(() => {});
    vi.spyOn(own.police, "dice").mockReturnValue(dice);
    vi.spyOn(own.police, "targetFor").mockReturnValue(own.file);
    return { ...own, fires, bombs };
  };
  test("they draw, fire past somebody first, and then at them, about once in a second", () => {
    const own = aims(8);
    const { draws, every } = OFFICER;
    own.look(Math.round(draws / TICK) - 1);
    expect(own.fires).not.toHaveBeenCalled();
    expect([own.w.state, own.w.dx]).toEqual(["fight", -1]);
    own.w.swings = 255;
    own.look(2);
    const shot = { ...on(8), h: 0 };
    const at = { floor: null, gun: OFFICER };
    expect(own.fires.mock.calls).toEqual([[shot, own.who, 0, "police", at]]);
    expect([own.w.swings, own.w.swungAt]).toEqual([0, own.flow.now]);
    // Half of the dice: 1.05 times what is usual.
    own.look(Math.round((every * 1.05) / TICK) + 1);
    expect(own.fires).toHaveBeenCalledTimes(2);
    expect(own.fires.mock.calls[1]?.[2]).toBe(1);
    const waits = (dice: number) => {
      const one = aims(8, { dice });
      one.o.aims = 9;
      one.look();
      return one.o.shot - one.town.now;
    };
    expect([waits(0), waits(1)]).toEqual([
      expect.closeTo(every * 0.8, 9),
      expect.closeTo(every * 1.3, 9),
    ]);
  });
  test("when there is nobody to aim at any more they have to draw again", () => {
    const own = aims(8);
    own.o.aims = 0.5;
    vi.mocked(own.police.targetFor).mockReturnValue(null);
    own.look();
    expect([own.o.aims, own.w.state]).toEqual([0, "work"]);
    expect(own.police.targetFor).toHaveBeenCalledWith(own.w, null, OFFICER.far);
  });
  test("at the car that somebody sits in, and while they stand there they get their breath back", () => {
    const own = aims(8);
    own.who.hero.car = own.car("merrow", 8, 8);
    own.o.puff = 1;
    own.look();
    expect([own.w.dx, own.w.dy]).toEqual([expect.closeTo(0, 9), expect.closeTo(1, 9)]);
    expect(own.o.puff).toBeCloseTo(1 + 0.45 * TICK, 9);
  });
  test("a rocket goes to where they are now: not at who is close by, nor in a shop", () => {
    const gun = shooterFor("rocketeer");
    const fired = (x: number, warned: boolean, dice: readonly number[], is = {}) => {
      const own = aims(x, { kind: "rocketeer", is });
      Object.assign(own.o, { aims: 9, warned });
      const throws = vi.mocked(own.police.dice);
      for (const much of dice) throws.mockReturnValueOnce(much);
      own.look();
      const [who, arm, from, reach] = own.bombs.mock.calls[0] ?? [];
      if (!from) return own.fires.mock.calls[0]?.[4]?.gun === OFFICER ? "pistol" : "nothing";
      expect([who === own.who, arm, reach]).toEqual([true, numberOfArm("rocket"), gun.far + 6]);
      const out = { x: from.x - own.w.x, y: from.y - own.w.y };
      expect(Math.hypot(out.x, out.y)).toBeCloseTo(1, 9);
      expect(Math.atan2(out.y, out.x)).toBeCloseTo(
        Math.atan2(Math.sin(from.dir), Math.cos(from.dir)),
        9,
      );
      expect([from.h, own.fires.mock.calls.length]).toEqual([0, 0]);
      // One for the next shot and one for how far off. To which side is only thrown for a warning.
      expect(throws).toHaveBeenCalledTimes(warned ? 2 : 3);
      const off = from.dir - Math.PI;
      return Math.round(off * 1e6) / 1e6;
    };
    expect([fired(gun.near - 0.1, true, []), fired(gun.near, true, [0, 0.5])]).toEqual([
      "pistol",
      0,
    ]);
    expect([fired(20, true, [0, 0]), fired(20, true, [0, 1])]).toEqual([-0.03, 0.03]);
    // The first one is the warning: a fifth of a radian past them, to one side or the other.
    expect([fired(20, false, [0, 0.5, 0.4]), fired(20, false, [0, 0.5, 0.6])]).toEqual([-0.2, 0.2]);
    expect(fired(20, true, [], { shop: 7, away: true })).toBe("pistol");
  });
  test("who shoots into a shop from the street steps aside for who stands there already", () => {
    const beside = (x: number, y: number, is: Partial<Player> = { shop: 7, away: true }) => {
      const own = aims(8, { is });
      const other = own.officer(8 + x, y);
      own.look();
      return { ...own, other, went: [own.w.x - HERE.x - 8, own.w.y - HERE.y] as const };
    };
    const own = beside(0.2, 0.5);
    // Away from that one, across the line to who they shoot at.
    expect(own.went).toEqual([expect.closeTo(0, 6), expect.closeTo(-JOG * TICK, 6)]);
    expect(own.w.state).toBe("work");
    expect(beside(0, -0.5).went[1]).toBeCloseTo(JOG * TICK, 6);
    expect([beside(0, 1.09).went[1] === 0, beside(0, 1.11).went[1] === 0]).toEqual([false, true]);
    expect(beside(0, 0.5, {}).went).toEqual([0, 0]);
    // On top of each other their numbers say who goes where.
    const same = beside(0, 0.04);
    expect(same.went[1]).toBeCloseTo((same.w.id > same.other.id ? -1 : 1) * JOG * TICK, 6);
    // Of two of them the closest counts, whoever came first. Here they shoot along 3 by 4, so they step aside along 4 by 3.
    const between = aims(8, { is: { shop: 7, away: true } });
    Object.assign(between.w, on(3, 4));
    for (const much of [0.6, -0.3]) between.officer(3 + 0.8 * much, 4 - 0.6 * much);
    between.look();
    const aside = JOG * TICK;
    expect([between.w.x - HERE.x - 3, between.w.y - HERE.y - 4]).toEqual([
      expect.closeTo(0.8 * aside, 6),
      expect.closeTo(-0.6 * aside, 6),
    ]);
    const inside = aims(8, { is: { shop: 7, away: true } });
    inside.officer(8, 0.5, {}, { id: 7 } as unknown as Premises);
    inside.look();
    expect(inside.w.state).toBe("fight");
  });
});

/** In each of these one of them has something that the other one has not: once the first of them, and once the second. */
describe("two of them, and only one is", () => {
  const TWO = [0, 1] as const;
  /** What both of them come to, when `one` is so and the other one is not. */
  const only = <T>(k: 0 | 1, one: T, other: T): T[] => (k === 0 ? [one, other] : [other, one]);
  const close = (n: number) => expect.closeTo(n, 6);

  test("too far away to run there: the other one still runs", () => {
    for (const k of TWO) {
      const own = hunts(only<[number, number]>(k, [70, 0], [20, 2]), { car: null });
      own.look();
      expect(own.all.map(({ v }) => v)).toEqual(only(k, 0, close(TROT)));
      expect(own.unit.file).toBeNull();
    }
  });
  test("out of breath: the other one still sprints, after somebody and to where they were last", () => {
    for (const k of TWO) {
      for (const seen of [true, false]) {
        const both = () =>
          hunts([[9], [9, 2]], { file: { seen, hidden: seen ? 0 : 2, crumbs: [] } });
        const own = both();
        Object.assign(own.unit.officers[k] as Officer, { tired: true, puff: 1 });
        own.look();
        expect(own.all.map(({ v }) => v)).toEqual(only(k, close(TIRED), close(SPRINT)));
        expect(own.unit.officers.map(({ tired }) => tired)).toEqual(only(k, true, false));
        // And in the look in which the last of it is gone.
        const last = both();
        Object.assign(last.unit.officers[k] as Officer, { puff: 0.01 });
        last.look();
        expect(last.unit.officers.map(({ tired }) => tired)).toEqual(only(k, true, false));
      }
      // Side by side at their posts the one has it back, and the other one not yet.
      const posted = afoot([[9], [9, 2]]);
      posted.unit.post = { ...on(9), dir: 0 };
      posted.unit.look(on(0));
      for (const [n, o] of posted.unit.officers.entries()) {
        Object.assign(o, { tired: true, puff: n === k ? 1 : 3 });
      }
      posted.look();
      expect(posted.unit.officers.map(({ tired }) => tired)).toEqual(only(k, true, false));
    }
  });
  test("where they saw somebody last: the other one still runs there", () => {
    for (const k of TWO) {
      const at = only<[number]>(k, [1.7], [20]);
      const own = hunts(at, { car: 50, file: { seen: false, hidden: 2, crumbs: [] } });
      vi.spyOn(own.town.ground, "pavement").mockImplementation((x, y) => ({ x, y }));
      own.look();
      expect(own.unit.officers.map(({ there }) => there)).toEqual(only(k, true, false));
      expect(own.all.map(({ v }) => v)).toEqual(only(k, close(JOG), close(SPRINT)));
    }
  });
  test("at the spot where they look around: the other one still walks to their own", () => {
    for (const k of TWO) {
      const own = hunts([[9], [9, 2]], { file: { seen: false, hidden: 2, crumbs: [] } });
      for (const [n, o] of own.unit.officers.entries()) {
        Object.assign(o, { there: true, waits: 1, to: n === k ? on(9, 2 * n) : on(30) });
      }
      own.look();
      expect(own.all.map(({ v }) => v)).toEqual(only(k, 0, close(JOG)));
      expect(own.unit.officers.map(({ waits }) => waits)).toEqual(only(k, close(1 - TICK), 1));
    }
  });
  test("on top of a fence, or over it: the other one runs on, or still has to climb", () => {
    for (const k of TWO) {
      const climbs = hunts([[9], [9, 2]]);
      Object.assign(climbs.unit.officers[k] as Officer, { climbs: 0.5 });
      climbs.look();
      expect(climbs.all.map(({ v }) => v)).toEqual(only(k, 0, close(SPRINT)));
      const over = hunts([[9], [9, 2]]);
      Object.assign(over.unit.officers[k] as Officer, { over: Number.POSITIVE_INFINITY });
      const fence = { ...on(9, 1), dir: 0, long: 9, wide: 9, kind: { climb: 1 } };
      vi.mocked(over.town.around).mockReturnValue({
        ...{ wallsAt: () => [], kerbs: [], panels: [fence] },
      } as never);
      over.look();
      expect(over.unit.officers.map((o) => o.climbs)).toEqual(only(k, 0, close(1.2)));
    }
  });
  test("done aiming: the other one does not shoot yet", () => {
    for (const k of TWO) {
      const own = hunts([[9], [9, 2]], { heat: WAR });
      const fires = vi.spyOn(own.police, "fires").mockImplementation(() => {});
      Object.assign(own.unit.officers[k] as Officer, { aims: 9 });
      own.look();
      expect(fires.mock.calls.map(([from]) => from.y - HERE.y)).toEqual([close(2 * k)]);
      expect(own.unit.officers.map(({ aims }) => aims)).toEqual(only(k, 9 + TICK, TICK));
    }
  });
  test("done with their warning: the other one still fires past somebody first, also with a rocket", () => {
    for (const k of TWO) {
      const ready = (x: number, kind: string) => {
        const own = hunts([[x], [x, 2]], { heat: WAR, kind });
        vi.spyOn(own.police, "dice").mockReturnValue(0.5);
        for (const [n, o] of own.unit.officers.entries()) {
          Object.assign(o, { aims: 9, warned: n === k });
        }
        return own;
      };
      const own = ready(9, "officer");
      const fires = vi.spyOn(own.police, "fires").mockImplementation(() => {});
      own.look();
      expect(fires.mock.calls.map(([, , hits]) => hits)).toEqual(only(k, 1, 0));
      expect(own.unit.officers.map(({ warned }) => warned)).toEqual([true, true]);
      const far = ready(20, "rocketeer");
      const bombs = vi.spyOn(far.town, "bombards").mockImplementation(() => {});
      far.look();
      const past = far.all.map(({ dx, dy }, n) => {
        const dir = bombs.mock.calls[n]?.[2].dir ?? Number.NaN;
        return dir - Math.atan2(dy, dx);
      });
      expect(past).toEqual(only(k, close(0), close(0.2)));
    }
  });
});

describe("what stands in between", () => {
  /** One look of somebody who jogs east, back to a car on the other side of what is there. */
  const past = (
    near: object,
    is: Partial<Walker> = {},
    loose: readonly [number, number][] = [],
  ) => {
    const own = afoot([[0, 0, is]], { car: 40 });
    for (const [x, y] of loose) own.car("merrow", x, y);
    const car = own.theirs as Loose;
    Object.assign(car, { y: HERE.y + car.wide / 2 + 0.5, x: HERE.x + 40 });
    const { stands } = own.town;
    vi.spyOn(stands, "vehicleAt").mockImplementation(function (this: unknown) {
      if (this !== stands) throw new Error("asked without what stands there");
      return vehicleOf("merrow");
    });
    vi.mocked(own.town.around).mockReturnValue({
      ...{ wallsAt: () => [], kerbs: [], panels: [], ...near },
    } as never);
    own.look();
    return { ...own, went: [own.w.x - HERE.x, own.w.y - HERE.y] as const };
  };
  const step = JOG * TICK;
  const box = (x: number, y = 0, more: object = {}) => ({
    ...{ ...on(x, y), dir: 0, long: 2, wide: 2, ...more },
  });
  test("nobody walks into a wall, but under a bar", () => {
    expect(past({}).went[0]).toBeCloseTo(step, 3);
    const wall = past({ wallsAt: () => [box(1.5)] }).went[0];
    expect(wall).toBeLessThan(0.3);
    // Also when it is not the first one, and there is a bar before it.
    const later = past({ wallsAt: () => [box(1.5, 0, { bar: true }), box(-20), box(1.5)] });
    expect(later.went[0]).toBe(wall);
    expect(past({ wallsAt: () => [box(1.5, 0, { bar: true })] }).went[0]).toBeCloseTo(step, 3);
    const asks = vi.fn(() => []);
    past({ wallsAt: asks }, { low: 0.4 });
    expect(asks).toHaveBeenCalledWith(0.4);
  });
  test("nor into a parked car or a loose one on the same level", () => {
    const kerb = (x: number, what: string) => ({ ...on(x), what, dir: 0, dx: 1, dy: 0, h: 0 });
    const parked = (x: number, what = "car", ...more: readonly object[]) => {
      const own = past({ kerbs: [...more, kerb(x, what)] });
      return own.went[0] < step - 0.05 || Math.abs(own.went[1]) > 0.1;
    };
    expect([parked(2), parked(2, "tree"), parked(6)]).toEqual([true, false, false]);
    expect(parked(2, "car", kerb(2, "tree"), kerb(60, "car"))).toBe(true);
    const loose = (low: number) => past({}, { low }, [[2.4, 0]]).went;
    expect(loose(0)[0]).toBeLessThan(step - 0.05);
    expect(loose(1.1)[0]).toBeCloseTo(step, 3);
  });
  test("over a fence they climb, and for a moment after that none stops them", () => {
    const fence = (climb: number) => box(0.8, 0, { long: 0.2, wide: 9, kind: { climb } });
    const own = past({ panels: [{ ...fence(9), ...on(60) }, fence(1)] });
    expect([own.went[0], own.w.v, own.o.climbs]).toEqual([0, 0, 1.2]);
    own.look(11);
    expect([own.w.x - HERE.x, own.o.climbs > 0]).toEqual([0, true]);
    own.look(2);
    expect(own.o.climbs).toBeLessThanOrEqual(1e-9);
    const { now } = own.town;
    expect(own.o.over).toBeGreaterThan(now + 0.7);
    own.look(3);
    expect(own.w.x - HERE.x).toBeGreaterThan(step * 2);
    expect(past({ panels: [fence(1)] }, { low: 1.1 }).went[0]).toBeCloseTo(step, 3);
  });
  test("one that is too high they go along", () => {
    const own = past({ panels: [box(0.8, 0, { long: 0.2, wide: 9, kind: { climb: 0 } })] });
    expect(own.went[1]).toBeCloseTo(-step, 2);
    expect(own.o.climbs).toBe(0);
  });
  test("soldiers go round their own carrier, and nobody looks for a way for the last metre and a half", () => {
    const round = (army: boolean, x: number) => {
      const own = afoot([[0]], { car: null });
      own.unit.army = army;
      own.unit.foot = true;
      own.unit.post = { ...on(x), dir: 0 };
      own.unit.chase(own.police.fileOf(own.player(500)));
      own.unit.file = Object.assign(own.police.fileOf(own.player(500)), { heat: 1, seen: false });
      own.unit.post = { ...on(x), dir: 0 };
      const way = vi.spyOn(own.town, "wayRound").mockReturnValue(on(0, 9));
      own.look();
      return [way.mock.calls.length, Math.round(own.w.dy)];
    };
    expect([round(true, 1.51), round(true, 1.49), round(false, 9)]).toEqual([
      [1, 1],
      [0, 0],
      [0, 0],
    ]);
  });
  test("who is there stands still", () => {
    const own = afoot([[0]], { car: null });
    own.unit.foot = true;
    const file = Object.assign(own.police.fileOf(own.player(500)), { heat: 1, seen: false });
    own.unit.file = file;
    own.w.v = 3;
    own.o.to = on(0.04);
    const goes = (own.unit as unknown as { goes(...given: unknown[]): void }).goes.bind(own.unit);
    goes(own.o, own.w, on(0.04), 5);
    expect([own.w.v, own.w.x]).toEqual([0, HERE.x]);
    goes(own.o, own.w, on(0.3), 5);
    expect([own.w.v, own.w.x - HERE.x]).toEqual([expect.closeTo(3, 6), expect.closeTo(0.3, 6)]);
  });
});
