/**
 * Two cars that touch on a page, as `meet` and `felt` of `Mirror` have it: what moves by itself from then on, what goes up, and what is felt
 * when another page says so. How the two bounce is the town's, and here it is made up: then every number of it can be another one. Two whole
 * pages that drive into each other are in `ram.test.ts`.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { afloat } from "../drive/boat";
import { FLEET } from "../drive/vehicles";
import { withQuays } from "../map/quays";
import type { Loose } from "../play/loose";
import { Town } from "../play/town";
import { car, carLook, HERE, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const numberOf = (name: string) => FLEET.findIndex((v) => v.name === name);
const OWN = { x: 11, y: 12, dir: 700, vx: 13, vy: 14, spin: 1.5 };
const THEIRS = { x: 21, y: 22, dir: -700, vx: 3, vy: 4, spin: 0.25 };
/** 700 less a hundred times round. */
const TURNED = 71.681;

/** What the town makes of a blow: how hard it was, and how both move after it. */
interface Blow {
  hard?: number;
  own?: object;
  theirs?: object;
}
/** A page at 100 seconds with the cars 7, 8 and 9. They drive 7. Somebody else drives 8, and nobody is in 9. */
function open(vehicle = "cab") {
  const page = new Page("ann", city);
  const cars = [7, 8, 9].map((id) =>
    car(id, {
      driver: id === 8 ? 1 : null,
      look: carLook({ was: id, aboard: 0, mates: 0, vehicle: numberOf(vehicle) }),
    }),
  );
  page.hears(100, 100, packNear(quiet({ cars })).text, "", []);
  const { mirror, me, flow } = page;
  flow.advance(100, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  const [own, theirs, empty] = [7, 8, 9].map((id) => must(mirror.numbered(id))) as [
    ...[Loose, Loose, Loose],
  ];
  me.hero.car = own;
  mirror.wheel = own;
  mirror.now = 50;
  const knows = (c: Loose) => must(mirror.cars.get(c));
  const felt = vi.fn();
  /** These two touch, and the town says that it was like this. Gives what went up because of it. */
  const meets = (b: Loose, { hard = 5, own: a = {}, theirs: after = {} }: Blow = {}, by = own) => {
    Object.assign(by, OWN);
    Object.assign(b, THEIRS);
    const rule = vi.spyOn(Town.prototype, "meet").mockImplementation((first, second, hurt) => {
      expect([first === by, second === b]).toEqual([true, true]);
      Object.assign(first, a);
      Object.assign(second, after);
      if (hard > 0) hurt(hard, 1234);
    });
    const send = vi.spyOn(mirror, "send").mockClear();
    mirror.meet(by, b, felt);
    expect(rule).toHaveBeenCalledTimes(1);
    rule.mockRestore();
    return send.mock.calls.map(([r]) => r);
  };
  return { mirror, me, own, theirs, empty, knows, felt, meets };
}
const nothing = { dvx: 0, dvy: 0, dspin: 0, hard: 0 };
/** How much of it is thrown away from them: 5 metres per second faster, where it did 5. */
const FLIES = { vx: 7, vy: 7, spin: 0.75 };

describe("one that nobody drives", () => {
  test("goes up as it was before the blow, with where both were on this page", () => {
    const { empty, meets, felt, knows } = open();
    const sent = meets(empty, {
      own: { x: 99, vx: 99, dir: 9 },
      theirs: { x: 98, vx: 98, dir: 8 },
    });
    const [[what, ref, x, y, dir, vx, vy, spin, at, ox, oy, odir, ovx, ovy, ospin]] = sent as [
      never,
    ] as unknown as [(number | string)[]];
    expect([what, ref, x, y, vx, vy, spin]).toEqual(["hit", "c:9", 11, 12, 13, 14, 1.5]);
    expect([at, ox, oy, ovx, ovy, ospin]).toEqual([100, 21, 22, 3, 4, 0.25]);
    expect([dir, odir]).toEqual([expect.closeTo(TURNED, 3), expect.closeTo(-TURNED, 3)]);
    expect(sent).toHaveLength(1);
    // Whoever asked hears how hard it was, and how heavy the other one is.
    expect(felt.mock.calls).toEqual([[5, 1234]]);
    expect([knows(empty).own, knows(empty).pushed]).toEqual([100.45, 50]);
  });

  test("a push goes up once in a tenth of a second, and a real blow always", () => {
    const { mirror, empty, meets, knows } = open();
    expect(meets(empty, { hard: 2.99 })).toHaveLength(1);
    mirror.now = 50.09;
    knows(empty).own = 0;
    expect(meets(empty, { hard: 2.99 })).toHaveLength(0);
    // It moves by itself all the same, and what was not said does not begin a new tenth.
    expect([knows(empty).own, knows(empty).pushed]).toEqual([100.45, 50]);
    expect(meets(empty, { hard: 3 })).toHaveLength(1);
    mirror.now = 50.2;
    expect(meets(empty, { hard: 0.1 })).toHaveLength(1);
  });

  test("when they did not touch nothing happens, and neither when it is not their own car", () => {
    const { own, theirs, empty, meets, knows, felt } = open();
    const was = knows(empty).own;
    expect(meets(empty, { hard: 0 })).toEqual([]);
    expect(felt).not.toHaveBeenCalled();
    expect(meets(own, {}, empty)).toEqual([]);
    expect(meets(empty, {}, theirs)).toEqual([]);
    // The rule itself is played for everybody.
    expect(felt).toHaveBeenCalledTimes(2);
    expect([knows(empty).own, knows(own).pushed]).toEqual([was, -9]);
  });

  test("one that this page knows nothing of is for nobody", () => {
    const { mirror, empty, meets, felt } = open();
    mirror.cars.delete(empty);
    expect(meets(empty)).toEqual([]);
    expect(felt).toHaveBeenCalledTimes(1);
  });

  test("one that the blow itself takes away is not in a report: it has no name there any more", () => {
    // Of one that somebody drives only a push goes up, so this blow gives one: and when the car stays, it does.
    const stays = open();
    expect(stays.meets(stays.theirs, { theirs: FLIES })).toHaveLength(1);
    for (const who of ["empty", "theirs"] as const) {
      const own = open();
      const gone = own[who];
      own.felt.mockImplementation(() => own.mirror.remove(gone));
      expect.soft(own.meets(gone, { theirs: FLIES }), who).toEqual([]);
      expect([own.felt.mock.calls.length, own.mirror.cars.has(gone)]).toEqual([1, false]);
    }
  });

  test("each of two has its own tenth of a second", () => {
    const { theirs, empty, meets, knows } = open();
    knows(theirs).driver = null;
    expect(meets(empty, { hard: 1 })).toHaveLength(1);
    expect(meets(theirs, { hard: 1 })).toHaveLength(1);
    expect(meets(empty, { hard: 1 })).toHaveLength(0);
  });
});

describe("one that somebody else drives", () => {
  test("a real blow reels it for half a second, and goes up as what it did to them", () => {
    const { theirs, empty, meets, knows } = open();
    expect(meets(theirs, { hard: 3, theirs: FLIES })).toEqual([["ram", "c:8", 4, 3, 0.5, 3]]);
    const f = knows(theirs);
    expect([f.own, f.rammed, f.reeled, f.pushed]).toEqual([100.5, 50, 50, 50]);
    // What was said is not said again.
    expect(f.give).toEqual(nothing);
    expect(knows(empty).rammed).toBe(-9);
  });

  test("less than 3 waits, and everything until then comes together, with the hardest of it", () => {
    const { mirror, theirs, meets, knows } = open();
    const gives = [
      { hard: 2, theirs: { vx: 4, vy: 6, spin: 0.5 } },
      { hard: 1, theirs: { vx: 3.5, vy: 3, spin: 0 } },
    ];
    for (const blow of gives) expect(meets(theirs, blow)).toEqual([]);
    expect(knows(theirs).give).toEqual({ dvx: 1.5, dvy: 1, dspin: 0, hard: 2 });
    mirror.now = 50.01;
    expect(meets(theirs, { hard: 4, theirs: FLIES })).toEqual([["ram", "c:8", 5.5, 4, 0.5, 4]]);
  });

  test("from 1.5 on it counts as a blow, and a push below that does not", () => {
    const { theirs, meets, knows } = open();
    meets(theirs, { hard: 1.49 });
    expect(knows(theirs).rammed).toBe(-9);
    meets(theirs, { hard: 1.5 });
    expect(knows(theirs).rammed).toBe(50);
  });

  test("a heavy one that hardly changes its speed drives on, until it does", () => {
    const { theirs, meets, knows } = open();
    // It did 5. A third of that is 1.75.
    meets(theirs, { theirs: { vx: 3 + 1.75, vy: 4 } });
    expect(knows(theirs).own).not.toBe(100.5);
    expect(knows(theirs).reeled).toBe(50);
    meets(theirs, { theirs: { vx: 3 + 1.8, vy: 4 } });
    expect(knows(theirs).own).toBe(100.5);
  });

  test("as long as they touch it goes on reeling, for a second and a half and no longer", () => {
    const { mirror, theirs, meets, knows } = open();
    meets(theirs, { theirs: FLIES });
    const f = knows(theirs);
    for (const [now, shown] of [
      [50.4, 100.4],
      [51.49, 100.8],
    ] as const) {
      [mirror.now, mirror.shownAt] = [now, shown];
      // It hardly changes its speed now, and still keeps what it got.
      meets(theirs, { hard: 1 });
      expect(f.own).toBe(shown + 0.5);
      // From the first blow on.
      expect(f.reeled).toBe(50);
    }
    [mirror.now, mirror.shownAt] = [51.5, 101];
    meets(theirs, { hard: 1, theirs: FLIES });
    expect(f.own).toBe(101.3);
    // It was over, so the next one begins again.
    [mirror.now, mirror.shownAt] = [52, 101.3];
    meets(theirs, { theirs: FLIES });
    expect([f.own, f.reeled]).toEqual([101.8, 52]);
  });

  test("a blow that the other page told of only keeps them apart here", () => {
    const { mirror, own, theirs, meets, knows } = open();
    const f = knows(theirs);
    f.warned = 50 - 0.59;
    const after = { x: 31, y: 32, dir: 3, vx: 33, vy: 34, spin: 3.5 };
    f.told = 50;
    expect(meets(theirs, { own: after, theirs: FLIES })).toEqual([]);
    // Where it is now stays, and its speed is that of before.
    expect(own).toMatchObject({ x: 31, y: 32, dir: 3, vx: 13, vy: 14, spin: 1.5 });
    expect([f.rammed, f.give]).toEqual([-9, nothing]);
    // A push they do feel.
    meets(theirs, { hard: 1.49, own: after });
    expect(own).toMatchObject({ vx: 33, vy: 34, spin: 3.5 });
    // And after six tenths of a second it is a new one.
    mirror.now = 50.02;
    meets(theirs, { own: after });
    expect(own).toMatchObject({ vx: 33, vy: 34, spin: 3.5 });
    expect(f.rammed).toBe(50.02);
  });

  test("who is pushed says nothing of it, for eight tenths of a second. A real blow is always news", () => {
    const { mirror, theirs, meets, knows } = open();
    const f = knows(theirs);
    f.told = 50 - 0.79;
    expect(meets(theirs, { hard: 1.49, theirs: FLIES })).toEqual([]);
    expect(f.give).toEqual(nothing);
    expect(meets(theirs, { hard: 3, theirs: FLIES })).toHaveLength(1);
    mirror.now = 50.02;
    meets(theirs, { hard: 1.49, theirs: FLIES });
    expect(f.give).toEqual({ dvx: 4, dvy: 3, dspin: 0.5, hard: 1.49 });
  });
});

describe("another page says that they were hit", () => {
  const ram = (more: object = {}) => ({
    ...({ k: "ram", to: "ann", car: 8, dvx: 2, dvy: -3, dspin: 0.5, hard: 4 } as const),
    ...more,
  });

  test("their car gets what it did, and they feel how hard it was", () => {
    const { mirror, me, own, theirs, empty, knows } = open();
    Object.assign(own, OWN);
    const feels = vi.spyOn(me, "rammed").mockImplementation(() => {});
    Object.assign(knows(theirs).give, { dvx: 9, dvy: 9, dspin: 9, hard: 9 });
    mirror.felt(ram() as never);
    expect(own).toMatchObject({ x: 11, y: 12, vx: 15, vy: 11, spin: 2 });
    expect(feels.mock.calls).toEqual([[4]]);
    // What they had to say about it themselves does not count any more.
    expect(knows(theirs)).toMatchObject({ told: 50, warned: 50, give: nothing });
    expect(knows(empty)).toMatchObject({ told: -9, warned: -9 });
  });

  test("a piece of a long push is no blow that still has to come into sight", () => {
    const { mirror, theirs, knows } = open();
    mirror.felt(ram({ hard: 1.49 }) as never);
    expect(knows(theirs)).toMatchObject({ told: 50, warned: -9 });
    mirror.felt(ram({ hard: 1.5 }) as never);
    expect(knows(theirs).warned).toBe(50);
  });

  test("not when they felt it here already, in the last eight tenths of a second", () => {
    const { mirror, me, own, theirs, empty, knows } = open();
    Object.assign(own, OWN);
    const feels = vi.spyOn(me, "rammed").mockImplementation(() => {});
    knows(theirs).rammed = 50 - 0.79;
    mirror.felt(ram() as never);
    expect([own.vx, feels.mock.calls.length, knows(theirs).told]).toEqual([13, 0, -9]);
    // By another one they did.
    mirror.felt(ram({ car: 9 }) as never);
    expect([own.vx, knows(empty).told]).toEqual([15, 50]);
    mirror.now = 50.02;
    mirror.felt(ram() as never);
    expect([own.vx, knows(theirs).told]).toEqual([17, 50.02]);
  });

  test("not by a car that is not here, and not when they sit in none", () => {
    const { mirror, me, own, theirs, knows } = open();
    Object.assign(own, OWN);
    const feels = vi.spyOn(me, "rammed").mockImplementation(() => {});
    mirror.felt(ram({ car: 99 }) as never);
    me.hero.car = null;
    mirror.felt(ram() as never);
    mirror.me = null;
    mirror.felt(ram() as never);
    expect([own.vx, feels.mock.calls.length, knows(theirs).told]).toEqual([13, 0, -9]);
  });

  test("felt first, and then it comes into sight: once, and the other way round too", () => {
    const { mirror, me, own, theirs, meets } = open();
    const feels = vi.spyOn(me, "rammed").mockImplementation(() => {});
    mirror.felt(ram() as never);
    meets(theirs, { own: { vx: -5, vy: -5, spin: -1 } });
    expect(own).toMatchObject({ vx: 13, vy: 14, spin: 1.5 });
    const next = open();
    const late = vi.spyOn(next.me, "rammed").mockImplementation(() => {});
    next.meets(next.theirs, { own: { vx: -5, vy: -5, spin: -1 } });
    next.mirror.felt(ram() as never);
    expect(next.own).toMatchObject({ vx: -5, vy: -5, spin: -1 });
    expect([feels.mock.calls.length, late.mock.calls.length]).toEqual([1, 0]);
  });

  test("a boat slides by it as its weight says, and a lorry can turn over", () => {
    const { mirror, own, theirs } = open("bobber");
    // Nobody steered it yet, so it does not float by the waves either.
    own.float = undefined;
    mirror.felt(ram() as never);
    const float = afloat();
    Object.assign(own, { float });
    Object.assign(theirs, { mass: own.mass * 3 });
    mirror.felt(ram({ hard: 4 }) as never);
    expect(float.slips).toBeCloseTo(4 * 0.32 * 0.75, 6);
    // By a car on the quay it does not.
    float.slips = 0;
    Object.assign(theirs, { vehicle: FLEET[numberOf("cab")] });
    mirror.felt(ram({ hard: 4 }) as never);
    expect(float.slips).toBe(0);
    const land = open("goliard");
    Object.assign(land.own, { ...OWN, dir: 0, heft: null });
    land.mirror.felt(ram({ dvx: 0, dvy: 12 }) as never);
    expect(land.own.heft).not.toBeNull();
  });
});
