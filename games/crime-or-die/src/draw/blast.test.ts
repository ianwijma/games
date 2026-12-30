/** Explosions: they grow with their size, end in time, differ from each other, and stay light to draw. */
import { describe, expect, test } from "vitest";
import { type Effect, lastsFor } from "../play/effects";
import type { Flow } from "../traffic/flow";
import { drawBlast, flaresOf, MOST_FLARES } from "./blast";
import type { Life } from "./life";
import { SOLID_BYTES, Solids } from "./solids";

const blast = (size: number, x = 40, y = -12): Effect => ({ kind: "blast", x, y, since: 0, size });
const FAR = { x: 9000, y: 9000 };
/** Enough places to see every kind there is. */
const PLACES = Array.from({ length: 30 }, (_, k) => k * 6);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** Everything one blast shows at some moment, as numbers: ten for every box. */
function shown(e: Effect, t: number, share = 1, hero = FAR, wet = false) {
  const solids = new Solids();
  const life = { roomAt: () => solids, glow: () => {} } as unknown as Life;
  drawBlast(life, null as unknown as Flow, e, t, share, hero, wet);
  const bytes = solids.out.done();
  const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const count = bytes.byteLength / SOLID_BYTES;
  const step = SOLID_BYTES / 4;
  const boxes = Array.from({ length: count }, (_, i) => all.subarray(i * step, i * step + 10));
  /** One of the four bytes of every box: how hot it is, how much of it is left, how light its smoke is. */
  const byte = (n: 0 | 1 | 2) =>
    Array.from({ length: count }, (_, i) => bytes[i * SOLID_BYTES + 40 + n] as number);
  return { count, boxes, byte };
}

describe("explosions", () => {
  test("one is there from the first moment, and gone before it is cleared away", () => {
    for (const x of PLACES) {
      for (const size of [5, 9, 18, 40]) {
        const e = blast(size, x);
        expect(shown(e, 0.02).count, `${size} at ${x}`).toBeGreaterThan(3);
        expect(shown(e, lastsFor(e) - 0.05).count, `${size} at ${x}`).toBe(0);
      }
    }
  });

  test("every number is a number", () => {
    for (const x of PLACES) {
      for (let t = 0; t < 11; t += 0.37) {
        const right = shown(blast(26, x), t).boxes.every((b) => b.every(Number.isFinite));
        expect(right, `at ${x} after ${t}`).toBe(true);
      }
    }
  });

  test("a bigger one reaches further and lasts longer", () => {
    const reach = (size: number) =>
      mean(
        PLACES.map((x) =>
          Math.max(...shown(blast(size, x), 0.6).boxes.map((b) => Math.abs((b[0] as number) - x))),
        ),
      );
    const lasts = (size: number) =>
      mean(
        PLACES.map((x) => {
          let last = 0;
          for (let t = 0; t < 11; t += 0.25) if (shown(blast(size, x), t).count > 2) last = t;
          return last;
        }),
      );
    expect(reach(18)).toBeGreaterThan(reach(9) * 1.5);
    expect(reach(40)).toBeGreaterThan(reach(18) * 1.5);
    expect(lasts(40)).toBeGreaterThan(lasts(9) + 1);
  });

  test("no two are the same, but one is the same for everybody who sees it", () => {
    // How much still burns after a second: much in a fireball, little in a black cloud.
    const hot = (x: number) => mean(shown(blast(18, x), 0.9).byte(0));
    const all = PLACES.map(hot);
    expect(new Set(all.map((v) => v.toFixed(1))).size).toBeGreaterThan(24);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(25);
    expect(hot(30)).toBe(hot(30));
  });

  test("also the blackest cloud has fire in it, long after the bang", () => {
    for (const x of PLACES) {
      const burns = shown(blast(18, x), 1.6)
        .byte(0)
        .filter((heat) => heat > 50);
      expect(burns.length, `at ${x}`).toBeGreaterThan(5);
    }
  });

  test("a street full of them stays light to draw", () => {
    let most = 0;
    for (let t = 0; t < 4; t += 0.1) {
      let sum = 0;
      for (let k = 0; k < 20; k++) {
        sum += shown(blast(k % 5 ? 9 : 18, k * 7, k), t + (k % 7) * 0.2, 7 / 20).count;
      }
      most = Math.max(most, sum);
    }
    expect(most).toBeLessThan(2500);
  });

  test("the smoke is thin round whoever plays", () => {
    const left = (inside: boolean) =>
      mean(
        PLACES.map((x) => {
          const list = shown(blast(18, x), 3, 1, inside ? { x, y: -12 } : FAR).byte(1);
          return list.reduce((a, b) => a + b, 0);
        }),
      );
    expect(left(true)).toBeLessThan(left(false) * 0.85);
  });

  test("on the street it leaves a black spot, and on the sea it does not", () => {
    const boxes = (wet: boolean) => shown(blast(9), 8, 1, FAR, wet).count;
    expect(boxes(false)).toBe(boxes(true) + 1);
  });
});

describe("the light of explosions", () => {
  test("it goes out in time, and is never more than the card can take", () => {
    const row = Array.from({ length: 9 }, (_, k) => blast(9 + k, k * 5, 0));
    const flares = flaresOf(row, 0.1, false, 1);
    expect(flares.length).toBe(MOST_FLARES);
    const first = flares[0]?.hue[0] ?? 0;
    expect(first).toBeGreaterThan(2);
    expect(flaresOf(row, 9, false, 1)).toEqual([]);
    // By day the sun wins.
    expect(flaresOf(row, 0.1, false, 0)[0]?.hue[0] ?? 9).toBeLessThan(first * 0.5);
  });

  test("without flashes it swells and fades", () => {
    for (const x of PLACES) {
      let last = 0;
      for (let t = 0; t < 6; t += 1 / 30) {
        const now = flaresOf([blast(40, x)], t, true, 1)[0]?.hue[0] ?? 0;
        expect(Math.abs(now - last), `at ${x} after ${t.toFixed(2)} s`).toBeLessThan(0.45);
        expect(now).toBeLessThan(2.5);
        last = now;
      }
    }
  });
});
