/**
 * Who becomes a ragdoll, on paper: when somebody gets one and loses it, what turns them, what they bump into, and where they bleed.
 * `rules.json` has how they lie in their first second, to a centimetre. One body by itself is in `rules-body.test.ts`, and two pages that see
 * the same one in `together.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { pinsIn } from "../../map/testpins";
import type { Friend } from "../../people/health";
import { EARTH_RAMP } from "../../play/height";
import type { Kerb } from "../../play/kerb";
import { SHOP_FLOOR } from "../../play/limp";
import type { Loose } from "../../play/loose";
import type { Rider } from "../../play/vessel";
import { type Cause, MOST_AWAKE } from "./rules";
import { BOX } from "./rules-body";
import { cm, paperStreet } from "./testdolls";

const pinned = pinsIn(new URL("./rules.json", import.meta.url));
type Street = ReturnType<typeof paperStreet>;
const SECOND = [1, 8, 20, 40, 60] as const;
const UP = "on their feet";

/** Somebody who lies there, asleep, as after a fall. */
function lying(s: Street, x: number, y: number) {
  const w = s.thrown(x, y, 0.5, 0);
  s.run(4);
  Object.assign(w, { x, y, state: "lie", vx: 0, vy: 0, vz: 0 });
  for (let k = 0; k < 600 && !s.dolls.of(w)?.asleep; k++) s.step();
  expect(s.dolls.of(w)?.asleep).toBe(true);
  s.blood.length = 0;
  return w;
}

describe("who is one", () => {
  test("whoever flies, until they are on their feet again", () => {
    const s = paperStreet();
    const w = s.walker(3, 0);
    s.run(2);
    expect(s.lies(w)).toBe(UP);
    Object.assign(w, { state: "fly", vx: 4, vz: 2 });
    s.step();
    expect(s.dolls.of(w)?.mode).toBe("limp");
    expect(s.dolls.awake).toBe(1);
    Object.assign(w, { state: "lie", vx: 0, vz: 0 });
    s.run(30);
    expect(s.dolls.of(w)?.mode).toBe("limp");
    w.state = "walk";
    s.step();
    expect(s.dolls.of(w)?.mode).toBe("rise");
    s.run(31);
    expect(s.dolls.of(w)?.mode).toBe("rise");
    s.run(2);
    expect(s.lies(w)).toBe(UP);
    expect(s.dolls.all.size).toBe(0);
  });

  test("not who lay there already when somebody came by, and not who is gone", () => {
    const s = paperStreet();
    const w = s.walker(3, 0, { state: "lie" });
    s.step();
    expect(s.lies(w)).toBe(UP);
    w.state = "fly";
    s.step();
    expect(s.dolls.of(w)).not.toBeNull();
    s.walkers.length = 0;
    s.step();
    expect(s.dolls.of(w)).toBeNull();
  });

  test("only as far as somebody can see an arm, from whoever is the closest", () => {
    const s = paperStreet();
    const [near, far] = [s.thrown(47.9, 0, 0, 0), s.thrown(0, 48.1, 0, 0)];
    s.step();
    expect([near, far].map((w) => s.dolls.of(w) !== null)).toEqual([true, false]);
    // Who has one keeps it.
    near.x = 60;
    s.step();
    expect(s.dolls.of(near)).not.toBeNull();
    s.guest(0, 60);
    s.step();
    expect(s.dolls.of(far)).not.toBeNull();
    s.guests.length = 0;
    const nobody = s.thrown(1, 0, 0, 0);
    s.step();
    expect(s.dolls.of(nobody)).toBeNull();
  });

  test("no more than may move at once, and who comes after that falls the simple way", () => {
    const s = paperStreet();
    const all = Array.from({ length: 30 }, (_, k) => s.thrown((k % 6) * 3, 3 * (k % 5), 1, 0));
    s.step();
    expect(all.filter((w) => s.dolls.of(w)).length).toBe(MOST_AWAKE);
    expect(s.dolls.awake).toBe(MOST_AWAKE);
    expect(all.findIndex((w) => !s.dolls.of(w))).toBe(MOST_AWAKE);
  });

  test("no more than sixty in all: whoever lies there longest makes room", () => {
    const s = paperStreet();
    const all = Array.from({ length: 60 }, (_, k) =>
      lying(s, ((k % 10) - 5) * 4, (Math.floor(k / 10) - 3) * 4),
    );
    expect(s.dolls.all.size).toBe(60);
    const last = s.thrown(1, 1, 3, 0);
    s.step();
    expect(s.dolls.of(last)).not.toBeNull();
    expect(s.dolls.all.size).toBe(60);
    // The first one lies there still, but the simple way: it only becomes one again when it is thrown.
    expect(all.map((w) => s.dolls.of(w) === null).indexOf(true)).toBe(0);
    expect(all.filter((w) => s.dolls.of(w) === null)).toHaveLength(1);
  });

  test("and never whoever still flies, though that one is the oldest", () => {
    const s = paperStreet();
    const flies = s.thrown(30, 20, 0, 0);
    s.step();
    const own = s.dolls.of(flies);
    const all = Array.from({ length: 59 }, (_, k) =>
      lying(s, ((k % 10) - 5) * 4, (Math.floor(k / 10) - 3) * 4),
    );
    expect(s.dolls.all.size).toBe(60);
    const last = s.thrown(1, 1, 3, 0);
    s.step();
    expect(s.dolls.of(last)).not.toBeNull();
    expect(own).not.toBeNull();
    expect(s.dolls.of(flies)).toBe(own);
    expect(all.map((w) => s.dolls.of(w) === null).indexOf(true)).toBe(0);
  });

  test("two never share the body that somebody gave back", () => {
    const s = paperStreet();
    s.thrown(0, 0, 3, 0);
    s.step();
    s.walkers.length = 0;
    s.step();
    const [a, b] = [s.thrown(3, 0, 3, 0), s.thrown(3, 5, 3, 0)];
    s.step();
    expect(s.dolls.of(a)).not.toBeNull();
    expect(s.dolls.of(b)).not.toBeNull();
    expect(s.dolls.of(a)).not.toBe(s.dolls.of(b));
  });

  test("whoever plays: off their feet, and not off a kerb, in a car, in the water or on a train", () => {
    const s = paperStreet();
    const { me } = s;
    const { hero } = me;
    const was = { ...hero };
    const isOne = (more: object, own: object = {}) => {
      Object.assign(hero, was, more);
      Object.assign(me, { away: false, company: null }, own);
      s.step();
      const one = s.dolls.of(hero) !== null;
      Object.assign(hero, was);
      Object.assign(me, { away: true, company: null });
      s.step();
      expect(s.dolls.all.size).toBe(0);
      return one;
    };
    const flies = { down: 1.4, z: 0.3, vz: 2, vx: 5 };
    expect(isOne(flies)).toBe(true);
    expect(isOne({ down: 1, vx: 0.5 })).toBe(true);
    expect([{ vz: 0.5 }, { z: 0.5 }].map((o) => isOne({ down: 1, ...o }))).toEqual([true, true]);
    // They lay there already: nobody saw them fall.
    expect(isOne({ down: 1, vx: 0.3 })).toBe(false);
    expect([1.1, 1.3].map((z) => isOne({ z }))).toEqual([false, true]);
    const car = {} as Loose;
    expect(
      [{ car }, { rides: car }, { swims: true }].map((o) => isOne({ ...flies, ...o })),
    ).toEqual([false, false, false]);
    expect(isOne(flies, { away: true })).toBe(false);
    expect(isOne(flies, { away: true, company: s.shop(-4, -3).inside })).toBe(true);
    // They get up as everybody does.
    Object.assign(me, { away: false });
    Object.assign(hero, flies);
    s.step();
    expect(s.dolls.of(hero)?.mode).toBe("limp");
    Object.assign(hero, was);
    s.step();
    expect(s.dolls.of(hero)?.mode).toBe("rise");
  });

  test("a friend, by how the others say that they are", () => {
    const s = paperStreet();
    const friend = (state: string, more: Partial<Friend> = {}) => {
      const f = { ...{ id: "bo", name: "Bo", x: 4, y: 1, h: 0, shop: 0, state }, ...more };
      s.me.friends = [f];
      s.step();
      return f;
    };
    const isOne = (f: object) => s.dolls.of(f)?.mode ?? null;
    expect(["fly", "flail", "lie", "down", "walk"].map((state) => isOne(friend(state)))).toEqual([
      ...["limp", "limp"],
      ...[null, null, null],
    ]);
    for (const state of ["stand", "walk", "run", "inside", "station"]) {
      const f = friend("fly", { vx: 3, vy: 1, dir: 0.5 });
      f.state = "lie";
      s.step();
      expect(isOne(f)).toBe("limp");
      f.state = state;
      s.step();
      expect(isOne(f), state).toBe("rise");
    }
    // In a car or in the water they are drawn another way at once.
    const f = friend("fly");
    f.state = "drive";
    s.step();
    expect(isOne(f)).toBeNull();
    // In another shop nobody sees them.
    expect(isOne(friend("fly", { shop: 200_000 }))).toBeNull();
    s.me.company = s.shop(2, -2).inside;
    const inside = friend("lie", { shop: 200_000, h: 3 });
    expect(isOne(inside)).toBe("limp");
    expect(s.dolls.all.get(inside)?.inside).toBe(s.me.company);
    expect(s.dolls.of(inside)?.floor.z).toBe(SHOP_FLOOR);
    // Up on something flat.
    const top = { x: 0, y: 0, dx: 1, dy: 0, a0: -9, a1: 9, z0: 3, z1: 3, half: 9 };
    s.floors.ramps.push(top);
    const outside = friend("fly", { h: 3 });
    expect(s.dolls.of(outside)?.floor.z).toBe(3);
    expect(s.dolls.all.get(outside)?.inside).toBeNull();
    // Who lies there is not thrown up, however fast they still slide.
    const slides = friend("down", { shop: 200_000, vx: 9 });
    expect(s.dolls.of(slides)?.vz ?? 9).toBeLessThan(0.7);
    expect(s.dolls.of(friend("down", { shop: 200_000 }))).not.toBeNull();
    // The floor of a station is as high as they say it is.
    s.me.company = s.shop(2, -2, 0, 1001).inside;
    expect(s.dolls.of(friend("lie", { shop: 1001, h: -5 }))?.floor.z).toBe(-5);
  });
});

describe("how they fall, in the first second", () => {
  const CAUSES: readonly Cause[] = ["car", "blow", "swing", "shot", "blast"];
  test.each(CAUSES)("by a %s", (cause) => {
    const s = paperStreet();
    // Not straight, or nobody sees which side is which.
    const w = s.thrown(3, -2, 6, -2.5, { dx: 0.6, dy: -0.8, hurt: cause === "shot" });
    s.dolls.because(w, cause);
    pinned(`by a ${cause}`, [...s.film(w, ...SECOND), ...s.blood.map((b) => b.join(" "))]);
  });

  test("nobody said why: slow is a blow, and fast is a car", () => {
    const first = (v: number, cause?: Cause) => {
      const s = paperStreet();
      const w = s.thrown(3, 0, v, 0);
      if (cause) s.dolls.because(w, cause);
      return s.film(w, 1, 12);
    };
    expect(first(4.9)).toEqual(first(4.9, "blow"));
    expect(first(5)).toEqual(first(5, "car"));
    expect(first(4.9)).not.toEqual(first(4.9, "car"));
  });

  test("what somebody said counts once, and not for long", () => {
    const later = (steps: number) => {
      const s = paperStreet();
      const w = s.walker(3, 0);
      s.dolls.because(w, "car");
      s.run(steps);
      Object.assign(w, { state: "fly", vx: 2 });
      return s.film(w, 1, 10);
    };
    expect(later(38)).toEqual(later(0));
    expect(later(39)).not.toEqual(later(0));
    const among = (others: number, cause: Cause = "car") => {
      const s = paperStreet();
      const w = s.walker(3, 0);
      s.dolls.because(w, cause);
      for (let k = 0; k < others; k++) s.dolls.because({}, "car");
      Object.assign(w, { state: "fly", vx: 2 });
      return s.film(w, 1, 10);
    };
    // After sixty others nobody remembers it, and then this slow it was a blow.
    expect(among(60)).toEqual(later(0));
    expect(among(61)).toEqual(among(0, "blow"));
  });

  test("thrown while they flinch, they go on from how they are", () => {
    const s = paperStreet();
    const w = s.walker(3, 1);
    s.dolls.flinch(w, 3, 1, 0, 1, 0, 5, 2);
    s.run(8);
    Object.assign(w, { state: "fly", vx: 4, vy: -1, vz: 2 });
    pinned("thrown while they flinch", s.film(w, 1, 10));
  });

  test("who stands still when something throws them falls on their back", () => {
    const s = paperStreet();
    pinned("straight up", s.film(s.thrown(2, 1, 0, 0, { dx: 0, dy: 1 }), ...SECOND));
  });

  test("hit again while they get up, they start from their feet", () => {
    const s = paperStreet();
    const w = lying(s, 2, 1);
    w.state = "walk";
    s.run(10);
    Object.assign(w, { state: "fly", vx: 3, vy: 1, vz: 2, low: 0.4 });
    pinned("hit again", s.film(w, 1, 10, 30));
  });

  test("who lies still and is thrown again wakes up", () => {
    const s = paperStreet();
    const w = lying(s, 2, 1);
    Object.assign(w, { state: "fly", vx: 3 });
    s.step();
    expect(s.dolls.of(w)).toMatchObject({ mode: "limp", asleep: false });
  });

  test("two in one step do not fall the same way", () => {
    const s = paperStreet();
    const [a, b] = [s.thrown(3, 0, 4, 0), s.thrown(3, 9, 4, 0)];
    const films = [1, 2, 3].map(() => {
      s.run(10);
      return [s.lies(a), s.lies(b)];
    });
    pinned("two in one step", films.flat());
  });

  test("a shot and a fist hit one side, and not always the same", () => {
    const s = paperStreet();
    const shot = Array.from({ length: 5 }, (_, k) => s.thrown(4, k * 4, 3, 0));
    for (const w of shot) s.dolls.because(w, "shot");
    const hit = Array.from({ length: 5 }, (_, k) => s.walker(-4, k * 4));
    for (const w of hit) s.dolls.flinch(w, w.x, w.y, 0, 1, 0, 3, 0);
    s.run(4);
    pinned(
      "which side",
      [...shot, ...hit].map((w) => s.lies(w)),
    );
  });

  test("a very fast car turns them no more than so much, and who is hit again and again bleeds no more than all", () => {
    const s = paperStreet();
    const w = s.thrown(0, 0, 24, 4, { hurt: true });
    s.dolls.because(w, "car");
    pinned("a very fast car", s.film(w, 1, 6, 12));
    expect(s.dolls.all.get(w)?.open).toBeCloseTo(0.9, 8);
    w.state = "walk";
    s.step();
    w.state = "fly";
    s.step();
    expect(s.dolls.all.get(w)?.open).toBe(1);
  });

  test("what threw them the first time does not count for the second", () => {
    const again = (...said: Cause[]) => {
      const s = paperStreet();
      // Long after the beginning, or nobody sees that only the last moments count.
      s.run(50);
      const w = s.walker(3, 0);
      s.dolls.because(w, "car");
      Object.assign(w, { state: "fly", vx: 2 });
      const first = s.film(w, 5);
      w.state = "walk";
      s.run(5);
      for (const cause of said) s.dolls.because(w, cause);
      w.state = "fly";
      return { first, second: s.film(w, 1, 10) };
    };
    expect(again()).toEqual(again("blow"));
    expect(again().second).not.toEqual(again("car").second);
    const s = paperStreet();
    s.run(50);
    expect(again().first).not.toEqual(s.film(s.thrown(3, 0, 2, 0, { vz: 0 }), 5));
  });

  test("a long way down costs a lot of blood", () => {
    const s = paperStreet();
    // The floor they were on is far above what is below them now.
    const w = s.thrown(2, -1, 2, 1, { low: 5, vz: 0 });
    pinned("a long way down", [...s.film(w, 1, 40, 62, 75), ...s.blood.map((b) => b.join(" "))]);
    expect(s.blood.some(([what]) => what === "spray")).toBe(true);
  });

  test("a body that was of somebody else has nothing of them left", () => {
    const second = (isNew: boolean) => {
      const s = paperStreet();
      s.wall(3, 0, 1, 8);
      const first = s.thrown(0, 0, 12, 0);
      s.run(25);
      const old = s.dolls.of(first);
      s.walkers.length = 0;
      s.step();
      if (isNew) Object.assign(s.dolls, { spare: [] });
      const w = s.thrown(-9, 2, 4, 1);
      const film = s.film(w, ...SECOND);
      expect(s.dolls.of(w) === old).toBe(!isNew);
      return { film, open: s.dolls.all.get(w)?.open };
    };
    expect(second(false)).toEqual(second(true));
  });

  test("nor who only flinches with such a body, right where the other one hit a wall", () => {
    const second = (isNew: boolean) => {
      const s = paperStreet();
      s.wall(3, 0, 1, 8);
      const first = s.thrown(0, 0, 12, 0);
      s.run(14);
      expect(s.dolls.of(first)).toMatchObject({ count: 1, root: { moves: true } });
      s.walkers.length = 0;
      s.step();
      if (isNew) Object.assign(s.dolls, { spare: [] });
      const w = s.walker(2.4, 0);
      s.dolls.flinch(w, 2.4, 0, 0, 1, 0, 3, 0);
      expect(s.dolls.of(w)?.root.moves).toBe(false);
      return s.film(w, 1, 6, 12);
    };
    expect(second(false)).toEqual(second(true));
  });

  test("nor lies anybody in a shop as crooked as the ramp that the other one lay on", () => {
    const s = paperStreet();
    s.floors.ramps.push({ x: 0, y: 0, dx: 0.6, dy: 0.8, ...EARTH_RAMP, half: 9 });
    const two = [s.thrown(0, 0, 1, 0), s.thrown(1, -1, 1, 0)];
    s.run(3);
    for (const w of two) expect(s.dolls.of(w)?.floor.gx).toBeGreaterThan(0.1);
    s.walkers.length = 0;
    s.step();
    const { inside, person } = s.shop(10, 10);
    s.me.company = inside;
    const [falls, flinches] = [person(2, 2, { down: 1, va: 3 }), person(5, 2)];
    s.dolls.flinch(flinches, 15, 12, SHOP_FLOOR, 1, 0, 3, 0, inside);
    s.step();
    for (const p of [falls, flinches]) {
      expect(s.dolls.of(p)?.floor).toEqual({ z: SHOP_FLOOR, gx: 0, gy: 0 });
    }
  });

  test("whoever plays, and in a shop a bit higher", () => {
    const s = paperStreet();
    Object.assign(s.me.hero, { down: 1.4, vx: 3, vy: -1, vz: 1, h: 0.2, dx: 0, dy: -1 });
    pinned("whoever plays", s.film(s.me.hero, 1, 10, 30));
    const own = paperStreet();
    own.me.company = own.shop(-4, -3).inside;
    Object.assign(own.me.hero, { down: 1.4, vx: 1, h: 0.2 });
    own.step();
    expect(own.dolls.of(own.me.hero)?.floor.z).toBeCloseTo(0.2 + SHOP_FLOOR, 8);
  });

  test("a friend goes where their last news says", () => {
    const s = paperStreet();
    const own = { x: 4, y: 1, h: 0.1, shop: 0, state: "flail", dir: -0.7, vx: 4, vy: -2 };
    s.me.friends = [{ id: "bo", name: "Bo", ...own }];
    pinned("a friend", s.film(s.me.friends[0] as Friend, 1, 10, 30));
  });
});

describe("a blow that leaves them standing", () => {
  test("goes through them for half a second", () => {
    const s = paperStreet();
    const w = s.walker(3, 1);
    s.dolls.flinch(w, 3, 1, 0.3, 0.6, -0.8, 3, 2);
    const all = [s.lies(w), ...s.film(w, 1, 6, 15, 28)];
    pinned("a flinch", all);
    s.run(3);
    expect(s.lies(w)).toBe(UP);
  });

  test("a harder one goes further, up to a point, and without a direction it does nothing strange", () => {
    const later = (vx: number) => {
      const s = paperStreet();
      const w = s.walker(0, 0);
      s.dolls.flinch(w, 0, 0, 0, 1, 0, vx, 0);
      return s.film(w, 4);
    };
    expect(later(2)).not.toEqual(later(5));
    expect(later(7)).toEqual(later(70));
    expect(later(0)[0]).toMatch(/^flinch/);
  });

  test("a second one comes on top of it, and who lies there does not flinch", () => {
    const s = paperStreet();
    const w = s.walker(3, 1);
    s.dolls.flinch(w, 3, 1, 0, 1, 0, 3, 0);
    s.run(20);
    // Where they are is only asked the first time.
    s.dolls.flinch(w, 9, 9, 9, 0, 1, 3, 0);
    s.run(20);
    expect(s.dolls.of(w)).toMatchObject({ mode: "flinch", root: { x: 3, y: 1 }, floor: { z: 0 } });
    expect(s.dolls.all.get(w)?.open).toBeCloseTo(0.24, 8);
    w.state = "fly";
    s.step();
    expect(s.dolls.of(w)?.mode).toBe("limp");
    const open = s.dolls.all.get(w)?.open;
    s.dolls.flinch(w, 3, 1, 0, 1, 0, 3, 0);
    expect(s.dolls.of(w)?.mode).toBe("limp");
    expect(s.dolls.all.get(w)?.open).toBe(open);
  });

  test("in a shop it says where, and when too many move there is none", () => {
    const s = paperStreet();
    const { inside, person } = s.shop(0, 0);
    const p = person(2, 2);
    s.dolls.flinch(p, 2, 2, 0, 1, 0, 3, 0, inside);
    expect(s.dolls.all.get(p)?.inside).toBe(inside);
    for (let k = 0; k < 30; k++) s.dolls.flinch({}, 5, 5, 0, 1, 0, 3, 0);
    expect(s.dolls.all.size).toBe(MOST_AWAKE);
  });
});

describe("what stands in their way", () => {
  /** Thrown to the east, with something in the way. */
  const into = (put: (s: Street) => void) => {
    const s = paperStreet();
    put(s);
    const w = s.thrown(0, 0.3, 11, 0);
    s.dolls.because(w, "car");
    // After that the town has them on the other side: nothing stops them there.
    const all = s.film(w, 12, 20, 30);
    return { s, all: [...all, ...s.blood.map((b) => b.join(" "))] };
  };
  const tree = (more: Partial<Kerb> = {}) =>
    ({ key: "t", what: "tree", x: 3, y: 0.3, dx: 1, dy: 0, h: 0, round: 0.35, ...more }) as Kerb;

  test("a wall: blood on it, and on the street before it", () => {
    const { all, s } = into((o) => o.wall(3.5, 0, 1, 8, 0.2));
    pinned("a wall", all);
    expect(s.blood.some(([what]) => what === "smack")).toBe(true);
  });

  test("a wall on a deck, as fast as anybody goes: how high the blood is counts from that floor", () => {
    const s = paperStreet();
    s.wall(6, 0, 1, 8);
    s.floors.ramps.push({ x: 0, y: 0, dx: 1, dy: 0, a0: -9, a1: 9, z0: 2, z1: 2, half: 9 });
    // In the very first moments of a game no wall counts.
    s.run(20);
    const w = s.thrown(0, 0, 28, 0, { low: 2 });
    pinned("a wall on a deck", [...s.film(w, 8, 14), ...s.blood.map((b) => b.join(" "))]);
    expect(s.blood.some(([what]) => what === "smack")).toBe(true);
  });

  test("a tree and a parked car: drops, and nothing stays on them", () => {
    const against = {
      "a tree": into((o) => o.me.near.kerbs.push(tree())),
      // Not at 3 metres: then a hand lies against it at exactly half a centimetre, and the last digit of a sine says to which side that goes.
      "a parked car": into((o) =>
        o.me.near.kerbs.push(tree({ what: "car", x: 3.003, dx: 0, dy: 1 })),
      ),
    };
    for (const [name, { all, s }] of Object.entries(against)) {
      pinned(name, all);
      expect(s.blood.some(([what]) => what === "smack")).toBe(false);
      expect(s.blood.some(([what]) => what === "spray")).toBe(true);
    }
  });

  test("they look round every fifth step, and a car drives on in between", () => {
    const looks = (first: number) => {
      const s = paperStreet();
      // Each has a turn of its own.
      for (let k = 0; k < first; k++) s.thrown(20, k * 3, 0, 0);
      const w = s.thrown(0, 0, 0, 0);
      // Something else first, so the car is not the first thing in their list.
      s.me.near.kerbs.push(tree({ what: "car", x: 0, y: 2 }));
      const c = s.car(-3, -2, 6, 3);
      // How far it is from where they think it is. It brakes, and they only know that at their next look.
      const off: number[][] = [];
      s.run(12, () => {
        const boxes = s.dolls.of(w)?.boxes;
        off.push([cm((boxes?.[BOX] ?? 0) - c.x), cm((boxes?.[BOX + 1] ?? 0) - c.y)]);
        if (off.length === 2) Object.assign(c, { vx: 0, vy: 0 });
      });
      return off;
    };
    pinned("looking round", [0, 1, 3].map(looks));
  });

  test("whom it is far from gets there first: a car that drives goes through them, and one that stands does not", () => {
    const counts = (away: number, v: number) => {
      const s = paperStreet();
      // Not in the corner of the map, where every spot is close to nothing.
      const w = lying(s, 30, -20);
      s.car(31, -20, v, 0);
      w.x += away;
      s.dolls.of(w)?.wake();
      s.step();
      let most = 0;
      s.run(5, () => {
        most = Math.max(most, s.dolls.of(w)?.count ?? 0);
      });
      return most;
    };
    expect([counts(0, 1.2), counts(3, 1.2), counts(3, 0.5)]).toEqual([1, 0, 1]);
  });

  test("they look further ahead the faster they go", () => {
    const sees = (v: number, far: number) => {
      const s = paperStreet();
      // Their middle is a bit further by then.
      s.wall(far + 0.5 + v * STEP, 0, 1, 8);
      const w = s.thrown(0, 0, v, 0);
      s.step();
      return s.dolls.of(w)?.count;
    };
    expect([sees(0, 1.2), sees(0, 1.5)]).toEqual([1, 0]);
    expect([sees(12, 2.1), sees(12, 2.5)]).toEqual([1, 0]);
  });

  test("never more than ten things", () => {
    const s = paperStreet();
    for (let k = 0; k < 14; k++) s.me.near.kerbs.push(tree({ x: 0.5, y: k / 20 }));
    const w = s.thrown(0, 0, 0, 0);
    s.step();
    expect(s.dolls.of(w)?.count).toBe(10);
  });

  test("the floor below them: up on a ramp, and the side of a drain is too steep to lie on", () => {
    const s = paperStreet();
    s.floors.ramps.push({ x: 4, y: 0, dx: 1, dy: 0, ...EARTH_RAMP });
    const w = s.thrown(0, 0, 3, 0);
    s.step();
    const { a0, a1, z0, z1 } = EARTH_RAMP;
    const rise = (z1 - z0) / (a1 - a0);
    expect(s.dolls.of(w)?.floor.gx).toBeCloseTo(rise, 8);
    expect(s.dolls.of(w)?.floor.z).toBeCloseTo(
      z0 + (s.dolls.of(w)?.x as number) * rise - (4 + a0) * rise,
      1,
    );
    /** As steep as that, and right below them. */
    const on = (steep: number) => {
      const { x = 0, y = 0 } = s.dolls.of(w) ?? {};
      const ends = { a0: -5, a1: 5, z0: 0.1 - 5 * steep, z1: 0.1 + 5 * steep, half: 9 };
      s.floors.ramps[0] = { x, y, dx: 0.6, dy: -0.8, ...ends };
      s.step();
      const { gx, gy } = s.dolls.of(w)?.floor ?? {};
      return [gx, gy].map((n) => cm(n ?? 9));
    };
    expect(on(1.1)).toEqual([0.66, -0.88]);
    expect(on(1.3)).toEqual([0, 0]);
    // Something flat that they are just above, though it lies far above the floor they came from.
    const own = paperStreet();
    const flies = own.thrown(0, 0, 0, 0);
    own.step();
    expect(own.dolls.of(flies)?.floor.z).toBe(0);
    own.floors.ramps.push({ x: 0, y: 0, dx: 1, dy: 0, a0: -9, a1: 9, z0: 1.3, z1: 1.3, half: 9 });
    own.step();
    expect(own.dolls.of(flies)?.floor.z).toBe(1.3);
  });
});

describe("on each other, over them and under them", () => {
  test("two that land on one spot lie over one another, and not when a wall of a shop is in between", () => {
    const heap = (isApart: boolean) => {
      const s = paperStreet();
      const a = s.thrown(0, 0, 0.4, 0);
      s.run(20);
      const b = s.thrown(0.1, 0.1, 0.3, 0.1);
      if (isApart) {
        s.me.company = s.shop(-4, -3).inside;
        s.me.officers.push(b);
      }
      for (const w of [a, b]) Object.assign(w, { state: "lie", vx: 0, vy: 0 });
      b.state = "fly";
      s.step();
      b.state = "lie";
      return { s, a, b, film: [...s.film(b, 10, 25, 40), s.lies(a)] };
    };
    const [both, apart] = [heap(false), heap(true)];
    pinned("on each other", both.film);
    expect(both.film).not.toEqual(apart.film);
    expect(apart.s.dolls.all.get(apart.b)?.inside).toBe(apart.s.me.company);
  });

  test("who lay on somebody falls down when that one is taken away, or gets up", () => {
    for (const leaves of [true, false]) {
      const s = paperStreet();
      const [low, high, beside] = [lying(s, 0, 0), lying(s, 5, 0), lying(s, 10, 0)];
      const [a, b] = [s.dolls.of(low), s.dolls.of(high)];
      if (!a || !b) throw new Error("No ragdolls");
      // As somebody who fell asleep on them, so they know where the other one lay.
      Object.assign(b, { on: a, bed: { x: a.x, y: a.y, z: a.z } });
      s.step();
      expect(b.asleep).toBe(true);
      if (leaves) s.walkers.splice(s.walkers.indexOf(low), 1);
      else low.state = "walk";
      s.step();
      expect(b.asleep).toBe(false);
      expect(b.on).toBeNull();
      expect(s.dolls.of(beside)?.asleep).toBe(true);
    }
  });

  test("somebody who lands on them wakes them, unless as many move as may move", () => {
    const wakes = (others: number) => {
      const s = paperStreet();
      const d = s.dolls.of(lying(s, 0, 0));
      // First the one who lands, so the others take none of their dice: they fall the same way every time.
      s.thrown(-1.6, 0.2, 9, 0, { vz: 0 });
      for (let k = 0; k < others; k++) s.thrown(20, (k - 10) * 3, 0, 0);
      let [isAwake, isTouched] = [false, false];
      s.run(25, () => {
        isAwake ||= d?.asleep === false;
        isTouched ||= (d as unknown as { touches: boolean }).touches;
      });
      expect(isTouched, `with ${others} others they come down on them`).toBe(true);
      return isAwake;
    };
    // The one who lands moves too.
    expect([0, MOST_AWAKE - 2, MOST_AWAKE - 1].map(wakes)).toEqual([true, true, false]);
  });

  test("a deck takes along who lies on it, with the trail they leave, and nobody else", () => {
    const s = paperStreet();
    const [on, off] = [lying(s, 2, 1), lying(s, 9, 1)];
    const { inside, person } = s.shop(-20, 0);
    s.me.company = inside;
    const p = person(2, 2, { down: 1 });
    s.step();
    const before = [on, off, p].map((w) => s.lies(w));
    const [d, limp] = [s.dolls.of(on), s.dolls.all.get(on)];
    if (!d || !limp) throw new Error("No ragdoll");
    const was = { x: d.x, y: d.y, tx: limp.tx, ty: limp.ty };
    const asked: number[][] = [];
    const turned = s.dolls.rides(
      (x, y, h) => {
        asked.push([cm(x), cm(y), h]);
        return x < 5;
      },
      (riders: Rider[]) => {
        expect(riders).toEqual([{ x: was.x, y: was.y }]);
        for (const r of riders) [r.x, r.y] = [r.x + 3, r.y - 1];
        return Math.PI / 2;
      },
    );
    expect(turned).toBe(Math.PI / 2);
    // Whoever is in a shop is not asked about.
    expect(asked).toHaveLength(2);
    expect([d.x, d.y, limp.tx, limp.ty].map(cm)).toEqual(
      [was.x + 3, was.y - 1, was.tx + 3, was.ty - 1].map(cm),
    );
    expect(d.asleep).toBe(true);
    expect([off, p].map((w) => s.lies(w))).toEqual(before.slice(1));
  });

  test("an explosion throws up who lies there, the closer the higher, and not who is too far away", () => {
    const s = paperStreet();
    const all = [lying(s, 12, 21), lying(s, 15, 18), lying(s, 10, 29)];
    // It took them so long to lie still that they would fall asleep again in the air.
    for (const w of all) Object.assign(s.dolls.of(w) ?? {}, { age: 7 });
    s.dolls.blast(10, 20, 8);
    expect(all.map((w) => s.dolls.of(w)?.asleep)).toEqual([false, false, true]);
    const films = [1, 2, 3].flatMap(() => {
      s.run(10);
      return all.map((w) => s.lies(w));
    });
    pinned("blown up", films);
  });

  test("an explosion does nothing to who still flies, gets up or only flinches", () => {
    const films = (isBlown: boolean) => {
      const s = paperStreet();
      const [flies, rises, flinches] = [s.thrown(-3, 0, 1, 0), lying(s, 2, 1), s.walker(3, -3)];
      rises.state = "walk";
      s.dolls.flinch(flinches, 3, -3, 0, 1, 0, 3, 0);
      s.run(2);
      if (isBlown) s.dolls.blast(0, 0, 8);
      s.run(3);
      return [flies, rises, flinches].map((w) => s.lies(w));
    };
    expect(films(true)).toEqual(films(false));
  });

  test("an explosion in a shop leaves the street alone, and the other way round", () => {
    const s = paperStreet();
    const { inside, person } = s.shop(10, 0);
    s.me.company = inside;
    const [p, w] = [person(2, 2, { down: 9, hurt: true }), lying(s, 9, 2)];
    for (let k = 0; k < 600 && !s.dolls.of(p)?.asleep; k++) s.step();
    const asleep = () => [p, w].map((who) => s.dolls.of(who)?.asleep);
    expect(asleep()).toEqual([true, true]);
    s.dolls.blast(11, 2, 8);
    expect(asleep()).toEqual([false, true]);
    s.dolls.blast(9, 2, 8);
    expect(asleep()).toEqual([false, false]);
  });

  test("an explosion wakes no more than may move", () => {
    const s = paperStreet();
    const all = Array.from({ length: 30 }, (_, k) => lying(s, (k % 6) * 3 - 8, 3 * (k % 5) - 6));
    s.step();
    expect(s.dolls.awake).toBe(0);
    s.dolls.blast(0, 0, 40);
    expect(s.dolls.awake).toBe(MOST_AWAKE);
    expect(all.filter((w) => !s.dolls.of(w)?.asleep)).toHaveLength(MOST_AWAKE);
  });

  test("an explosion throws up all who just fell: they move already, so they take nobody's place", () => {
    const s = paperStreet();
    const all = Array.from({ length: 20 }, (_, k) =>
      s.thrown((k % 5) * 3 - 6, 3 * (k >> 2) - 6, 0, 0),
    );
    s.run(20);
    for (const w of all) Object.assign(w, { state: "lie", vz: 0 });
    s.run(25);
    expect(s.dolls.awake).toBe(20);
    const up = () => all.map((w) => s.dolls.of(w)?.vz ?? 0);
    expect(Math.max(...up())).toBeLessThan(1);
    s.dolls.blast(0, 0, 60);
    s.step();
    expect(s.dolls.awake).toBe(20);
    expect(Math.min(...up())).toBeGreaterThan(2);
  });

  test("a car that drives over them drags them along a bit, and leaves a mark", () => {
    for (const kind of ["loose", "traffic"] as const) {
      const s = paperStreet();
      const w = lying(s, 3, 0.2);
      if (kind === "loose") s.car(-1, 0, 9, 1);
      else s.body(-1, 0, 9);
      pinned(`driven over by ${kind}`, [
        ...s.film(w, 12, 24, 48),
        ...s.blood.map((b) => b.join(" ")),
      ]);
      expect(s.blood[0]?.[0]).toBe("spot");
    }
  });

  test("a very fast car drags them along no further, and they bleed no more than all", () => {
    const s = paperStreet();
    const w = lying(s, 13, 8);
    const limp = s.dolls.all.get(w);
    if (!limp) throw new Error("No ragdoll");
    limp.open = 0.9;
    // At a slant, and not through the corner of the map.
    s.body(11, 9.5, 22, 0.8, -0.6);
    pinned("a very fast car over them", [...s.film(w, 8, 20), ...s.blood.map((b) => b.join(" "))]);
    expect(limp.open).toBe(1);
  });

  test("not who is in a shop, still flies, hangs in the air or gets up", () => {
    const crushed = (change: (s: Street) => object) => {
      const s = paperStreet();
      const who = change(s);
      s.run(4);
      return s.dolls.all.get(who)?.crushed !== 0;
    };
    const over = (s: Street) => s.car(3, 7, 2.5, 0);
    const change = (more: object) => (s: Street) => {
      const w = Object.assign(lying(s, 3, 7), more);
      over(s);
      return w;
    };
    expect(crushed(change({}))).toBe(true);
    expect(crushed(change({ state: "fly", vx: 0.1 }))).toBe(false);
    expect(crushed(change({ state: "walk" }))).toBe(false);
    const inShop = (s: Street) => {
      const { inside, person } = s.shop(1, 5);
      s.me.company = inside;
      const p = person(2, 2, { down: 9 });
      s.run(300);
      over(s);
      return p;
    };
    expect(crushed(inShop)).toBe(false);
    const inTheAir = (s: Street) => {
      // In the very first moments of a game no car counts.
      s.run(30);
      const w = s.thrown(3, 7, 0, 0, { vz: 3 });
      s.run(2);
      w.state = "lie";
      over(s);
      return w;
    };
    expect(crushed(inTheAir)).toBe(false);
  });

  test("up on a deck by a car on that deck", () => {
    for (const kind of ["loose", "traffic"] as const) {
      const s = paperStreet();
      s.floors.ramps.push({ x: 0, y: 0, dx: 1, dy: 0, a0: -9, a1: 9, z0: 2, z1: 2, half: 9 });
      const w = s.thrown(3, 0, 0.5, 0, { low: 2 });
      s.run(4);
      Object.assign(w, { state: "lie", vx: 0, vz: 0 });
      s.run(200);
      expect(s.dolls.of(w)?.floor.z).toBe(2);
      Object.assign(kind === "loose" ? s.car(3, 0, 2.5, 0) : s.body(3, 0, 2.5), { h: 2 });
      s.run(4);
      expect(s.dolls.all.get(w)?.crushed, kind).not.toBe(0);
    }
  });

  test("not by one that stands, that is beside them, or that is a floor higher", () => {
    const touched = (put: (s: Street, d: { x: number; y: number }) => void) => {
      const s = paperStreet();
      const w = lying(s, 3, 0);
      const { x = 0, y = 0 } = s.dolls.of(w) ?? {};
      put(s, { x, y });
      s.run(4);
      return s.dolls.all.get(w)?.crushed !== 0;
    };
    // Just with the edge, and just not.
    const half = vehicleOf("merrow").wide / 2;
    expect(touched((s, o) => s.car(o.x, o.y + half + 0.15, 2.5, 0))).toBe(true);
    expect(touched((s, o) => s.car(o.x, o.y + half + 0.25, 2.5, 0))).toBe(false);
    expect(touched((s, o) => s.body(o.x, o.y + 0.95 + 0.15, 2.5))).toBe(true);
    expect(touched((s, o) => s.body(o.x, o.y + 0.95 + 0.25, 2.5))).toBe(false);
    // The same at a slant: so far behind them, and so far beside them.
    const slant = (behind: number, beside: number) =>
      touched((s, o) => {
        const [dx, dy] = [0.8, -0.6];
        const [x, y] = [o.x - dx * behind - dy * beside, o.y - dy * behind + dx * beside];
        s.body(x, y, 2.5, dx, dy);
      });
    expect([1.9, 2.5, -1.9, -2.5].map((far) => slant(far, 0))).toEqual([true, false, true, false]);
    expect([1.1, 1.3, -1.1, -1.3].map((far) => slant(0, far))).toEqual([true, false, true, false]);
    const d = { x: 3, y: 0 };
    expect(touched((s) => s.car(d.x, d.y, 2.5, 0))).toBe(true);
    expect(touched((s) => s.car(d.x, d.y, 1.5, 0))).toBe(false);
    expect(touched((s) => s.car(d.x, d.y + 2.5, 2.5, 0))).toBe(false);
    expect(touched((s) => Object.assign(s.car(d.x, d.y, 2.5, 0), { h: 1.2 }))).toBe(false);
    expect(touched((s) => s.body(d.x, d.y, 2.5))).toBe(true);
    expect(touched((s) => s.body(d.x, d.y, 1.5))).toBe(false);
    expect(touched((s) => s.body(d.x + 3.5, d.y, 2.5))).toBe(false);
    expect(touched((s) => s.body(d.x, d.y + 2.5, 2.5))).toBe(false);
    expect(touched((s) => Object.assign(s.body(d.x, d.y, 2.5), { h: 1.2 }))).toBe(false);
  });
});

describe("blood", () => {
  test("a trail where they slide on, and none in the water", () => {
    const slides = (isWet: boolean) => {
      const s = paperStreet();
      if (isWet) s.water.push({ x: 0, y: 0, r: 99 });
      const w = s.thrown(0, 0, 9, 3, { hurt: true, vz: 0 });
      s.run(75);
      return { s, w };
    };
    const { blood } = slides(false).s;
    pinned(
      "a trail",
      blood.map((b) => b.join(" ")),
    );
    expect(blood.filter(([what]) => what === "drag").length).toBeGreaterThan(2);
    expect(slides(true).s.blood).toEqual([]);
  });

  test("below the street they ask for the water down there", () => {
    const marks = (low: boolean, z: number) => {
      const s = paperStreet();
      s.water.push({ x: 0, y: 0, r: 99, low });
      const w = s.thrown(0, 0, 9, 0, { hurt: true, low: z });
      // A drain: the street is not there.
      s.town.floors.at = () => ({ z, gx: 0, gy: 0 });
      s.run(70);
      expect(s.dolls.of(w)?.floor.z).toBe(z);
      return s.blood.filter(([what]) => what === "spot" || what === "drag").length;
    };
    expect(marks(true, -1.1)).toBe(0);
    expect(marks(false, -1.1)).toBeGreaterThan(2);
    expect(marks(true, -0.9)).toBeGreaterThan(2);
    expect(marks(false, -0.9)).toBe(0);
  });

  test("no trail of who hardly bleeds, nor over a gap that they flew across", () => {
    const s = paperStreet();
    s.thrown(0, 0, 2.2, 0, { vz: 0 });
    s.run(90);
    expect(s.blood.filter(([what]) => what === "drag")).toEqual([]);
    const own = paperStreet();
    const w = own.thrown(0, 0, 9, 0, { hurt: true, vz: 0 });
    own.run(60);
    const limp = own.dolls.all.get(w);
    if (!limp) throw new Error("No ragdoll");
    const drags = (gap: number) => {
      own.blood.length = 0;
      limp.tx = limp.doll.x - gap;
      own.step();
      const isNow = Math.abs(limp.tx - limp.doll.x) < 1e-9;
      return [own.blood.some(([what]) => what === "drag"), isNow];
    };
    // In one step they go on for 15 centimetres.
    expect([0.2, 1.2, 1.5].map(drags)).toEqual([
      [false, false],
      [true, true],
      [false, true],
    ]);
  });

  test("a pool under who lies there: below the head, or round who is hurt", () => {
    const s = paperStreet();
    const w = lying(s, 2, 1);
    const [d, limp] = [s.dolls.of(w), s.dolls.all.get(w)];
    if (!d || !limp) throw new Error("No ragdoll");
    limp.open = 0.5;
    expect(s.dolls.pool(w)).toEqual({ x: d.p[0], y: d.p[1], size: 0.31 });
    w.hurt = true;
    s.step();
    limp.open = 0.5;
    expect(s.dolls.pool(w)).toEqual({ x: d.x, y: d.y, size: 1.25 });
    w.state = "walk";
    s.step();
    expect(s.dolls.pool(w)).toBeNull();
    expect(s.dolls.pool({})).toBeNull();
  });
});

describe("in a shop", () => {
  test("they slide over the floor, turned as the shop is, and bump into what stands there", () => {
    const s = paperStreet();
    const { inside, person, pieces } = s.shop(1, 2, -0.6);
    s.me.company = inside;
    pieces.push({ a0: 4, a1: 5, b0: 0, b1: 6, high: 1, less: 0 });
    const p = person(2, 2, { down: 2, va: 6, vb: 1, da: 0, db: 1 });
    const films = s.film(p, 1, 10);
    Object.assign(p, { va: 0, vb: 0 });
    pinned("in a shop", [...films, ...s.film(p, 20, 50), ...s.blood.map((b) => b.join(" "))]);
    Object.assign(p, { down: 0, va: 2 });
    s.step();
    expect(s.dolls.of(p)).toMatchObject({ mode: "rise", root: { moves: false } });
  });

  test("a soft push lifts them a bit, and who hardly moves lies on their spot", () => {
    const s = paperStreet();
    const { inside, person } = s.shop(1, 2);
    s.me.company = inside;
    const all = [3, 0.45, 0.38].map((va, k) => person(2, 1 + k * 2, { down: 2, va }));
    s.step();
    expect(all.map((p) => s.dolls.of(p)?.root.moves)).toEqual([true, true, false]);
    s.run(9);
    pinned(
      "a soft push",
      all.map((p) => s.lies(p)),
    );
  });

  test("down in a station they lie on that floor", () => {
    const s = paperStreet();
    const { inside, person } = s.shop(1, 2);
    Object.defineProperty(inside, "heightOf", { value: () => -5 });
    s.me.company = inside;
    const p = person(2, 2, { down: 1 });
    s.step();
    expect(s.dolls.of(p)?.floor.z).toBeCloseTo(SHOP_FLOOR - 5, 8);
  });

  test("a friend who stands in there stays on their feet", () => {
    const s = paperStreet();
    s.me.company = s.shop(1, 2).inside;
    const own = { id: "bo", name: "Bo", x: 3, y: 4, h: 0, shop: 200_000, state: "inside" };
    s.me.friends = [own];
    s.run(3);
    expect(s.dolls.all.size).toBe(0);
  });

  test("who lay there when somebody came in is one at once, and an officer who followed them too", () => {
    const s = paperStreet();
    const { inside, person } = s.shop(1, 2);
    s.me.company = inside;
    const [p, up] = [person(2, 2, { down: 1 }), person(3, 3)];
    const officer = s.walker(3, 4, { state: "lie" });
    s.me.officers.push(officer);
    s.step();
    // Who lies there on the street is not.
    expect([p, up, officer].map((who) => s.dolls.of(who) !== null)).toEqual([true, false, false]);
    officer.state = "fly";
    s.step();
    expect(s.dolls.all.get(officer)?.inside).toBe(inside);
  });
});

test("a step is one step of the game", () => {
  const s = paperStreet();
  const w = s.thrown(0, 0, 3, 0);
  s.run(10);
  expect(s.dolls.of(w)?.age).toBeCloseTo(10 * STEP, 8);
});
