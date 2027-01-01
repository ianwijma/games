/**
 * Thrown over, in the air and down again: how far they fly, what they bounce off, and how much it hurts when they land. Everything here is
 * made up and stands on an empty floor. The body that you see: `features/ragdolls/rules-body.test.ts`. A jump from a station: `shore.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Box, STEP } from "../drive/car";
import { makeCity } from "../map/generate";
import { hash, unit } from "../map/num";
import { defaults } from "../map/settings";
import { painOf } from "../people/health";
import { CLASH, KEEPS } from "../traffic/pavement";
import { APART } from "./height";
import type { Kerb, Panel, Wall } from "./kerb";
import { HELMET } from "./safety";
import { BODY } from "./shove";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { Wish } from "./world";
import { LEAP } from "./world/climbing";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = {
  ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
};
const nothing = () => {};
const none = () => [];
const street = sameStreet(city, HERE);
const near = (n: number, digits = 9) => expect.closeTo(n, digits);
/** What a step in the air takes off how fast they go up. */
const PULL = 9.8 * STEP;

/** On an empty floor without an end, as high as `flat.z`. */
const start = () => {
  const own = street();
  const { me, hero, town } = own;
  Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0, v: 0, dx: 1, dy: 0 });
  me.was = { x: hero.x, y: hero.y };
  Object.assign(me.near, { walls: [], kerbs: [], carts: [], panels: [], rails: [] });
  vi.spyOn(me.near, "look").mockImplementation(nothing);
  for (const what of ["haulers", "tractors", "planes"] as const) {
    vi.spyOn(town, what).mockImplementation(none);
  }
  vi.spyOn(me as unknown as { openShops(): void }, "openShops").mockImplementation(nothing);
  vi.spyOn(me.fight, "step").mockImplementation(nothing);
  const flat = { z: 0, gx: 0, gy: 0 };
  const floor = vi.spyOn(town.floors, "at").mockImplementation(() => flat);
  const ground = vi.spyOn(town.ground, "at");
  ground.mockReturnValue({ water: false, grip: 1, drag: 0 } as never);
  const spies = {
    splash: vi.spyOn(town, "splash").mockImplementation(nothing),
    flash: vi.spyOn(town, "flash").mockImplementation(nothing),
    show: vi.spyOn(town, "show").mockImplementation(nothing),
    hurt: vi.spyOn(me, "hurt").mockImplementation(nothing),
    aches: vi.spyOn(me.belts, "aches").mockImplementation(nothing),
    smear: vi.spyOn(town.mess, "smear").mockImplementation(nothing),
    doll: vi.spyOn(town.systems.ragdolls, "of").mockReturnValue(null),
  };
  me.climbs.leapt = false;
  const move = () => me.move(HANDS);
  return { ...own, me, hero, town, flat, floor, ground, ...spies, move };
};
type Own = ReturnType<typeof start>;
const boxAt = (x: number, y: number, long = 4, wide = 2, dir = 0): Box => ({
  ...{ x, y, dir, long, wide },
  ...{ vx: 0, vy: 0, spin: 0, mass: 0 },
});

describe("what throws them", () => {
  test("a push: four fifths of it, and never faster than fourteen", () => {
    const { me, hero } = start();
    hero.flails = true;
    me.knock(3, 4);
    expect(hero).toMatchObject({ vx: near(2.4), vy: near(3.2), vz: 1.5, z: 0.05, down: 1.4 });
    expect(hero.flails).toBe(false);
    me.knock(30, 40);
    expect(hero).toMatchObject({ vx: near(0.6 * 14), vy: near(0.8 * 14), vz: 6 });
    me.knock(30, 40, 20);
    expect(hero).toMatchObject({ vx: near(12), vy: near(16) });
    me.knock(6, 8);
    expect(hero.vz).toBeCloseTo(3, 9);
  });

  test("a car: on its way, and aside to where they stood", () => {
    const thrown = (v: number, side: number, gently?: boolean) => {
      const own = start();
      own.me.fling(0.6, 0.8, v, side, gently);
      return own;
    };
    for (const [side, to] of [
      [0.4, 1],
      [-0.4, -1],
      [0, 1],
    ] as const) {
      const { me, hero, splash, flash, hurt } = thrown(8, side);
      // 5 + 8 * 0.75 = 11, of which 0.35 goes aside.
      const off = to * 11 * 0.35;
      const [x, y] = [0.6 * 11 - 0.8 * off, 0.8 * 11 + 0.6 * off];
      expect(hero).toMatchObject({ vx: near(x * 0.8), vy: near(y * 0.8), vz: near(2.5 + 2.4) });
      expect(splash.mock.calls).toEqual([[HERE.x, HERE.y, hero.vx, hero.vy, hero.h]]);
      expect(flash.mock.calls).toEqual([["shout", HERE.x, HERE.y]]);
      expect(hurt.mock.calls).toEqual([[painOf("hit", 8), "car"]]);
      expect([me.shake, me.thrown?.how]).toEqual([near(8 / 14), "car"]);
    }
    const gently = thrown(8, 1, true);
    expect([gently.hurt.mock.calls.length, gently.hero.down]).toEqual([0, 1.4]);
    // The fastest cars throw nobody further than that.
    const fast = thrown(40, 0);
    expect(Math.hypot(fast.hero.vx, fast.hero.vy)).toBeCloseTo(18, 9);
    expect([fast.hero.vz, fast.me.shake]).toEqual([6.5, 1]);
    fast.me.shake = 3;
    fast.me.fling(1, 0, 8, 0);
    expect(fast.me.shake).toBe(3);
    const { hero } = thrown(17, 0);
    expect(Math.hypot(hero.vx, hero.vy)).toBeCloseTo(17.75 * Math.hypot(1, 0.35) * 0.8, 9);
  });

  test("the bouncers of a casino, and one drink too many", () => {
    const { me, hero, flash, hurt } = start();
    me.flies(3, 4);
    expect(hero).toMatchObject({ vx: near(2.4), vy: near(3.2), down: 1.4 });
    expect([me.shake, me.thrown?.how]).toEqual([0.5, "casino"]);
    expect(hurt.mock.calls).toEqual([[8, "casino"]]);
    expect(flash.mock.calls).toEqual([["shout", HERE.x, HERE.y]]);
    me.shake = 0.9;
    me.flies(3, 4);
    expect(me.shake).toBe(0.9);
    for (const spy of [flash, hurt]) spy.mockClear();
    Object.assign(hero, { dx: 0.6, dy: -0.8 });
    me.topples();
    expect(hero).toMatchObject({ vx: near(0.6 * 3 * 0.8), vy: near(-0.8 * 3 * 0.8), down: 1.4 });
    expect(flash.mock.calls).toEqual([["shout", HERE.x, HERE.y]]);
    expect(hurt).not.toHaveBeenCalled();
  });
});

describe("in the air", () => {
  test("they go on as they went, and fall faster and faster", () => {
    const { hero, floor, flat, move } = start();
    flat.z = 2;
    Object.assign(hero, { h: 2, z: 3, vx: 4, vy: -3, vz: 1, v: 2 });
    floor.mockClear();
    move();
    const [x, y] = [HERE.x + 4 * STEP, HERE.y - 3 * STEP];
    expect(hero).toMatchObject({ x: near(x), y: near(y), h: 2, vx: 4, vy: -3 });
    expect([hero.z, hero.vz]).toEqual([near(3 + STEP), near(1 - PULL)]);
    expect(floor.mock.calls).toContainEqual([near(x), near(y), 5]);
  });

  test("closer to a roof, further from the street, and off the side of a house", () => {
    const { hero, floor, flat, move } = start();
    const falls = (z: number) => {
      flat.z = z;
      Object.assign(hero, { h: 2, z: 3, vz: 0, vx: 0, vy: 0 });
      move();
      return [hero.h, hero.z];
    };
    expect(falls(4)).toEqual([4, near(1)]);
    expect(falls(0)).toEqual([0, near(5)]);
    Object.assign(hero, { x: HERE.x, y: HERE.y, h: 2, z: 3, vz: 0, vx: 4, vy: -3 });
    floor.mockReturnValue(null);
    move();
    expect(hero).toMatchObject({ x: HERE.x, y: HERE.y, h: 2, vx: near(-1.2), vy: near(0.9) });
  });

  test("in a station the station says what they come over", () => {
    const { me, hero, flow, move } = start();
    const fly = vi.fn((..._: unknown[]) => 0.5 as number | null);
    const travels = {
      ...{
        now: { kind: "station" },
        fly,
        high: () => 1.5,
        hallsNear: none,
        level: null,
        hall: null,
      },
      onRails: false,
    };
    Object.assign(me, { travels });
    Object.assign(hero, { z: 2, vz: 0, vx: 4, vy: -3 });
    move();
    expect(fly.mock.calls).toEqual([[hero, near(4 * STEP), near(-3 * STEP)]]);
    expect(hero).toMatchObject({ z: near(1.5), h: 1.5, vx: 4, vy: -3, x: HERE.x });
    // As high as the floor where they are now.
    travels.high = ((x: number) => (x === HERE.x + 1 ? 4 : 1.5)) as never;
    fly.mockImplementation(() => {
      hero.x = HERE.x + 1;
      return 0.5;
    });
    move();
    expect(hero.h).toBe(4);
    Object.assign(hero, { x: HERE.x });
    // Never below that floor.
    fly.mockImplementation(() => 9);
    Object.assign(hero, { vz: 1 });
    move();
    expect(hero.z).toBeCloseTo(STEP, 9);
    // Against the wall of it.
    fly.mockImplementation(() => null);
    Object.assign(hero, { z: 2, vz: 0 });
    move();
    expect(hero).toMatchObject({ vx: near(-1.2), vy: near(0.9), z: 2 });
    expect(flow.city).toBe(city);
  });
});

describe("down again", () => {
  /** They come down with that speed, and are on the ground in this step. */
  const lands = (so: Partial<Own["hero"]>, more: (own: Own) => void = nothing) => {
    const own = start();
    Object.assign(own.hero, { z: 0.01, vz: -3, vx: 0, vy: 0, down: 1, ...so });
    more(own);
    own.move();
    return own;
  };

  test("it hurts by how fast they still go over the street", () => {
    const slides = lands({ vx: 6, vy: -8 });
    expect(slides.aches.mock.calls).toEqual([[near(painOf("land", 10))]]);
    expect(slides.hero.z).toBe(0);
    expect(slides.me.shake).toBeCloseTo(0.15 + painOf("land", 10) / 70, 9);
    expect(slides.splash).not.toHaveBeenCalled();
    // On their own feet they do not skid, and slowly it is nothing.
    expect(lands({ vx: 6, vy: -8, down: 0 }).aches).not.toHaveBeenCalled();
    const slow = lands({ vx: 3, vy: 2 });
    expect([slow.aches.mock.calls.length, slow.me.shake]).toEqual([0, 0]);
    expect(lands({ vx: 4.2 }).aches.mock.calls).toEqual([[near(painOf("land", 4.2))]]);
    const hard = lands({ vx: 30, vy: 40 });
    expect(hard.me.shake).toBe(0.7);
    const shaken = lands({ vx: 6, vy: -8 }, ({ me }) => Object.assign(me, { shake: 9 }));
    expect(shaken.me.shake).toBeGreaterThan(1);
  });

  test("and by how far they fell", () => {
    // In this step they still get a bit faster.
    const from = (vz: number, down = 0) => lands({ vz: vz + PULL, vx: 0.3, vy: 0.4, down });
    expect(from(-6.9).aches).not.toHaveBeenCalled();
    const { me, hero, splash, aches } = from(-9);
    expect(aches.mock.calls).toEqual([[near(painOf("fall", 9))]]);
    expect(hero.down).toBeCloseTo(1.2, 9);
    expect(splash.mock.calls).toEqual([[hero.x, hero.y, 0.3, 0.4, 0]]);
    expect(me.shake).toBeCloseTo(0.15 + painOf("fall", 9) / 70, 9);
    expect(from(-9, 3).hero.down).toBe(3);
    // Both, when they slide on as well.
    const both = lands({ vz: -9 + PULL, vx: 6, vy: -8, down: 1 });
    expect(both.aches.mock.calls).toEqual([[near(painOf("fall", 9) + painOf("land", 10))]]);
  });

  test("whoever jumped knew that it came", () => {
    const { me, aches } = lands({ vz: -9 + PULL, down: 0 }, (own) => {
      own.me.climbs.leapt = true;
    });
    expect(aches.mock.calls).toEqual([[near(painOf("fall", 9) * LEAP.hurts)]]);
    expect(me.climbs.leapt).toBe(false);
  });

  test("water catches them, but not in a station", () => {
    const wet = ({ ground }: Own) => {
      ground.mockReturnValue({ water: true, grip: 1, drag: 0 } as never);
    };
    const { me, aches, ground, hero } = lands({ vz: -9, vx: 6, vy: -8 }, (own) => {
      wet(own);
      own.me.climbs.leapt = true;
    });
    expect([aches.mock.calls.length, me.shake, me.climbs.leapt]).toEqual([0, 0, false]);
    expect(ground.mock.calls).toContainEqual([hero.x, hero.y, false, 0]);
    // Low under a bridge the water below counts.
    const low = lands({ vz: -9 }, (own) => {
      wet(own);
      own.flat.z = -APART - 0.5;
      own.hero.h = -APART - 0.5;
    });
    expect(low.ground.mock.calls).toContainEqual([low.hero.x, low.hero.y, true, -APART - 0.5]);
    const inside = lands({ vz: -9, vx: 6, vy: -8 }, (own) => {
      wet(own);
      const travels = { now: { kind: "station" }, fly: () => 0, high: () => 0, hallsNear: none };
      Object.assign(own.me, { travels });
    });
    // In there no fall is deep, but the floor is as hard as a street.
    expect(inside.aches.mock.calls).toEqual([[near(painOf("land", 10))]]);
    expect(inside.splash).not.toHaveBeenCalled();
  });

  test("a helmet does what it is for, and sometimes it breaks", () => {
    let [broken, whole] = [0, 0];
    for (let k = 0; k < 30; k++) {
      const x = HERE.x + k;
      const { me, hero, town, show } = lands({ x, vx: 6, vy: -8 }, (own) => {
        own.me.was = { x, y: HERE.y };
        own.me.helmet = true;
        // Some moment later than the first.
        own.town.now = 47.3 + k;
      });
      const at = [Math.round(town.now * 10), Math.round(hero.x * 10)] as const;
      const breaks = unit(hash(...at, 3, 61)) < HELMET.lost;
      expect(me.helmet, `${k}`).toBe(!breaks);
      const { y, h, vx, vy } = hero;
      // How they fly on is said before the street slows them down.
      const piece = { kind: "shatter", x: hero.x, y, h, made: "metal" };
      if (!breaks) expect(show).not.toHaveBeenCalled();
      else expect(show.mock.calls).toEqual([[{ ...piece, vx: near(6), vy: near(-8) }]]);
      expect(Math.hypot(vx, vy)).toBeLessThanOrEqual(10 + 1e-9);
      [broken, whole] = breaks ? [broken + 1, whole] : [broken, whole + 1];
    }
    expect([broken > 3, whole > 3]).toEqual([true, true]);
    // Without one there is nothing to break, and a small bump does nothing to it.
    const lost = start().me.belts.helmetsLost;
    for (let k = 0; k < 12; k++) {
      const bare = lands({ x: HERE.x + k, vx: 6, vy: -8 }, (own) => {
        own.me.was = { x: HERE.x + k, y: HERE.y };
      });
      expect([bare.me.belts.helmetsLost, bare.show.mock.calls.length]).toEqual([lost, 0]);
    }
    const soft = lands({ vx: 1 }, ({ me }) => Object.assign(me, { helmet: true }));
    expect(soft.me.helmet).toBe(true);
  });

  test("counts every helmet that broke", () => {
    let all = 0;
    for (let k = 0; k < 12; k++) {
      const { me } = lands({ x: HERE.x + k, vx: 6, vy: -8 }, (own) => {
        own.me.was = { x: HERE.x + k, y: HERE.y };
        own.me.helmet = true;
        own.me.belts.helmetsLost = k;
      });
      if (!me.helmet) all++;
      expect(me.belts.helmetsLost).toBe(me.helmet ? k : k + 1);
    }
    expect(all).toBeGreaterThan(0);
  });
});

describe("over the ground", () => {
  /** On the ground already, and sliding on. */
  const slides = (vx: number, vy: number, so: (own: Own) => void = nothing) => {
    const own = start();
    Object.assign(own.hero, { z: 0, vz: 0, vx, vy, down: 1, v: 3 });
    so(own);
    own.move();
    return own;
  };

  test("they slow down, leave a trail, and only then get up", () => {
    const { hero, smear, aches } = slides(3, 4);
    const next = 5 - 7 * STEP;
    expect(hero).toMatchObject({
      vx: near((3 * next) / 5),
      vy: near((4 * next) / 5),
      v: 0,
      down: 1,
    });
    expect(smear.mock.calls).toEqual([[hero.x, hero.y, hero.vx, hero.vy]]);
    expect(aches).not.toHaveBeenCalled();
    // Their ragdoll leaves a trail by itself, and slowly there is none. That of somebody else is no reason.
    const limp = (isMine: boolean) =>
      slides(3, 4, (own) => {
        own.doll.mockImplementation((who) =>
          (who === own.hero) === isMine ? ({} as never) : null,
        );
      }).smear.mock.calls.length;
    expect([limp(true), limp(false)]).toEqual([0, 1]);
    const [quick, slow] = [2.05, 1.95].map((v) => slides(v + 7 * STEP, 0).smear.mock.calls.length);
    expect([quick, slow]).toEqual([1, 0]);
    const last = slides(0, 6.9 * STEP);
    expect(last.hero).toMatchObject({ vx: 0, vy: 0, down: near(1 - STEP) });
    expect(slides(0, 0).hero.down).toBeCloseTo(1 - STEP, 9);
  });

  test("the ground can come up to them", () => {
    // Onto something higher than they fly now.
    const comes = (z: number, vz: number) => {
      const { hero, aches } = slides(6, 8, (own) => {
        Object.assign(own.hero, { z, vz });
        own.flat.z = 1.5;
      });
      expect(hero).toMatchObject({ h: 1.5, z: 0, vz: 0 });
      return aches.mock.calls.length;
    };
    // Who was on the ground already does not land once more.
    expect([comes(1, -1), comes(1, 0), comes(0, 0)]).toEqual([1, 1, 0]);
    // Straight down it hurts by how fast they fell.
    const { aches } = slides(0, 0, (own) => {
      Object.assign(own.hero, { z: 1, vz: -9 });
      own.flat.z = 1.5;
    });
    expect(aches.mock.calls).toEqual([[near(painOf("fall", 9))]]);
  });
});

describe("what they bounce off", () => {
  /** Against the side of a wall that looks to the west, with so much speed. */
  const bounces = (vx: number, so: (own: Own) => void = nothing, vy = 1) => {
    const own = start();
    Object.assign(own.hero, { z: 0.5, vz: 0, vx, vy, down: 1 });
    own.me.near.walls = [boxAt(HERE.x + 2.3, HERE.y) as Wall];
    so(own);
    own.move();
    return own;
  };
  const isBack = ({ hero }: Own) => hero.vx < 0;

  test("a wall gives half of it back, and that hurts", () => {
    const { me, hero, splash, flash, aches } = bounces(8);
    expect(hero.x).toBeCloseTo(HERE.x + 0.3 - BODY, 9);
    expect([hero.vx, hero.vy]).toEqual([near(8 - 1.45 * 8), 1]);
    expect(aches.mock.calls).toEqual([[near(painOf("wall", 8))]]);
    expect(splash.mock.calls).toEqual([[hero.x, hero.y, hero.vx, 1, 0]]);
    expect(flash.mock.calls).toEqual([["shout", hero.x, hero.y]]);
    expect(me.shake).toBeCloseTo(0.1 + 8 * 0.025, 9);
    // Not when they come up to it slowly, and never more than that.
    const quick = bounces(4.05);
    expect([quick.aches.mock.calls.length, quick.hero.vx]).toEqual([1, near(-0.45 * 4.05)]);
    expect(bounces(60).me.shake).toBe(0.8);
  });

  test("slowly it only stops them", () => {
    const slow = bounces(3.95);
    expect([slow.aches.mock.calls.length, slow.me.shake]).toEqual([0, 0]);
    expect(slow.hero.vx).toBeCloseTo(-0.45 * 3.95, 9);
    // On their way out of it already it takes nothing off that.
    for (const v of [-2, -0.7]) expect(bounces(v).hero.vx).toBe(v);
    // Who hardly moves lies there, also in a wall.
    const still = (v: number) => bounces(v, nothing, 0).hero.x - HERE.x;
    expect(still(0.45)).toBeCloseTo(0.45 * STEP, 9);
    expect(still(0.55)).toBeCloseTo(0.3 - BODY, 9);
  });

  test("a wall that stands askew throws them aside", () => {
    const { hero } = bounces(8, ({ me }) => {
      const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
      me.near.walls = [boxAt(HERE.x + c * 2.3, HERE.y + s * 2.3, 4, 9, 0.7) as Wall];
    });
    const [nx, ny] = [-Math.cos(0.7), -Math.sin(0.7)];
    const into = 8 * nx + 1 * ny;
    expect(hero.vx).toBeCloseTo(8 - 1.45 * into * nx, 6);
    expect(hero.vy).toBeCloseTo(1 - 1.45 * into * ny, 6);
  });

  test("over a car they fly when they are high enough, but never over a house", () => {
    const car = (z: number) => (own: Own) => {
      const { me, hero, seat } = own;
      me.near.walls = [];
      const loose = seat();
      Object.assign(loose, { x: HERE.x + loose.long / 2 + 0.3, y: HERE.y, dir: 0 });
      Object.assign(hero, { car: null, z });
    };
    expect([isBack(bounces(8, car(1.45))), isBack(bounces(8, car(1.55)))]).toEqual([true, false]);
    expect(isBack(bounces(8, ({ hero }) => Object.assign(hero, { z: 9 })))).toBe(true);
  });

  test("a fence as high as it is, and from no tunnel below it", () => {
    const fence = (h: number, z: number) => (own: Own) => {
      const panel = { ...boxAt(HERE.x + 2.3, HERE.y), key: "", kind: { high: 2 } };
      own.me.near.walls = [];
      own.me.near.panels = [panel as unknown as Panel];
      own.flat.z = h;
      Object.assign(own.hero, { h, z });
    };
    expect([isBack(bounces(8, fence(0, 1.95))), isBack(bounces(8, fence(0, 2.05)))]).toEqual([
      ...[true, false],
    ]);
    expect([isBack(bounces(8, fence(1, 0.95))), isBack(bounces(8, fence(1, 1.05)))]).toEqual([
      ...[true, false],
    ]);
    expect([isBack(bounces(8, fence(-0.95, 0.5))), isBack(bounces(8, fence(-1.05, 0.5)))]).toEqual([
      ...[true, false],
    ]);
  });

  test("a tree and a pole, on their own height", () => {
    const pole =
      (so: Partial<Kerb>, h = 0) =>
      (own: Own) => {
        const round = { x: HERE.x + 0.6, y: HERE.y, round: 0.4, what: "tree", h: 0 };
        own.me.near.walls = [];
        own.me.near.kerbs = [{ ...round, ...so } as Kerb];
        own.flat.z = h;
        own.hero.h = h;
      };
    const { hero } = bounces(8, pole({}), 0);
    expect(hero.x).toBeCloseTo(HERE.x + 0.6 - 0.4 - BODY, 9);
    // Past one that they do not touch they fly on, and it does not pull at them.
    const past = bounces(8, pole({ round: 0.1 }), 0).hero;
    expect([past.vx, past.x]).toEqual([8, near(HERE.x + 8 * STEP)]);
    expect(isBack(bounces(8, pole({ round: undefined })))).toBe(false);
    expect(isBack(bounces(8, pole({ h: APART - 0.1 })))).toBe(true);
    expect(isBack(bounces(8, pole({ h: APART + 0.1 })))).toBe(false);
    expect(isBack(bounces(8, pole({ h: 5 }, 5)))).toBe(true);
    // Askew they go off along it.
    const aside = bounces(8, pole({ x: HERE.x + 8 * STEP + 0.3, y: HERE.y + 0.4 }), 0).hero;
    const into = 8 * 0.6;
    expect([aside.vx, aside.vy]).toEqual([
      ...[near(8 - 1.45 * into * 0.6, 6), near(-1.45 * into * 0.8, 6)],
    ]);
    expect(aside.y).toBeCloseTo(HERE.y + 0.4 - 0.8 * (0.4 + BODY), 6);
    // Right in the middle of one there is no way out.
    const middle = bounces(8, pole({ x: HERE.x + 8 * STEP, y: HERE.y }), 0).hero;
    expect([middle.vx, middle.x]).toEqual([8, near(HERE.x + 8 * STEP)]);
  });

  test("somebody else goes down too, and takes some of the speed", () => {
    const meets = (v: number, so: (own: Own) => void = nothing) => {
      const own = start();
      Object.assign(own.hero, { z: 0.5, vz: 0, vx: v * 0.6, vy: v * 0.8, down: 1 });
      const [close, far] = [own.somebody(0), own.somebody(0)];
      const [x, y] = [HERE.x + v * 0.6 * STEP, HERE.y + v * 0.8 * STEP];
      Object.assign(close, { x: x + 0.85, y });
      Object.assign(far, { x, y: y + 0.95 });
      const down = vi.spyOn(own.town, "knockDown").mockReturnValue(true);
      const burns = vi.spyOn(own.town.mess, "burns").mockReturnValue(false);
      const ignite = vi.spyOn(own.town.mess, "ignite").mockImplementation(nothing);
      const all = { ...own, close, down, burns, ignite };
      so(all);
      own.move();
      return all;
    };
    const { me, hero, close, down, aches, ignite } = meets(10);
    expect(down.mock.calls).toEqual([[close, 6, 8, false]]);
    expect([hero.vx, hero.vy]).toEqual([near(6 * KEEPS), near(8 * KEEPS)]);
    expect(aches.mock.calls).toEqual([[near(painOf("body", 10))]]);
    expect(me.shake).toBeCloseTo(0.2, 9);
    expect(ignite).not.toHaveBeenCalled();
    expect(meets(CLASH - 0.1).down.mock.lastCall?.[3]).toBe(true);
    expect(meets(CLASH + 0.1).down.mock.lastCall?.[3]).toBe(false);
    expect(meets(50).me.shake).toBe(0.6);
    // Everybody in their way, one after the other, and each takes some of it.
    const both = meets(10, (own) => {
      const { x, y } = own.hero;
      Object.assign(own.somebody(0), { x, y: y + 0.4 });
    });
    const slower = [near(6 * KEEPS), near(8 * KEEPS), true];
    expect(both.down.mock.calls.map(([, ...how]) => how)).toEqual([[6, 8, false], slower]);
    expect(both.hero.vx).toBeCloseTo(6 * KEEPS ** 2, 9);
    // Slowly they roll past everybody, and high in the air over them.
    expect([meets(2.95).down.mock.calls.length, meets(3.05).down.mock.calls.length]).toEqual([
      0, 1,
    ]);
    const high = (h: number, z: number) => (own: { hero: Own["hero"]; flat: Own["flat"] }) => {
      own.flat.z = h;
      Object.assign(own.hero, { h, z });
    };
    const over = (h: number, z: number) => meets(10, high(h, z)).down.mock.calls.length;
    expect([over(0, 1.55), over(0, 1.65), over(1, 0.55), over(1, 0.65)]).toEqual([1, 0, 1, 0]);
    expect([over(-2, 0.45), over(-2, 0.35)]).toEqual([1, 0]);
  });

  test("who burns sets the other on fire, and who already lies there does nothing", () => {
    const own = start();
    Object.assign(own.hero, { z: 0.5, vz: 0, vx: 10, vy: 0, down: 1 });
    const other = own.somebody(0);
    Object.assign(other, { x: HERE.x + 10 * STEP + 0.5, y: HERE.y });
    const down = vi.spyOn(own.town, "knockDown").mockReturnValue(false);
    const burns = vi.spyOn(own.town.mess, "burns").mockReturnValue(true);
    const ignite = vi.spyOn(own.town.mess, "ignite").mockImplementation(nothing);
    own.move();
    expect([down.mock.calls.length, ignite.mock.calls.length]).toEqual([1, 0]);
    expect([own.hero.vx, own.aches.mock.calls.length]).toEqual([10, 0]);
    down.mockReturnValue(true);
    own.move();
    expect(ignite.mock.calls).toEqual([[other, 3]]);
    expect(burns).toHaveBeenLastCalledWith(own.hero);
  });
});

describe("where they lie", () => {
  const lies = (so: (own: Own) => void = nothing) => {
    const own = start();
    const rests = vi.spyOn(own.town.mess, "rests").mockImplementation(nothing);
    const gotUp = vi.spyOn(own.town.mess, "gotUp").mockImplementation(nothing);
    const pool = vi.spyOn(own.town.systems.ragdolls, "pool").mockReturnValue(null);
    Object.assign(own.hero, { down: 1, z: 0, vz: 0, vx: 0, vy: 0 });
    const all = { ...own, rests, gotUp, pool };
    so(all);
    own.move();
    return all;
  };

  test("there is some blood under them, and more when they cannot get up", () => {
    const { hero, rests, gotUp } = lies();
    expect(rests.mock.calls).toEqual([[hero, HERE.x, HERE.y, 0.4]]);
    expect(gotUp).not.toHaveBeenCalled();
    const badly = lies(({ me }) => Object.assign(me.vitals, { condition: "down", left: 20 }));
    expect(badly.rests.mock.lastCall?.[3]).toBeCloseTo(1, 9);
    // Under their head, when their ragdoll knows where that is.
    const own = start();
    vi.spyOn(own.town.systems.ragdolls, "pool").mockReturnValue({ x: 1, y: 2, size: 0.7 });
    const under = vi.spyOn(own.town.mess, "rests").mockImplementation(nothing);
    own.hero.down = 1;
    own.move();
    expect(under.mock.calls).toEqual([[own.hero, 1, 2, 0.7]]);
  });

  test("not in the air, while they slide on, in a car, a shop or a train", () => {
    const rests = (so: (own: Own) => void) => lies(so).rests.mock.calls.length;
    expect(rests(({ hero }) => Object.assign(hero, { z: 0.5 }))).toBe(0);
    expect(rests(({ hero }) => Object.assign(hero, { vx: 3 }))).toBe(0);
    expect(rests(({ hero }) => Object.assign(hero, { vy: 3 }))).toBe(0);
    const drives = (own: Own) => {
      own.seat();
      vi.spyOn(own.town.depths, "takes").mockReturnValue(true);
    };
    expect(rests(drives)).toBe(0);
    expect(rests(({ me }) => vi.spyOn(me, "aboard", "get").mockReturnValue(true))).toBe(0);
    const shop = ({ me }: Own) => {
      const place = { unit: {}, people: [], nerves: { blows: [] }, step: nothing };
      const more = { toRoom: () => ({ a: 1, b: 1 }), covers: () => false, holds: () => true };
      Object.assign(me, { inside: { ...place, ...more } });
      vi.spyOn(me, "peep").mockImplementation(nothing);
      vi.spyOn(me, "keepsOut").mockImplementation(nothing);
      vi.spyOn(me.security, "step").mockImplementation(nothing);
    };
    expect(rests(shop)).toBe(0);
  });

  test("on their feet again they leave it behind, and water puts out who burns", () => {
    const up = lies(({ hero }) => Object.assign(hero, { down: 0 }));
    expect([up.gotUp.mock.calls, up.rests.mock.calls.length]).toEqual([[[up.hero]], 0]);
    const fires = (water: boolean) => {
      const own = start();
      own.ground.mockReturnValue({ water, grip: 1, drag: 0 } as never);
      own.town.mess.fires.set(own.hero, own.town.now + 9);
      own.move();
      const is = own.town.mess.fires.has(own.hero);
      own.town.mess.fires.delete(own.hero);
      return is;
    };
    expect([fires(false), fires(true)]).toEqual([true, false]);
  });
});
