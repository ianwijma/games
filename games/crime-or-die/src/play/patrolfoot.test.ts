/**
 * An officer on their feet, one look at a time: what they do first, whom they run after and how fast, where they look around, when they shoot,
 * and how they get past what stands in between. Each look is a tenth of a second, so somebody who runs is 76 centimetres further on.
 */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { numberOfArm } from "../people/arms";
import type { Walker } from "../traffic/walker";
import { OFFICER, shooterFor } from "./army";
import type { Guest, Hero } from "./guest";
import { ARM, WAR } from "./law";
import type { Loose } from "./loose";
import type { Officer } from "./officer";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { File } from "./policefile";
import type { Premises } from "./premises";
import { type Player, policeLooks } from "./testlooks";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
const [SPRINT, TIRED, JOG, TROT, STROLL] = [7.6, 5.3, 4.2, 5.8, 1.9];
type Spot = { x: number; y: number };
const on = (x: number, y = 0): Spot => ({ x: HERE.x + x, y: HERE.y + y });
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Officers out of their car on an open street, on which nothing stands. `car`: how far away that one is. Null: they have none. */
function afoot(
  at: readonly (readonly [x: number, y?: number, is?: Partial<Walker>])[],
  { car = 30 as number | null, kind = "officer" as Parameters<typeof shooterFor>[0] } = {},
) {
  const own = start();
  vi.mocked(Patrol.prototype.tick).mockRestore();
  vi.spyOn(own.town, "around").mockReturnValue(null);
  const clear = vi.spyOn(own.police, "clear").mockReturnValue(true);
  const all = at.map(([x, y = 0, is = {}]) => own.someone(x, y, is, kind as "officer"));
  const unit = own.unit(...all);
  const theirs = car === null ? null : own.car("patrol", car);
  unit.car = theirs;
  const look = (times = 1) => {
    for (let k = 0; k < times; k++) {
      own.town.now += TICK;
      unit.tick();
    }
  };
  /** Metres that this one goes in one look. */
  const goes = (k = 0) => {
    const w = all[k] as Walker;
    const before = { x: w.x, y: w.y };
    look();
    const went = far(before, w);
    expect(w.v).toBeCloseTo(went / TICK, 6);
    return went;
  };
  const [w] = all as [Walker, ...Walker[]];
  const [o] = unit.officers as [Officer, ...Officer[]];
  return { ...own, all, unit, theirs, look, goes, w, o, clear };
}
/** The same after who plays, at the spot itself. */
function hunts(
  at: Parameters<typeof afoot>[0],
  {
    heat = 1,
    is = {} as Partial<Player>,
    body = {} as Partial<Hero>,
    file = {} as Partial<File>,
    ...more
  }: {
    heat?: number;
    is?: Partial<Player>;
    body?: Partial<Hero>;
    file?: Partial<File>;
    car?: number | null;
    kind?: string;
  } = {},
) {
  const own = afoot(at, more);
  const who = own.player(0, 0, is, body);
  own.police.accuse(who, heat);
  const about = Object.assign(own.police.fileOf(who), file);
  own.unit.chase(about);
  return { ...own, who, file: about };
}

describe("after somebody they see", () => {
  test("at a trot from further away, at a sprint within sixteen metres", () => {
    expect(hunts([[16.1]]).goes()).toBeCloseTo(TROT * TICK, 6);
    const own = hunts([[15.9]]);
    expect(own.goes()).toBeCloseTo(SPRINT * TICK, 6);
    expect([own.w.x, own.w.dx, own.w.dy]).toEqual([HERE.x + 15.9 - SPRINT * TICK, -1, 0]);
    expect(own.w.steps).toBeCloseTo(SPRINT * TICK, 6);
    const hidden = hunts([[20]], { file: { crumbs: [] } });
    hidden.clear.mockReturnValue(false);
    expect(hidden.goes()).toBeCloseTo(SPRINT * TICK, 6);
  });
  test("until they are out of breath after three seconds, and then slower than who they run after", () => {
    const own = hunts([[15]], { body: { v: 7 } });
    const run = () => {
      own.who.hero.x = own.w.x - 10;
      return own.goes();
    };
    for (let k = 0; k < 32; k++) expect(run()).toBeCloseTo(SPRINT * TICK, 6);
    expect(own.o.tired || own.o.puff < 1e-9).toBe(true);
    // At the first look in which there is nothing left they still sprint.
    run();
    let slow = 0;
    while (own.o.tired && slow < 200) {
      expect(run()).toBeCloseTo(TIRED * TICK, 6);
      slow++;
    }
    // Nearly two seconds of breath, of which they get 45 hundredths back in every second.
    expect(slow).toBeGreaterThan(41);
    expect(slow).toBeLessThan(45);
    expect(run()).toBeCloseTo(SPRINT * TICK, 6);
  });
  test("who trots gets their breath back, up to what they can have", () => {
    const own = hunts([[30]]);
    own.o.puff = 1;
    own.look();
    expect(own.o.puff).toBeCloseTo(1 + 0.45 * TICK, 9);
    own.o.puff = 3.19;
    own.look();
    expect(own.o.puff).toBe(3.2);
  });
  test("until they can reach them: on foot, over the edge of a bin, or at the door of their car", () => {
    const stands = (x: number, is: Partial<Player> = {}, rides = false, y = 0) => {
      const own = hunts([[x, y]], { is });
      if (rides) own.who.hero.car = own.car("merrow", 0);
      const still = own.goes() === 0;
      if (still) {
        const d = Math.hypot(x, y);
        expect([own.w.dx, own.w.dy]).toEqual([
          expect.closeTo(-x / d, 9),
          expect.closeTo(-y / d, 9),
        ]);
      }
      return still;
    };
    expect([stands(ARM * 0.68 - 0.01), stands(ARM * 0.68 + 0.01)]).toEqual([true, false]);
    const binned = { binned: true };
    expect([stands(ARM + 0.39, binned), stands(ARM + 0.41, binned)]).toEqual([true, false]);
    const { wide } = start().car("merrow", 0);
    expect([stands(0, {}, true, wide / 2 + 0.74), stands(0, {}, true, wide / 2 + 0.76)]).toEqual([
      ...[true, false],
    ]);
  });
  test("who shoots stays five metres away, when they can see them from there", () => {
    const stays = (x: number, heat: number, clear = true) => {
      const own = hunts([[x]], { heat, file: { crumbs: [] } });
      vi.spyOn(own.police, "targetFor").mockReturnValue(null);
      own.clear.mockReturnValue(clear);
      return own.goes() === 0;
    };
    expect([stays(4.9, WAR), stays(5.1, WAR), stays(4.9, WAR - 1)]).toEqual([true, false, false]);
    expect(stays(4.9, WAR, false)).toBe(false);
  });
  test("past a building along the way that one went, and straight on when they see them again", () => {
    const crumbs = [
      { x: HERE.x + 9, y: HERE.y + 3, n: 4 },
      { x: HERE.x + 2, y: HERE.y, n: 5 },
    ];
    const own = hunts([[9, 9]], { file: { crumbs } });
    own.clear.mockReturnValue(false);
    own.look();
    expect([own.w.dx, own.w.dy, own.o.crumb]).toEqual([0, -1, 4]);
    own.clear.mockReturnValue(true);
    own.look();
    expect(own.w.dx).toBeLessThan(-0.5);
    expect(own.o.crumb).toBe(-1);
    // Close by they do not need it, and without one they go straight at them.
    const close = hunts([[5.9]], { file: { crumbs } });
    close.clear.mockReturnValue(false);
    close.look();
    expect([close.w.dy, close.o.crumb]).toEqual([0, -1]);
    const none = hunts([[9]], { file: { crumbs: [] } });
    none.clear.mockReturnValue(false);
    none.look();
    expect([none.w.dx, none.w.dy]).toEqual([-1, 0]);
  });
  test("but not too far from their car, nor after one that drives: then they go back", () => {
    /** Whether they run to who plays. Their car is on the other side. */
    const runs = (x: number, more: Parameters<typeof hunts>[1] = {}, v: number | null = null) => {
      const own = hunts([[x]], { car: x + 30, ...more });
      if (v !== null) own.who.hero.car = own.car("merrow", 0, 0, 0, { vx: v });
      if (own.theirs?.vehicle.name === "army-carrier") own.unit.army = true;
      own.look();
      return own.w.dx < 0 && own.w.v > 0;
    };
    expect([runs(33.9), runs(34.1)]).toEqual([true, false]);
    expect([runs(67.9, { car: null }), runs(68.1, { car: null })]).toEqual([true, false]);
    expect([runs(20, {}, 2.9), runs(20, {}, 3.1)]).toEqual([true, false]);
    const army = (x: number) => {
      const own = hunts([[x]], { car: x + 30 });
      own.unit.army = true;
      own.look();
      return own.w.dx < 0;
    };
    expect([army(89.9), army(90.1)]).toEqual([true, false]);
  });
});

describe("after somebody nobody sees", () => {
  const lost = (x: number, hidden = 2, more: Partial<File> = {}) =>
    hunts([[x]], { file: { seen: false, hidden, crumbs: [], ...more }, car: x + 30 });
  test("they sprint to where they saw them last, along the way they went", () => {
    const own = lost(20);
    expect(own.goes()).toBeCloseTo(SPRINT * TICK, 6);
    expect(own.w.dx).toBe(-1);
    const trail = lost(20, 2, { crumbs: [{ x: HERE.x + 20, y: HERE.y + 5, n: 1 }] });
    trail.look();
    expect([trail.w.dx, trail.w.dy]).toEqual([0, 1]);
    // In the look in which their breath is gone they know it, and get the first bit of it back.
    for (const [puff, tired, left] of [
      [0.05, true, -0.005],
      [0.15, false, 0.05],
    ] as const) {
      const out = lost(20);
      out.o.puff = puff;
      out.look();
      expect([out.o.tired, out.o.puff]).toEqual([tired, expect.closeTo(left, 9)]);
    }
    const slow = lost(20);
    Object.assign(slow.o, { tired: true, puff: 1 });
    expect(slow.goes()).toBeCloseTo(TIRED * TICK, 6);
  });
  test("for sixteen seconds, and no further than they go from their car", () => {
    const back = (x: number, hidden: number) => {
      const own = lost(x, hidden);
      own.look();
      return own.w.dx > 0;
    };
    expect([back(20, 15.9), back(20, 16.1)]).toEqual([false, true]);
    expect([back(33.9, 2), back(34.1, 2)]).toEqual([false, true]);
  });
  test("and look around there as soon as they are there, and not from the start when they saw them again", () => {
    const own = lost(1.79);
    vi.spyOn(own.police, "dice").mockReturnValueOnce(0.25).mockReturnValueOnce(0.5);
    const pavement = vi.spyOn(own.town.ground, "pavement").mockImplementation((x, y) => ({ x, y }));
    own.look();
    expect(own.o.there).toBe(true);
    // Three metres and half of thirteen, a quarter of the way round, at a jog.
    const [[x, y] = [0, 0]] = pavement.mock.calls;
    expect([x - HERE.x, y - HERE.y]).toEqual([expect.closeTo(0, 9), expect.closeTo(9.5, 9)]);
    expect(own.w.v).toBeCloseTo(JOG, 6);
    Object.assign(own.w, on(6));
    own.look();
    expect(own.o.there).toBe(true);
    own.file.seen = true;
    own.look();
    expect(own.o.there).toBe(false);
    const further = lost(1.81);
    further.look();
    expect(further.o.there).toBe(false);
  });
  test("the same for who is on a train", () => {
    const own = hunts([[20]], { is: { away: true }, file: { crumbs: [], hidden: 2 } });
    expect(own.goes()).toBeCloseTo(SPRINT * TICK, 6);
    expect(own.o.there).toBe(false);
  });
});

describe("at the door of a shop they saw somebody go into", () => {
  const door = { out: on(0), in: on(0, -2), ...on(0, -1) };
  const arrives = (x: number, room = true, y = 0) => {
    const own = hunts([[x, y]], { file: { seen: false, hidden: 1 }, car: x + 30 });
    const inside = { id: 7, door: vi.fn(() => door), way: () => [] };
    own.file.inside = inside as unknown as Premises;
    vi.spyOn(own.police, "hasRoom").mockReturnValue(room);
    own.look();
    expect(inside.door.mock.calls[0]).toEqual([own.file.last]);
    return { ...own, inside };
  };
  test("they run to it, and in through the door", () => {
    const own = arrives(5);
    expect([own.w.v, own.w.dx]).toEqual([expect.closeTo(SPRINT, 6), -1]);
    expect([33.9, 34.1].map((x) => Math.round(arrives(x).w.dx))).toEqual([-1, 1]);
    expect(arrives(0.81).w.indoors).toBeNull();
    const { w, o, inside, town } = arrives(0.79);
    expect(w.indoors === (inside as unknown)).toBe(true);
    expect(o.floor === (inside as unknown)).toBe(true);
    expect(o).toMatchObject({ path: [door.in], end: door.in, thought: town.now });
    expect(o).toMatchObject({ looked: 0, leaves: false, to: null, waits: 0 });
  });
  test("when there is no room they wait beside each other on the pavement, with their eyes on the door", () => {
    const own = arrives(0, false, 5);
    const aside = (own.o.look.dice - 0.5) * 5;
    const spot = { x: HERE.x - aside, y: HERE.y + 1.6 };
    // The door is north of it, so they stand south of the pavement before it.
    const left = far(own.w, spot);
    own.look();
    expect(far(own.w, spot)).toBeCloseTo(left - SPRINT * TICK, 6);
    Object.assign(own.w, { x: spot.x + 0.59, y: spot.y });
    own.look();
    const to = far(own.w, door.in);
    expect(own.w.v).toBe(0);
    expect([own.w.dx, own.w.dy]).toEqual([
      expect.closeTo((door.in.x - own.w.x) / to, 9),
      expect.closeTo((door.in.y - own.w.y) / to, 9),
    ]);
    Object.assign(own.w, { x: spot.x + 0.61, y: spot.y });
    own.look();
    expect(own.w.v).toBeGreaterThan(0);
    expect(own.w.indoors).toBeNull();
  });
});

describe("what comes first", () => {
  test("only who is up does anything: whoever was thrown down waits until they stand", () => {
    for (const state of ["back", "walk", "stand", "wait", "cross"] as const) {
      const own = hunts([[10, 0, { state }]]);
      const serves = vi.spyOn(own.flow.people, "serves");
      own.look();
      expect([own.w.state, serves.mock.calls.length]).toEqual(["work", 1]);
      const dazed = hunts([[10, 0, { state, dazed: true }]]);
      dazed.look();
      expect([dazed.w.state, dazed.w.x]).toEqual([state, HERE.x + 10]);
    }
    for (const state of ["fly", "lie", "flee", "call"] as const) {
      const own = hunts([[10, 0, { state }]]);
      own.look();
      expect([own.w.state, own.w.x]).toEqual([state, HERE.x + 10]);
    }
    // One of them that lies there does not keep the other one from it.
    const two = hunts([[10, 0, { state: "lie" }], [12]]);
    expect(two.goes(1)).toBeGreaterThan(0);
  });
  test("who helps somebody does nothing else: no shot, no guard, no run", () => {
    const own = hunts([[9], [9, 2]], { heat: WAR });
    own.unit.post = { ...on(30), dir: 0 };
    const tends = vi.spyOn(own.police.army, "tends").mockReturnValue(true);
    const aims = vi.spyOn(own.police, "targetFor");
    own.look();
    expect(
      tends.mock.calls.map(([u, o, w]) => [
        u === own.unit,
        own.unit.officers.indexOf(o),
        own.all.indexOf(w),
      ]),
    ).toEqual([
      [true, 0, 0],
      [true, 1, 1],
    ]);
    expect(aims).not.toHaveBeenCalled();
    expect(own.all.map((w) => [w.x - HERE.x, w.state])).toEqual([
      [9, "work"],
      [9, "work"],
    ]);
  });
  test("whatever the first one does, the second one has their turn in the same look", () => {
    const two = [[9], [9, 2]] as const;
    /** What both of them do in that look. */
    const both = (own: ReturnType<typeof afoot>, puts: (own: ReturnType<typeof afoot>) => void) => {
      puts(own);
      own.look();
      return own.all.map((w) => (w.v > 0 ? Math.sign(Math.round(w.dx * 2)) : w.state));
    };
    const nothing = () => {};
    expect(both(hunts(two, { heat: WAR }), nothing)).toEqual(["fight", "fight"]);
    expect(both(hunts(two), nothing)).toEqual([-1, -1]);
    const posted = ({ unit }: ReturnType<typeof afoot>) => {
      unit.post = { ...on(30), dir: 0 };
    };
    expect(both(afoot(two), posted)).toEqual([1, 1]);
    // To where somebody called about, and then around there.
    const called = ({ unit }: ReturnType<typeof afoot>) => {
      unit.foot = true;
      unit.look(on(0));
    };
    expect(both(afoot(two, { car: null }), called)).toEqual([-1, -1]);
    const around = (own: ReturnType<typeof afoot>) => {
      called(own);
      Object.assign(own.unit, { arrived: own.town.now });
      vi.spyOn(own.town.ground, "pavement").mockReturnValue(on(40));
    };
    expect(both(afoot(two, { car: null }), around)).toEqual([1, 1]);
    // One of them in a shop, and the other one on the street.
    const inside = (own: ReturnType<typeof afoot>) => {
      own.o.floor = { id: 7 } as unknown as Premises;
      const inner = own.unit as unknown as { indoors(): void };
      vi.spyOn(inner, "indoors").mockImplementation(() => {});
    };
    expect(both(hunts(two), inside)).toEqual(["work", -1]);
  });
  test("whoever they see and want for shooting they shoot at, before they guard or run", () => {
    const own = hunts([[9]], { heat: WAR });
    own.unit.post = { ...on(30), dir: 0 };
    own.look();
    expect([own.w.state, own.w.v, own.w.x]).toEqual(["fight", 0, HERE.x + 9]);
    // In the next look they decide again.
    own.file.heat = WAR - 1;
    own.look();
    expect(own.w.state).toBe("work");
  });
});

describe("standing guard", () => {
  const guard = (x: number, more: Parameters<typeof hunts>[1] = {}) => {
    const own = hunts([[x]], more);
    own.unit.post = { ...on(x + 5), dir: 2 };
    own.look();
    return own;
  };
  test("at a jog to their post, and there they look at the road", () => {
    const own = guard(20);
    expect([own.w.v, own.w.dx]).toEqual([expect.closeTo(JOG, 6), 1]);
    for (const [x, v] of [
      [5.49, 0],
      [5.51, JOG],
    ] as const) {
      Object.assign(own.w, on(20 + x));
      own.o.puff = 1;
      own.look();
      expect(own.w.v).toBeCloseTo(v, 6);
      if (v === 0) expect([own.w.dx, own.w.dy]).toEqual([Math.cos(2), Math.sin(2)]);
      expect(own.o.puff).toBeCloseTo(1 + 0.45 * TICK, 9);
    }
  });
  test("until who they want comes within fourteen metres on foot, where they see them", () => {
    const runs = (x: number, more: Parameters<typeof hunts>[1] = {}) => guard(x, more).w.dx < 0;
    expect([runs(13.9), runs(14.1)]).toEqual([true, false]);
    expect(runs(10, { is: { away: true } })).toBe(false);
    expect(runs(10, { file: { seen: false } })).toBe(false);
    const own = hunts([[10]]);
    own.unit.post = { ...on(15), dir: 0 };
    own.who.hero.car = own.car("merrow", 0);
    own.look();
    expect(own.w.dx).toBe(1);
  });
});

describe("where somebody called about", () => {
  const called = (x: number, arrived: number | null, foot = false, car: number | null = 30) => {
    const own = afoot([[x]], { car });
    own.town.now += 50;
    own.unit.foot = foot;
    own.unit.look(on(0));
    if (arrived !== null) Object.assign(own.unit, { arrived: own.town.now - arrived });
    const pavement = vi
      .spyOn(own.town.ground, "pavement")
      .mockImplementation((a, b) => ({ x: a, y: b }));
    return { ...own, pavement };
  };
  test("they walk from one spot to the next, no more than fourteen metres from it, for twenty-two seconds", () => {
    const own = called(2, 1);
    const dice = vi.spyOn(own.police, "dice");
    for (const much of [0.5, 1, 0.4]) dice.mockReturnValueOnce(much);
    own.look();
    expect(own.o.to).toEqual({ x: expect.closeTo(HERE.x - 14, 9), y: expect.closeTo(HERE.y, 9) });
    expect([own.w.v, own.o.waits]).toEqual([expect.closeTo(STROLL, 6), 2]);
    const late = called(2, 21.95);
    late.look();
    expect(late.w.dx).toBeGreaterThan(0.9);
    expect(late.pavement).not.toHaveBeenCalled();
  });
  test("they stand there for a moment and look about, and go on", () => {
    const own = called(2, 1);
    Object.assign(own.o, { to: on(2.59), waits: 0.15 });
    Object.assign(own.w, { dx: 1, dy: 0 });
    own.look();
    expect([own.w.v, own.w.x]).toEqual([0, HERE.x + 2]);
    expect(own.o.waits).toBeCloseTo(0.05, 9);
    const turn = Math.sin(own.town.now * 1.3 + own.o.look.dice * 6) * 0.12;
    expect(Math.atan2(own.w.dy, own.w.dx)).toBeCloseTo(turn, 9);
    own.look(2);
    expect(own.pavement).toHaveBeenCalledTimes(1);
    const further = called(2, 1);
    Object.assign(further.o, { to: on(2.61), waits: 9 });
    further.look();
    expect(further.w.v).toBeGreaterThan(0);
  });
  test("when something is in the way they look somewhere else", () => {
    const slow = (x: number) => {
      const own = called(0, 1);
      // A wall that lets them through this far.
      Object.assign(own.o, { to: on(20), waits: 1 });
      const wall = { ...on(5.38 + x), dir: 0, long: 10, wide: 4, bar: false };
      vi.mocked(own.town.around).mockReturnValue({
        ...{ wallsAt: () => [wall], kerbs: [], panels: [] },
      } as never);
      own.look();
      return own.o.to === null;
    };
    expect([slow(0), slow(0.4)]).toEqual([true, false]);
  });
  test("two on their round jog there, and give up after sixteen seconds", () => {
    const own = called(20, null, true, null);
    expect(own.goes()).toBeCloseTo(JOG * TICK, 6);
    expect(own.w.dx).toBe(-1);
    own.town.now += 15.75;
    own.look();
    expect(own.unit.place).not.toBeNull();
    own.look(2);
    expect(own.unit.place).toBeNull();
    for (const [x, there] of [
      [6.9, true],
      [7.1, false],
    ] as const) {
      const close = called(x, null, true, null);
      close.look();
      expect(close.unit.siren).toBe(!there);
      expect(close.unit.place).not.toBeNull();
    }
    // When they saw enough of it they go on with their round.
    const done = called(5, 21.95, true, null);
    done.look();
    expect([done.unit.place, done.unit.gone]).toEqual([null, false]);
  });
});

describe("back to their car", () => {
  test("each to their own side of it, at a jog, or at a sprint when there is somebody to go after", () => {
    const own = afoot([[0], [0, 4]], { car: 20 });
    const car = own.theirs as Loose;
    const off = car.wide / 2 + 0.5;
    const doors = [-1, 1].map((side) => ({ x: car.x + 0.3, y: car.y + side * off }));
    const before = own.all.map((w, k) => far(w, doors[k] as Spot));
    own.look();
    own.all.forEach((w, k) => {
      expect(far(w, doors[k] as Spot)).toBeCloseTo((before[k] as number) - JOG * TICK, 6);
    });
    car.dir = Math.PI / 2;
    const turned = [1, -1].map((side) => ({ x: car.x + side * off, y: car.y + 0.3 }));
    const again = own.all.map((w, k) => far(w, turned[k] as Spot));
    own.look();
    own.all.forEach((w, k) => {
      expect(far(w, turned[k] as Spot)).toBeCloseTo((again[k] as number) - JOG * TICK, 6);
    });
    const after = hunts([[50]], { car: 80 });
    expect(after.goes()).toBeCloseTo(SPRINT * TICK, 6);
    expect(after.w.dx).toBeGreaterThan(0.9);
  });
  test("at the door they get in, and sit in it again", () => {
    const own = afoot([[0]], { car: 20 });
    const car = own.theirs as Loose;
    const door = { x: car.x + 0.3, y: car.y - car.wide / 2 - 0.5 };
    Object.assign(own.w, { x: door.x, y: door.y - 0.91 });
    own.look();
    expect(own.o.w === own.w).toBe(true);
    Object.assign(own.w, { x: door.x, y: door.y - 0.89 });
    own.look();
    expect([own.o.w, car.aboard[0] === own.o.look]).toEqual([null, true]);
    expect(own.flow.people.walkers.includes(own.w)).toBe(false);
    // Pressed against another side of it is close enough too.
    const rear = afoot([[0]], { car: 20 });
    const other = rear.theirs as Loose;
    Object.assign(rear.w, { x: other.x - other.long / 2 - 0.54, y: other.y + 0.3 });
    rear.look();
    expect(rear.o.w).toBeNull();
    const away = afoot([[0]], { car: 20 });
    Object.assign(away.w, { x: other.x - other.long / 2 - 0.56, y: other.y + 0.3 });
    away.look();
    expect(away.o.w === away.w).toBe(true);
  });
  test("with somebody in the back, who still is in a shop finds the way out of there first", () => {
    const own = afoot([[10]]);
    const floor = { id: 7 } as unknown as Premises;
    own.o.floor = floor;
    own.unit.prisoners.push(own.player(0) as Guest);
    const inside = vi
      .spyOn(own.unit as unknown as { indoors(...given: unknown[]): void }, "indoors")
      .mockImplementation(() => {});
    own.look();
    expect(inside.mock.calls).toEqual([[own.o, own.w, floor]]);
    expect(own.w.x).toBe(HERE.x + 10);
  });
  test("who has no car any more, and nobody close enough to run after, gives up", () => {
    const own = hunts([[70]], { car: null });
    own.w.v = 3;
    own.look();
    expect([own.unit.file, own.w.v, own.w.x]).toEqual([null, 0, HERE.x + 70]);
    const two = hunts([[70]], { car: null });
    two.unit.foot = true;
    two.look();
    expect([two.unit.file, two.unit.place, two.unit.gone]).toEqual([null, null, false]);
  });
});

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
