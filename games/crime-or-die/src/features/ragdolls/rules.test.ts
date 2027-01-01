/**
 * Who becomes a ragdoll, on paper: when somebody gets one and loses it, what turns them, and how it is in a shop. What they bump into, and
 * where they bleed: `rules-touch.test.ts`. `rules.json` has how they lie in their first second, to a centimetre, for both files. One body by
 * itself is in `rules-body.test.ts`, and two pages that see the same one in `together.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { pinsIn } from "../../map/testpins";
import type { Friend } from "../../people/health";
import { EARTH_RAMP } from "../../play/height";
import { SHOP_FLOOR } from "../../play/limp";
import type { Loose } from "../../play/loose";
import { type Cause, MOST_AWAKE } from "./rules";
import { paperStreet } from "./testdolls";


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
