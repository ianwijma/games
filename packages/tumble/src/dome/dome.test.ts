import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { DIE, topOf } from "../dice/die";
import { type Engine, loadEngine } from "../engine";
import { about, type Three } from "../turn";
import { OPEN, planOf, sees } from "./reveal";
import { createShaker, INSIDE, tangled } from "./shaker";
import { createDomeShow, type DomeShow, OUTSIDE } from "./show";
import { bumpOf, rattleOf } from "./sound";

const EYE: Three = [0, 36, 30];
/** The same luck every time. */
const lucky = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
let engine: Engine;
beforeAll(async () => {
  engine = await loadEngine(
    new Uint8Array(readFileSync(new URL("../engine.wasm", import.meta.url))),
  );
});
const newShow = (seed = 1) => createDomeShow(engine, { eye: () => EYE, random: lucky(seed) });
/** On until this is true. Gives how many seconds it took. */
function until(show: DomeShow, done: () => boolean, most = 6): number {
  let t = 0;
  for (; !done(); t += 1 / 60) {
    if (t > most) throw new Error("It never happens");
    show.step(1 / 60);
  }
  return t;
}
const settled = (show: DomeShow) => until(show, () => !show.busy);
const eyesOf = (show: DomeShow) => show.dice.filter((d) => d.known === 1).map((d) => topOf(d.turn));

describe("dice that rattle", () => {
  it("lie flat and apart after every shake, also after a very wild one", () => {
    const shaker = createShaker(engine, lucky(5));
    let bodies = [0, 1, 2].map((k) => ({
      at: [(k - 1) * 2.8, DIE.size / 2, 0] as Three,
      turn: about([0, 1, 0], k),
    }));
    for (let n = 0; n < 40; n++) {
      shaker.open(bodies);
      const wild = 60 + n * 14;
      for (let f = 0; f < 50; f++) {
        shaker.step(1 / 60, [Math.sin(f * 0.6) * wild, Math.cos(f * 0.8) * wild, 0]);
      }
      let [t, taps] = [0, 0];
      while (!(shaker.still && shaker.counts)) {
        shaker.step(1 / 60, [0, 0, 0]);
        if (shaker.still && !shaker.counts && taps++ < 20) shaker.nudge();
        t += 1 / 60;
        expect(t).toBeLessThan(6);
      }
      bodies = shaker.read().map(({ at, turn }) => ({ at, turn }));
      for (const [a, one] of bodies.entries()) {
        expect(Math.hypot(one.at[0], one.at[2])).toBeLessThan(INSIDE.radius);
        for (const other of bodies.slice(a + 1)) {
          expect(tangled(one, other)?.deep ?? 0).toBeLessThan(0.16);
        }
      }
    }
  });
  it("knows when two are in each other, and the way out", () => {
    const flat = { turn: [0, 0, 0, 1] as const };
    const one = tangled({ at: [0, 1, 0], ...flat }, { at: [1.5, 1, 0], ...flat });
    expect(one?.deep).toBeCloseTo(0.4);
    expect(one?.way[0]).toBeCloseTo(1);
    expect(tangled({ at: [0, 1, 0], ...flat }, { at: [1.95, 1, 0], ...flat })).toBeNull();
  });
});

describe("the order in which they come to light", () => {
  const places: Three[] = [
    [0, 0.95, -2.5],
    [1, 0.95, 2.4],
    [-1, 0.95, 0],
  ];
  it("is from the front to the back, and every stop shows one more", () => {
    const { order, stops } = planOf(places, EYE, true);
    expect(order).toEqual([1, 2, 0]);
    expect(stops[2]).toBe(OPEN);
    for (const [k, die] of order.entries()) {
      const [x, , z] = places[die] as Three;
      const top: Three = [x, DIE.size, z];
      expect(sees(EYE, top, stops[k] as number)).toBe(true);
      expect(sees(EYE, top, k === 0 ? 0.05 : (stops[k - 1] as number))).toBe(false);
    }
  });
  it("sees nothing while it is closed", () => {
    for (const p of places) expect(sees(EYE, p, 0)).toBe(false);
  });
});

describe("a dome", () => {
  it("is shaken, and opens die by die with the eyes that it gets", () => {
    const show = newShow();
    show.shake(false);
    expect(show.busy).toBe(true);
    expect(settled(show)).toBeLessThan(3);
    expect(eyesOf(show)).toEqual([]);
    for (const [k, eyes] of [6, 2, 5].entries()) {
      show.opens(1, false);
      show.light([eyes]);
      settled(show);
      expect(show.opened).toBe(k + 1);
      expect(eyesOf(show)).toHaveLength(k + 1);
    }
    expect(eyesOf(show).sort()).toEqual([2, 5, 6]);
    expect(show.allOpen).toBe(true);
  });
  it("does not open without eyes, and shows none before it moves", () => {
    const show = newShow(2);
    show.shake(false);
    settled(show);
    show.opens(1, true);
    show.lift(1);
    for (let k = 0; k < 60; k++) show.step(1 / 60);
    // It only gives a bit, so your thumb feels that it is held.
    expect(show.openness).toBeLessThan(0.1);
    expect(show.dice.every((d) => d.known === 0)).toBe(true);
    show.light([4]);
    expect(show.dice.every((d) => d.known === 0)).toBe(true);
    show.lift(1);
    until(show, () => show.opened === 1);
    expect(eyesOf(show)).toEqual([4]);
  });
  it("falls back when the thumb lets go too early, and goes on when it was nearly there", () => {
    const show = newShow(3);
    show.shake(false);
    settled(show);
    show.opens(1, true);
    show.light([3]);
    show.lift(0.4);
    for (let k = 0; k < 20; k++) show.step(1 / 60);
    show.drop(false);
    for (let k = 0; k < 60; k++) show.step(1 / 60);
    expect(show.openness).toBeLessThan(0.01);
    show.lift(0.8);
    for (let k = 0; k < 20; k++) show.step(1 / 60);
    show.drop(true);
    until(show, () => show.opened === 1);
  });
  it("lets a thumb shake, and shakes by itself after a tap", () => {
    const show = newShow(4);
    show.shake(true);
    let hits = 0;
    for (let k = 0; k < 60; k++) {
      show.move(Math.sin(k * 0.7) * 5, Math.cos(k * 0.9) * 4);
      hits += show.step(1 / 60).rattles.length;
    }
    expect(hits).toBeGreaterThan(40);
    expect(show.held).toBe(true);
    show.letGo();
    settled(show);
    show.shake(true);
    show.letGo(true);
    expect(settled(show)).toBeGreaterThan(0.8);
  });
  it("lets one slide out, and opens the other two after that", () => {
    const show = newShow(6);
    show.shake(false);
    settled(show);
    show.opens(3, true);
    show.light([1, 2, 6]);
    show.lift(1);
    until(show, () => show.opened === 3);
    show.slidesOut(2, 6);
    settled(show);
    expect(show.outside).toBe(true);
    expect(eyesOf(show)).toEqual([6]);
    expect(show.dice.find((d) => d.known === 1)?.at).toEqual(OUTSIDE);
    for (const eyes of [1, 2]) {
      show.opens(1, false);
      show.light([eyes]);
      settled(show);
    }
    expect(eyesOf(show).sort()).toEqual([1, 2, 6]);
    // The one outside may stay there, and then only two are shaken.
    show.close();
    settled(show);
    show.shake(false, true);
    settled(show);
    expect(eyesOf(show)).toEqual([6]);
    show.shake(false);
    settled(show);
    expect(show.outside).toBe(false);
    expect(eyesOf(show)).toEqual([]);
  });
  it("stands there at once for who comes in later", () => {
    const show = newShow(7);
    show.lay([5, 4], null);
    expect(show.busy).toBe(false);
    expect(eyesOf(show).sort()).toEqual([4, 5]);
    show.opens(1, false);
    show.light([1]);
    settled(show);
    expect(eyesOf(show).sort()).toEqual([1, 4, 5]);
    show.lay([], 3);
    expect(eyesOf(show)).toEqual([3]);
    expect(show.outside).toBe(true);
  });
});

describe("what you hear", () => {
  it("is louder when it is harder, and never more than a few at once", () => {
    const at = (hard: number) => ({ hard, x: 0, against: "die" as const });
    const heard = rattleOf([20, 300, 90, 40, 50, 60, 70].map(at), "glass");
    expect(heard).toHaveLength(5);
    expect(heard[0]?.loud).toBeGreaterThan(heard[4]?.loud ?? 1);
  });
  it("depends on what the dome is made of", () => {
    const hit = [{ hard: 100, x: 0, against: "dome" as const }];
    expect(rattleOf(hit, "glass")[0]?.what).toBe("domeGlass");
    expect(rattleOf(hit, "metal")[0]?.what).toBe("domeMetal");
    expect(bumpOf({ what: "shut", loud: 1 }, "metal").what).toBe("domeMetal");
  });
});
