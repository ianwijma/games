/** What a ragdoll meets: walls and cars, others under it and over it, and the blood it leaves. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { pinsIn } from "../../map/testpins";
import { EARTH_RAMP } from "../../play/height";
import type { Kerb } from "../../play/kerb";
import type { Rider } from "../../play/vessel";
import { MOST_AWAKE } from "./rules";
import { BOX } from "./rules-body";
import { cm, paperStreet } from "./testdolls";

const pinned = pinsIn(new URL("./rules.json", import.meta.url));
type Street = ReturnType<typeof paperStreet>;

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

  test("an explosion below a bridge leaves who lies on it alone (issue 476)", () => {
    const s = paperStreet();
    const w = lying(s, 2, 1);
    const apart = vi.spyOn(s.floors, "keepsApart").mockReturnValue(true);
    s.dolls.blast(0, 0, 8, -4);
    expect(apart.mock.calls.map(([a, b]) => [a, b.h])).toEqual([[{ x: 0, y: 0, h: -4 }, 0]]);
    expect(s.dolls.of(w)?.asleep).toBe(true);
    apart.mockReturnValue(false);
    s.dolls.blast(0, 0, 8);
    expect(s.dolls.of(w)?.asleep).toBe(false);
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
