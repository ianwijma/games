/**
 * At the wheel of a patrol car, one look at a time: where its driver steers to and how fast, when they stop and get out, which way they take,
 * and who shoots out of the window. What the hands do with that is `chase.ts`, so every test asks those for the same spot and the same speed.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, type Steering } from "../drive/car";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { strollFrom, wayTo } from "../traffic/ways";
import { shooterFor, TANK } from "./army";
import { along, noHands, steer, stopsIn, type Way } from "./chase";
import type { Hero } from "./guest";
import { FROM_WINDOW, SHAKY, WAR } from "./law";
import type { Loose } from "./loose";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { File } from "./policefile";
import type { Premises } from "./premises";
import { windowOf } from "./shots";
import { policeLooks } from "./testlooks";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
type Spot = { x: number; y: number };
const nothing = () => false;
/** The last digits of a sine differ per version of Node. */
const rounded = (wish: Steering) =>
  Object.fromEntries(
    Object.entries(wish).map(([k, v]) => [k, typeof v === "number" ? Number(v.toFixed(9)) : v]),
  );

/**
 * One car of theirs on the street, and whoever plays at the spot itself. Nothing is in its way, and the long ways are only written down:
 * `follows` and `strolls` say to where and how fast. `v`: how fast the car goes, the way it points.
 */
function wheel(x: number, y = 0, dir = 0, v = 0, name = "patrol") {
  const own = start();
  vi.mocked(Patrol.prototype.tick).mockRestore();
  vi.spyOn(own.police, "clear").mockReturnValue(true);
  const unit = own.patrol(x, y, dir, name);
  const car = unit.car as Loose;
  Object.assign(car, { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v });
  const taken = vi.spyOn(unit, "taken").mockReturnValue(nothing);
  const inner = unit as unknown as Record<"follows" | "strolls", (...given: unknown[]) => Steering>;
  const follows = vi.spyOn(inner, "follows").mockReturnValue({ ...HANDS_OFF, gas: 0.11 });
  const strolls = vi.spyOn(inner, "strolls").mockReturnValue({ ...HANDS_OFF, gas: 0.22 });
  const leaves = vi.spyOn(unit, "leaveCar").mockImplementation(() => {});
  const look = () => {
    own.town.now += TICK;
    unit.tick();
  };
  /** What the last look came to: where to and how fast, and around whose car. */
  const steers = (to: Spot, want: number, theirs: Loose | null = null) => {
    expect(follows).not.toHaveBeenCalled();
    expect(strolls).not.toHaveBeenCalled();
    expect(rounded(unit.wish)).toEqual(rounded(steer(car, to, want, noHands(), TICK, nothing)));
    expect(taken.mock.calls.every(([c, t]) => c === car && t === theirs)).toBe(true);
  };
  return { ...own, parks: own.car, unit, car, look, steers, follows, strolls, leaves, taken };
}
type Wheel = ReturnType<typeof wheel>;

/** They are after who plays, whom they see: on foot, or in a car that drives as `theirs` says. */
function chases(
  at: readonly [x: number, y?: number, dir?: number, v?: number],
  {
    heat = 1,
    body = {} as Partial<Hero>,
    theirs = null as readonly [vx: number, vy: number] | null,
    file = {} as Partial<File>,
    away = false,
  } = {},
) {
  const own = wheel(...at);
  const who = own.player(0, 0, { away }, body);
  const other = theirs && own.parks("merrow", 0, 0, Math.atan2(theirs[1], theirs[0]));
  if (other && theirs) {
    Object.assign(other, { vx: theirs[0], vy: theirs[1] });
    who.hero.car = other;
  }
  own.police.accuse(who, heat);
  const about = own.police.fileOf(who);
  Object.assign(about, file);
  own.unit.chase(about);
  own.look();
  return { ...own, who, theirs: other as Loose, file: about };
}
const on = (x: number, y = 0): Spot => ({ x: HERE.x + x, y: HERE.y + y });

describe("after somebody on foot", () => {
  test("straight ahead of them, as fast as they can still stop sixteen metres before them", () => {
    const body = { dx: 0, dy: 1, v: 5 };
    const far = Math.hypot(40, 6);
    const own = chases([-40, -6, 0.1, 21], { body });
    own.steers(on(0, 4), stopsIn(far - 11));
    // Closer by they look less far ahead.
    chases([-18, 0, 0.1, 12], { body }).steers(on(0, 5 * (18 / 25)), stopsIn(7));
  });
  test("with more heat they drive faster, up to 23, 27 and 31 metres per second", () => {
    for (const [heat, most] of [
      [1, 23],
      [2, 27],
      [3, 31],
      [5, 31],
    ] as const) {
      const own = chases([-54, 0, 0.1, most + 3], { heat });
      own.steers(on(0), Math.min(most, stopsIn(54 - 11)));
      expect(own.follows).not.toHaveBeenCalled();
      const fast = chases([-60, 0], { heat });
      expect(fast.follows.mock.calls).toEqual([[fast.car, fast.file.last, most]]);
    }
    const own = chases([-60, 0]);
    for (const heat of [2, 3]) {
      own.file.heat = heat;
      own.look();
    }
    expect(own.follows.mock.calls.map(([, , fast]) => fast)).toEqual([23, 27, 31]);
  });
  test("within sixteen metres they stop, and get out as soon as it goes slow enough", () => {
    for (const [x, v, out] of [
      [-15.9, 2.9, 1],
      [-15.9, 3.1, 0],
      [-16.1, 0, 0],
    ] as const) {
      const own = chases([x, 0, 0.1, v]);
      expect(own.leaves).toHaveBeenCalledTimes(out);
      own.steers(on(0), x < -16 ? stopsIn(5.1) : 0);
    }
    // The one who sees them does not have to be in this car: around a corner they get out all the same.
    const corner = chases([-15.9]);
    vi.mocked(corner.police.clear).mockReturnValue(false);
    corner.look();
    expect(corner.leaves).toHaveBeenCalledTimes(2);
  });
  test("past a building, or from further than fifty-five metres, they take the road", () => {
    expect(chases([-54.9]).follows).not.toHaveBeenCalled();
    expect(chases([-55.1]).follows).toHaveBeenCalledTimes(1);
    const own = chases([-54.9]);
    vi.mocked(own.police.clear).mockReturnValue(false);
    Object.assign(own.file, { crumbs: [] });
    own.look();
    expect(own.follows.mock.calls).toEqual([[own.car, own.file.last, 23]]);
  });
  test("the way they were on before that is forgotten", () => {
    const own = wheel(-40);
    const who = own.player();
    own.police.accuse(who, 1);
    own.unit.chase(own.police.fileOf(who));
    own.unit.way = { line: {} as never, s: 0 };
    own.look();
    expect(own.unit.way).toBeNull();
  });
});

describe("after somebody in a car", () => {
  test("behind them, eight metres away, a bit ahead of where they go", () => {
    for (const [x, v] of [
      [-30, 10],
      [-14, 10],
      [-50, 2],
    ] as const) {
      const [far, lead] = [-x, Math.min(0.8, -x / 25)];
      const own = chases([x, 0, 0.1, 20], { theirs: [0, v] });
      own.steers(on(0, v * lead), Math.min(23, v + (far - 8) * 0.8), own.theirs);
    }
    // And no faster than they can, nor backwards.
    const fast = chases([-50, 0, 0.1, 26], { theirs: [0, 12] });
    fast.steers(on(0, 9.6), 23, fast.theirs);
    const slow = chases([-4, 0, 0, 5], { theirs: [0, 2] });
    slow.steers(on(0), 0, slow.theirs);
  });
  test("they get out when it stands still within eleven metres, also when somebody else drives it", () => {
    const stops = (x: number, v: number, own = 0, rides = false) => {
      const one = wheel(x, 0, 0.1, own);
      const who = one.player();
      const other = one.parks("merrow", 0, 0, 0, { vx: v });
      who.hero[rides ? "rides" : "car"] = other;
      one.police.accuse(who, 1);
      one.unit.chase(one.police.fileOf(who));
      one.look();
      return one.leaves.mock.calls.length > 0;
    };
    expect([stops(-10.9, 1.5), stops(-11.1, 1.5), stops(-10.9, 1.7)]).toEqual([true, false, false]);
    expect([stops(-10.9, 0, 2.9), stops(-10.9, 0, 3.1)]).toEqual([true, false]);
    expect(stops(-10.9, 0, 0, true)).toBe(true);
  });
  test("whoever comes straight at them they let past, at walking pace, on their own side", () => {
    // They drive west, and this car stands before them, a bit to one side.
    for (const side of [1, -1]) {
      const own = chases([-30, side * 4, 0.05 * side, 8], { theirs: [-12, 0] });
      own.steers(on(-18, 5 * side), 5, own.theirs);
    }
    const slow = chases([-30, 4, 0, 12], { theirs: [-5.9, 0] });
    slow.steers(on(-5.9 * 0.8), 5.9 + (Math.hypot(30, 4) - 8) * 0.8, slow.theirs);
    // Just ahead enough, and just not: six tenths of the way to them.
    const at = (angle: number) => {
      const own = chases([-Math.cos(angle) * 30, Math.sin(angle) * 30, 0.1 - angle, 8], {
        theirs: [-12, 0],
      });
      return own.unit.wish.brake > 0.3;
    };
    expect([at(Math.acos(0.61)), at(Math.acos(0.59))]).toEqual([true, false]);
  });
  test("close by they drive beside them and not into them, on the side where they are", () => {
    for (const side of [1, -1]) {
      const own = chases([-12, side * 2, -0.1 * side, 20], { theirs: [10, 0] });
      const far = Math.hypot(12, 2);
      const lead = far / 25;
      own.steers(on(10 * lead, 2.7 * side), 10 + (far - 8) * 0.8, own.theirs);
    }
    const further = chases([-13.1, 0, 0.1, 18], { theirs: [10, 0] });
    further.steers(on(10 * (13.1 / 25)), 10 + 5.1 * 0.8, further.theirs);
    // Who only creeps is no danger.
    const slow = chases([-12, 2, 0, 9], { theirs: [3, 0] });
    slow.steers(on(3 * (Math.hypot(12, 2) / 25)), 3 + (Math.hypot(12, 2) - 8) * 0.8, slow.theirs);
  });
  test("the same when that one drives at a slant, where both ways count", () => {
    /** So many metres along the way they go, and to the right of it. They go 4 by 3. */
    const from = (way: 1 | -1, along: number, off: number) =>
      [way * (along * 0.8 - off * 0.6), way * (along * 0.6 + off * 0.8)] as const;
    const slant = Math.atan2(3, 4);
    for (const side of [1, -1]) {
      const close = chases([...from(1, -12, side * 2), slant, 20], { theirs: [8, 6] });
      const far = Math.hypot(12, 2);
      const lead = (10 * far) / 25;
      close.steers(on(...from(1, lead, 2.7 * side)), 10 + (far - 8) * 0.8, close.theirs);
      const comes = chases([...from(-1, 30, side * 4), slant, 8], { theirs: [-9.6, -7.2] });
      comes.steers(on(...from(-1, 18, 5 * side)), 5, comes.theirs);
    }
  });
  test("when it is their turn they drive into the back of it, and then that turn is over as soon as they touch", () => {
    const rams = (x: number, turn: boolean, side = 1, heat = WAR) => {
      const own = wheel(x, side, -0.05 * side, 19);
      const who = own.player();
      const other = own.parks("merrow", 0, 0, 0, { vx: 11, vy: 0 });
      who.hero.car = other;
      own.police.accuse(who, heat);
      const file = own.police.fileOf(who);
      vi.spyOn(own.police, "targetFor").mockReturnValue(null);
      const asks = vi.spyOn(own.police, "rams").mockReturnValue(turn);
      const done = vi.spyOn(own.police, "rammed");
      own.unit.chase(file);
      own.look();
      expect(asks.mock.calls.every(([f, u]) => f === file && u === own.unit)).toBe(true);
      return { ...own, other, asks: asks.mock.calls.length, done: done.mock.calls };
    };
    for (const side of [1, -1]) {
      const own = rams(-14, true, side);
      const far = Math.hypot(14, 1);
      const { long, wide } = own.other;
      const to = on(11 * (far / 25) - long * 0.32, wide * 0.3 * side);
      own.steers(to, 17, own.other);
      expect(own.done).toEqual([]);
    }
    expect([rams(-15.1, true).asks, rams(-14, true).asks]).toEqual([0, 1]);
    // No more than three metres per second over what they drive otherwise.
    const quick = wheel(-14, 0, 0.05, 37);
    const who = quick.player();
    const other = quick.parks("merrow", 0, 0, 0, { vx: 30 });
    who.hero.car = other;
    quick.police.accuse(who, WAR);
    vi.spyOn(quick.police, "targetFor").mockReturnValue(null);
    vi.spyOn(quick.police, "rams").mockReturnValue(true);
    quick.unit.chase(quick.police.fileOf(who));
    quick.look();
    quick.steers(on(30 * (14 / 25) - other.long * 0.32, other.wide * 0.3), 34, other);
    // The nose of it is in their boot, give or take forty centimetres.
    const touch = (gap: number) => {
      const size = wheel(0);
      const merrow = size.parks("merrow", 0);
      const x = -(size.car.long + merrow.long) / 2 - gap;
      return rams(x, true, 0).done.length;
    };
    expect([touch(0.35), touch(0.45)]).toEqual([1, 0]);
  });
});

describe("the army at the wheel", () => {
  const carrier = (
    at: readonly [x: number, y?: number, dir?: number, v?: number],
    theirs: number | null,
    clear = true,
    v = 0,
  ) => {
    const own = wheel(...at);
    const who = own.player(0, 0, {}, { v });
    const other = theirs === null ? null : own.parks("merrow", 0, 0, 0, { vx: theirs });
    who.hero.car = other;
    own.police.accuse(who, 6);
    vi.spyOn(own.police, "targetFor").mockReturnValue(null);
    vi.mocked(own.police.clear).mockReturnValue(clear);
    own.unit.army = true;
    own.unit.way = { line: {} as never, s: 0 };
    own.unit.chase(own.police.fileOf(who));
    // They know where that one is, and not which way they went.
    own.police.fileOf(who).crumbs = [];
    own.look();
    return { ...own, other, out: own.leaves.mock.calls.length };
  };
  test("stops twenty-four metres away, for who does not drive fast and is in sight, and all get out", () => {
    expect([carrier([-23.9], null).out, carrier([-24.1], null).out]).toEqual([1, 0]);
    expect([carrier([-23.9], 6.9).out, carrier([-23.9], 7.1).out]).toEqual([1, 0]);
    expect([carrier([-23.9], null, true, 6.9).out, carrier([-23.9], null, true, 7.1).out]).toEqual([
      ...[1, 0],
    ]);
    expect(carrier([-10], null, false).out).toBe(0);
    expect(carrier([-20, 0, 0, 3.1], null).out).toBe(0);
  });
  test("drives behind a car, never into it, and no closer than it stops", () => {
    for (const x of [-30, -54]) {
      const own = carrier([x, 0, 0.1, 30], 10);
      own.steers(on(0), Math.min(31, 10 + (-x - 19.2) * 0.8), own.other);
      expect(own.unit.way).toBeNull();
    }
    // To where that one is now. The police look ahead, and so they come closer.
    const aside = carrier([-4, -30, Math.PI / 2, 22], 10);
    aside.steers(on(0), 10 + (Math.hypot(4, 30) - 19.2) * 0.8, aside.other);
    const close = carrier([-10, 0, 0.1, 6], 7.1);
    close.steers(on(0), Math.max(0, 7.1 - 9.2 * 0.8), close.other);
    expect(carrier([-55.1], 10).follows).toHaveBeenCalledTimes(1);
    expect(carrier([-30], 10, false).follows).toHaveBeenCalledTimes(1);
  });
  test("slows down for somebody on foot, to stop twenty-four metres before them", () => {
    carrier([-40, 0, 0.1, 19], null).steers(on(0), stopsIn(21));
  });
  test("a tank is driven by the army itself, whatever else there is to do", () => {
    const own = wheel(-40, 0, 0, 0, TANK);
    const who = own.player();
    own.police.accuse(who, 6);
    const wish = { ...HANDS_OFF, gas: 0.33 };
    const rolls = vi.spyOn(own.police.army, "rolls").mockReturnValue(wish);
    const file = own.police.fileOf(who);
    file.inside = { door: vi.fn() } as unknown as Premises;
    own.unit.chase(file);
    own.look();
    expect(rolls.mock.calls.map(([...given]) => given)).toEqual([[own.unit, own.car, file]]);
    expect(own.unit.wish).toBe(wish);
    // With nobody to go after its gun goes back to where it was, and it drives off as any other.
    const gun = vi.spyOn(own.unit.turret, "tick");
    own.unit.done();
    own.look();
    expect(gun.mock.calls).toEqual([[own.car, null, null]]);
    expect(own.strolls.mock.calls).toEqual([[own.car, null, 10]]);
    const plain = wheel(-40);
    const other = vi.spyOn(plain.unit.turret, "tick");
    plain.look();
    expect([other.mock.calls.length, plain.strolls.mock.calls]).toEqual([
      0,
      [[plain.car, null, 10]],
    ]);
  });
});

describe("to a shop that they saw somebody go into", () => {
  const goes = (x: number, v = 0, room = true) => {
    const own = wheel(x, 0, 0.1, v);
    const who = own.player(0, 0, { shop: 5_000_000, away: true });
    own.police.accuse(who, 1);
    const file = own.police.fileOf(who);
    const door = vi.fn(() => ({ out: on(0), in: on(3), ...on(1) }));
    Object.assign(file, { inside: { door }, seen: false, hidden: 9 });
    vi.spyOn(own.police, "hasRoom").mockReturnValue(room);
    own.unit.chase(file);
    own.look();
    if (room) expect(door.mock.calls).toEqual([[file.last]]);
    return { ...own, file };
  };
  test("over the road, until sixteen metres from its door, and there they get out", () => {
    const far = goes(-16.1);
    expect(far.follows.mock.calls).toEqual([[far.car, on(0), 23]]);
    for (const [v, out] of [
      [2.9, 1],
      [3.1, 0],
    ] as const) {
      const own = goes(-15.9, v);
      own.steers(on(0), 0);
      expect(own.leaves).toHaveBeenCalledTimes(out);
    }
  });
  test("when there is no room for one more in there they go to where that one was seen last", () => {
    const own = goes(-10, 0, false);
    expect(own.leaves).not.toHaveBeenCalled();
    expect(own.follows.mock.calls).toEqual([[own.car, own.file.last, 23]]);
  });
});

describe("when nobody sees them any more", () => {
  const lost = (file: Partial<File>, x = -40, heat = 1, v = 0) =>
    chases([x, 0, 0.1, v], { heat, file: { seen: false, ...file } });
  const crumbs = [
    { x: HERE.x - 35, y: HERE.y, n: 1 },
    { x: HERE.x - 20, y: HERE.y + 1, n: 2 },
  ];
  test("they follow the way that one went for four seconds, no faster than eighteen", () => {
    const own = lost({ hidden: 3.9, crumbs }, -40, 1, 21);
    own.steers(on(-20, 1), 18);
    expect(own.unit.crumb).toBe(2);
    expect(lost({ hidden: 4.1, crumbs }).follows).toHaveBeenCalledTimes(1);
  });
  test("then over the road to where they saw them last, and around in the circle from there", () => {
    const circle = { x: HERE.x + 9, y: HERE.y, r: 120 };
    const own = lost({ hidden: 9, circle }, -22.1, 2);
    expect(own.follows.mock.calls).toEqual([[own.car, own.file.last, 27]]);
    const close = lost({ hidden: 9, circle }, -21.9, 2);
    expect(close.follows).not.toHaveBeenCalled();
    expect(close.strolls.mock.calls).toEqual([[close.car, { ...close.file.last, r: 120 }, 11]]);
    expect(lost({ hidden: 9 }, -5).follows).toHaveBeenCalledTimes(1);
  });
  test("the same for who is on a train, though the town still knows where that one is", () => {
    const own = chases([-40], { away: true, file: { hidden: 9 } });
    expect(own.follows.mock.calls).toEqual([[own.car, own.file.last, 23]]);
  });
});

describe("to where somebody called about", () => {
  const called = (x: number, v = 0) => {
    const own = wheel(x, 0, 0.1, v);
    own.unit.look(on(0));
    own.look();
    return own;
  };
  test("over the road, slower close by, and there they get out as soon as they stand still", () => {
    for (const [x, fast] of [
      [-60.1, 17],
      [-59.9, 12],
      [-22.1, 12],
    ] as const) {
      const own = called(x);
      expect(own.follows.mock.calls).toEqual([[own.car, on(0), fast]]);
    }
    for (const [v, out] of [
      [1.9, 1],
      [2.1, 0],
    ] as const) {
      const own = called(-21.9, v);
      own.steers(on(0), 0);
      expect(own.leaves).toHaveBeenCalledTimes(out);
      expect(own.unit.siren).toBe(out === 0);
    }
  });
  test("when nobody of them can get out they drive around there, for twenty-two seconds", () => {
    const own = called(-10);
    own.look();
    expect(own.strolls.mock.calls).toEqual([[own.car, { ...on(0), r: 70 }, 8]]);
    own.town.now += 21.7;
    own.look();
    expect(own.unit.place).toEqual(on(0));
    own.look();
    own.look();
    expect(own.unit.place).toBeNull();
    expect(own.strolls.mock.lastCall).toEqual([own.car, null, 10]);
  });
  test("when it takes them longer than a minute they give up", () => {
    const own = called(-100);
    own.town.now += 59.7;
    own.look();
    expect(own.unit.place).not.toBeNull();
    own.town.now += 0.2;
    own.look();
    expect(own.unit.place).toBeNull();
    expect(own.strolls.mock.calls).toEqual([[own.car, null, 10]]);
  });
});

describe("which way they take", () => {
  /** The real roads, and what they remember of their way. */
  const roads = (x: number, v = 0) => {
    const own = wheel(x, 0, 0.1, v);
    own.follows.mockRestore();
    own.strolls.mockRestore();
    own.town.now += 5;
    return own;
  };
  const far = on(300, 40);

  test("over the lanes, as fast as those let them, and they look for a new one when it ends somewhere else", () => {
    const own = roads(0, 9);
    const line = wayTo(own.flow, own.car, far);
    if (!line) throw new Error("no way");
    const wish = own.unit.follows(own.car, far, 20);
    const { goal, want } = along({ line, s: 0 }, own.car, 20);
    expect(wish).toEqual(steer(own.car, goal, want, noHands(), TICK, nothing));
    expect(own.taken.mock.calls).toEqual([[own.car, null]]);
    const { way } = own.unit;
    expect(way?.line.long).toBe(line.long);
    own.town.now += 5;
    own.unit.follows(own.car, { x: far.x + 24.9, y: far.y }, 20);
    expect(own.unit.way === way).toBe(true);
    own.unit.follows(own.car, { x: far.x + 25.1, y: far.y }, 20);
    expect(own.unit.way === way).toBe(false);
  });
  test("but no more than once in a second", () => {
    const own = roads(0);
    own.unit.follows(own.car, far, 20);
    const { way } = own.unit;
    const other = on(-300, 40);
    own.town.now += 0.9;
    own.unit.follows(own.car, other, 20);
    expect(own.unit.way === way).toBe(true);
    own.town.now += 0.2;
    own.unit.follows(own.car, other, 20);
    expect(own.unit.way === way).toBe(false);
    own.unit.way = null;
    own.unit.follows(own.car, other, 20);
    expect(own.unit.way).toBeNull();
    own.town.now += 1.1;
    own.unit.follows(own.car, other, 20);
    expect(own.unit.way).not.toBeNull();
  });
  test("where there is no road they go straight on, at nine metres per second at most", () => {
    const own = roads(0, 11);
    const lost = { x: Number.NaN, y: 0 };
    own.unit.follows(own.car, lost, 20);
    own.unit.way = null;
    for (const [fast, most] of [
      [20, 9],
      [8, 8],
    ] as const) {
      const wish = own.unit.follows(own.car, on(50, 1), fast);
      expect(wish).toEqual(steer(own.car, on(50, 1), most, noHands(), TICK, nothing));
    }
    // Also there the hands remember that it does not get anywhere, and back out after a second.
    const stuck = roads(0);
    stuck.unit.follows(stuck.car, lost, 20);
    stuck.unit.way = null;
    const backs = Array.from({ length: 24 }, () => {
      const { gas, brake } = stuck.unit.follows(stuck.car, on(50, 1), 20);
      return gas === 0 && brake === 1;
    });
    expect(stuck.unit.way).toBeNull();
    const first = backs.indexOf(true);
    expect([first >= 8, first <= 12]).toEqual([true, true]);
    expect(backs.slice(first, first + 12)).not.toContain(false);
  });
  test("at the end of it they look for another one", () => {
    const own = roads(0);
    for (const does of [
      () => own.unit.follows(own.car, far, 20),
      () => own.unit["strolls"](own.car, null, 20),
    ]) {
      own.town.now += 2;
      own.unit.way = null;
      does();
      const way = own.unit.way as Way | null;
      if (!way) throw new Error("no way");
      way.s = way.line.long - 0.5;
      const end = { x: 0, y: 0 };
      way.line.locate(way.line.long, end);
      const before = { x: own.car.x, y: own.car.y };
      Object.assign(own.car, end);
      does();
      expect(own.unit.way).toBeNull();
      Object.assign(own.car, before);
    }
  });
  test("driving around is 220 metres at a time, by the dice of the police, in the circle when there is one", () => {
    for (const around of [null, { ...on(0), r: 80 }]) {
      const own = roads(0, 9);
      const thrown = [0.3, 0.8, 0.1, 0.6];
      let n = 0;
      vi.spyOn(own.police, "dice").mockImplementation(() => thrown[n++ % 4] as number);
      let k = 0;
      const line = strollFrom(own.flow, own.car, 220, around, () => thrown[k++ % 4] as number);
      if (!line) throw new Error("no way");
      const wish = own.unit["strolls"](own.car, around, 12);
      const { goal, want } = along({ line, s: 0 }, own.car, 12);
      expect(wish).toEqual(steer(own.car, goal, want, noHands(), TICK, nothing));
      expect(own.taken.mock.calls).toEqual([[own.car, null]]);
      expect([own.unit.way?.line.long, n]).toEqual([line.long, k]);
      const { way } = own.unit;
      own.town.now += 9;
      own.unit["strolls"](own.car, around, 12);
      expect(own.unit.way === way).toBe(true);
    }
  });
  test("and when there is nowhere to go they stop, and look again a second later", () => {
    const own = roads(0, 0.8);
    own.unit["strolls"](own.car, null, 12);
    own.unit.way = null;
    expect(own.unit["strolls"](own.car, null, 12)).toEqual({ ...HANDS_OFF, brake: 1 });
    own.car.vx = 0.6;
    own.car.vy = 0;
    expect(own.unit["strolls"](own.car, null, 12)).toEqual({ ...HANDS_OFF, brake: 0 });
    own.town.now += 1.1;
    own.unit["strolls"](own.car, null, 12);
    expect(own.unit.way).not.toBeNull();
  });
  test("what is in their way is whatever stands there, but for the car they are after", () => {
    const own = wheel(0);
    own.taken.mockRestore();
    const other = own.parks("merrow", 12);
    const isThere = (who: Loose, theirs: Loose | null) => {
      const hit = (...[, , , but]: readonly unknown[]) =>
        (but as (who: object) => boolean)({ loose: who }) ? null : {};
      vi.spyOn(own.flow.crowd, "hit").mockImplementation(hit as never);
      return own.unit.taken(own.car, theirs)(HERE.x + 12, HERE.y);
    };
    expect([isThere(other, null), isThere(other, other), isThere(own.car, null)]).toEqual([
      ...[true, false, false],
    ]);
  });
});

describe("with their real hands", () => {
  /** Two patrols on the real roads: nothing of the wheel is made up. So what the hands remember from look to look counts here. */
  function rides() {
    const own = start();
    vi.mocked(Patrol.prototype.tick).mockRestore();
    vi.spyOn(own.police, "clear").mockReturnValue(true);
    const units = [own.patrol(-40), own.patrol(-60)] as const;
    const look = () => {
      own.town.now += TICK;
      for (const u of units) u.tick();
    };
    return { ...own, units, unit: units[0], car: units[0].car as Loose, look };
  }
  type Rides = ReturnType<typeof rides>;
  const FAR = on(300);
  const pursues = (own: Rides): void => {
    const who = own.player();
    own.police.accuse(who, 1);
    for (const u of own.units) u.chase(own.police.fileOf(who));
  };
  const called = (own: Rides): void => {
    for (const u of own.units) u.look(FAR);
  };
  const leaves = (own: Rides): void => void own.player();

  test.each([
    ["after somebody", pursues],
    ["over the road to a place", called],
    ["just away", leaves],
  ] as const)("a stuck car backs out after a second, each with its own hands: %s", (_, goes) => {
    const own = rides();
    goes(own);
    const backs = own.units.map(() => [] as boolean[]);
    for (let k = 0; k < 24; k++) {
      own.look();
      own.units.forEach(({ wish }, n) => void backs[n]?.push(wish.brake === 1 && wish.gas === 0));
    }
    for (const all of backs) {
      const first = all.indexOf(true);
      expect(first).toBeGreaterThanOrEqual(8);
      expect(first).toBeLessThanOrEqual(12);
      expect(all.slice(first, first + 12)).not.toContain(false);
    }
  });
  test("the second officer goes back to the right side, also when the driver is in it already", () => {
    const own = rides();
    own.unit.leaveCar();
    const [driver, second] = own.unit.officers;
    if (!driver?.w || !second?.w) throw new Error("nobody got out");
    own.flow.people.leave(driver.w);
    driver.w = null;
    const door = own.car.wide / 2 + 0.5;
    Object.assign(second.w, { x: own.car.x + 0.3, y: own.car.y + door + 4 });
    own.look();
    expect(second.w.dy).toBeCloseTo(-1, 6);
    Object.assign(second.w, { x: own.car.x + 5, y: own.car.y + door });
    own.look();
    expect(second.w.dx).toBeCloseTo(-1, 6);
  });
  test("they drive in the look in which the last one gets in, and do not wait for who lies there", () => {
    const own = rides();
    own.unit.leaveCar();
    own.unit.look(FAR);
    for (const w of own.unit.onStreet) Object.assign(w, { x: own.car.x, y: own.car.y });
    own.look();
    expect([own.unit.onStreet.length, own.unit.wish.gas]).toEqual([0, 1]);
    const down = rides();
    down.unit.leaveCar(1);
    down.unit.look(FAR);
    for (const w of down.unit.onStreet) w.state = "lie";
    down.look();
    expect(down.unit.wish.gas).toBe(1);
  });
});

describe("out of the window", () => {
  const leans = (
    name = "patrol",
    does: (own: Wheel & { file: File }) => void = () => {},
    body: Partial<Hero> = {},
  ) => {
    const own = wheel(-9, 1, 0, 0, name);
    const who = own.player(0, 0, {}, body);
    own.police.accuse(who, WAR);
    const file = own.police.fileOf(who);
    const fires = vi.spyOn(own.police, "fires").mockImplementation(() => {});
    const aims = vi.spyOn(own.police, "targetFor");
    vi.spyOn(own.police, "dice").mockReturnValue(0.5);
    own.unit.chase(file);
    does({ ...own, file });
    own.look();
    return { ...own, who, file, fires, aims };
  };
  test("whoever sits beside the driver shoots, and hits less often than on their feet", () => {
    const { fires, who, car, aims, unit, town } = leans();
    const gun = shooterFor("officer");
    const window = windowOf(car, Math.atan2(HERE.y - car.y, HERE.x - car.x));
    expect(aims.mock.calls).toEqual([[car, null, FROM_WINDOW]]);
    expect(fires.mock.calls).toEqual([
      [{ ...window, h: car.h }, who, SHAKY, "police", { own: car, gun }],
    ]);
    const before = town.now;
    town.now = before + gun.every * 1.4 - 0.15;
    unit.tick();
    expect(fires).toHaveBeenCalledTimes(1);
    town.now = before + gun.every * 1.4 + 0.01;
    unit.tick();
    expect(fires).toHaveBeenCalledTimes(2);
  });
  test("of the FBI an agent, of the army a rifle that reaches further", () => {
    const shoots = (name: string) => {
      const { fires, aims, car } = leans(name);
      const [, , , how, at] = fires.mock.calls[0] ?? [];
      expect(at?.own === car).toBe(true);
      return [how, (at?.gun as { arm: string } | undefined)?.arm, aims.mock.calls[0]?.[2]];
    };
    expect(shoots("patrol-fbi")).toEqual(["fbi", "pistol", 12]);
    expect(shoots("army-carrier")).toEqual(["army", "rifle", 14]);
  });
  test("nobody, when the driver is alone, or there is nobody to shoot at", () => {
    const does = (...how: Parameters<typeof leans>) => {
      const { aims, fires, police } = leans(...how);
      return [aims, fires, vi.mocked(police.dice)].map((spy) => spy.mock.calls.length);
    };
    expect(does("patrol", ({ unit }) => void unit.officers.pop())).toEqual([0, 0, 0]);
    // Also when the other one is still one of them, but lies on the street. Whoever of the two that is.
    for (const k of [0, 1]) {
      const down = ({ unit, someone }: Wheel) => {
        Object.assign(unit.officers[k] ?? {}, { w: someone(-12, 3, { state: "lie" }) });
      };
      expect(does("patrol", down)).toEqual([0, 0, 0]);
    }
    const calm = ({ file }: { file: File }) => void Object.assign(file, { heat: 1 });
    expect(does("patrol", calm)).toEqual([1, 0, 0]);
  });
  test("at the car that somebody sits in, and not at where they got in", () => {
    const own = leans("patrol", ({ town, parks }) => {
      const [who] = town.guests;
      if (who) who.hero.car = parks("merrow", 0, 7, 0);
    });
    const at = own.fires.mock.calls[0]?.[0];
    const { car } = own;
    const window = windowOf(car, Math.atan2(HERE.y + 7 - car.y, HERE.x - car.x));
    expect(at).toEqual({ ...window, h: car.h });
  });
});
