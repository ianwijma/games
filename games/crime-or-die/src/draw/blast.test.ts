/** The looks of an explosion: they grow with its size, end in time, and a row of them stays light to draw. */
import { describe, expect, test } from "vitest";
import { type Effect, lastsFor } from "../play/town";
import type { Flow } from "../traffic/flow";
import { BLASTS, type BlastLook, drawBlast, flaresOf, MOST_FLARES } from "./blast";
import type { Life } from "./life";
import { SOLID_BYTES, Solids } from "./solids";

const LOOKS = BLASTS.map((b) => b.value);
const NEW = LOOKS.filter((l) => l !== "classic");
const blast = (size: number, x = 40, y = -12): Effect => ({ kind: "blast", x, y, since: 0, size });
const FAR = { x: 900, y: 900 };

/** Everything one blast shows at some moment, as numbers: ten for every box. */
function shown(e: Effect, t: number, look: BlastLook, share = 1, hero = FAR) {
  const solids = new Solids();
  const life = { layer: () => solids, glow: () => {} } as unknown as Life;
  drawBlast(life, null as unknown as Flow, e, t, look, share, hero);
  const bytes = solids.out.done();
  const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const count = bytes.byteLength / SOLID_BYTES;
  const step = SOLID_BYTES / 4;
  const boxes = Array.from({ length: count }, (_, i) => all.subarray(i * step, i * step + 10));
  return { count, boxes, bytes };
}
const widest = (e: Effect, t: number, look: BlastLook) =>
  Math.max(0, ...shown(e, t, look).boxes.map((b) => Math.abs((b[0] as number) - e.x)));

describe("explosions", () => {
  test("every look is there from the first moment, and gone before it is cleared away", () => {
    for (const look of LOOKS) {
      for (const size of [5, 9, 18, 40]) {
        const e = blast(size);
        expect(shown(e, 0.02, look).count, `${look} ${size}`).toBeGreaterThan(3);
        expect(shown(e, lastsFor(e) - 0.05, look).count, `${look} ${size}`).toBe(0);
      }
    }
  });

  test("every number is a number", () => {
    for (const look of LOOKS) {
      for (let t = 0; t < 11; t += 0.17) {
        const { boxes } = shown(blast(26), t, look);
        const right = boxes.every((b) => b.every(Number.isFinite));
        expect(right, `${look} ${t}`).toBe(true);
      }
    }
  });

  test("a bigger one reaches further and lasts longer", () => {
    for (const look of NEW) {
      const [car, bus, fuel] = [9, 18, 40].map((s) => widest(blast(s), 0.6, look));
      expect(bus, look).toBeGreaterThan((car ?? 0) * 1.5);
      expect(fuel, look).toBeGreaterThan((bus ?? 0) * 1.5);
      const smokes = (size: number) => {
        let last = 0;
        for (let t = 0; t < 11; t += 0.1) if (shown(blast(size), t, look).count > 2) last = t;
        return last;
      };
      expect(smokes(40), look).toBeGreaterThan(smokes(9) + 1);
    }
  });

  test("the standard one is never twice the same, but the same for everybody who sees it", () => {
    const hot = (x: number) => {
      // The part of all puffs that still burns after a second: much in a fireball, little in a black cloud.
      const { bytes, count } = shown(blast(18, x), 0.9, "mixed");
      let sum = 0;
      for (let i = 0; i < count; i++) sum += bytes[i * SOLID_BYTES + 40] as number;
      return sum / count;
    };
    const all = Array.from({ length: 12 }, (_, k) => hot(k * 6));
    expect(new Set(all.map((v) => v.toFixed(1))).size).toBeGreaterThan(9);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(25);
    expect(hot(30)).toBe(hot(30));
  });

  test("also the blackest cloud has fire in it, long after the bang", () => {
    for (let k = 0; k < 30; k++) {
      const { bytes, count } = shown(blast(18, k * 6), 1.6, "mixed");
      let burns = 0;
      for (let i = 0; i < count; i++) if ((bytes[i * SOLID_BYTES + 40] as number) > 50) burns++;
      expect(burns, `at ${k * 6}`).toBeGreaterThan(5);
    }
  });

  test("a street full of them stays light to draw", () => {
    for (const look of LOOKS) {
      let most = 0;
      for (let t = 0; t < 4; t += 0.1) {
        let sum = 0;
        for (let k = 0; k < 20; k++) {
          sum += shown(blast(k % 5 ? 9 : 18, k * 7, k), t + (k % 7) * 0.2, look, 7 / 20).count;
        }
        most = Math.max(most, sum);
      }
      expect(most, look).toBeLessThan(2500);
    }
  });

  test("the smoke is thin round whoever plays", () => {
    const left = (hero: { x: number; y: number }) => {
      const { bytes, count } = shown(blast(18), 3, "black-cloud", 1, hero);
      let sum = 0;
      for (let i = 0; i < count; i++) sum += bytes[i * SOLID_BYTES + 41] as number;
      return sum;
    };
    expect(left({ x: 40, y: -12 })).toBeLessThan(left(FAR) * 0.85);
  });
});

describe("the light of explosions", () => {
  test("it is there for the new looks only, and never more than the card can take", () => {
    const row = Array.from({ length: 9 }, (_, k) => blast(9 + k, k * 5, 0));
    expect(flaresOf(row, 0.1, "classic", false, 1)).toEqual([]);
    for (const look of NEW) {
      const flares = flaresOf(row, 0.1, look, false, 1);
      expect(flares.length).toBe(MOST_FLARES);
      const first = flares[0]?.hue[0] ?? 0;
      expect(first).toBeGreaterThan(2);
      expect(flaresOf(row, 9, look, false, 1)).toEqual([]);
      // By day the sun wins.
      expect(flaresOf(row, 0.1, look, false, 0)[0]?.hue[0] ?? 9).toBeLessThan(first * 0.5);
    }
  });

  test("without flashes it swells and fades", () => {
    for (const look of NEW) {
      let last = 0;
      for (let t = 0; t < 6; t += 1 / 30) {
        const now = flaresOf([blast(40)], t, look, true, 1)[0]?.hue[0] ?? 0;
        expect(Math.abs(now - last), `${look} at ${t.toFixed(2)} s`).toBeLessThan(0.45);
        expect(now).toBeLessThan(2.5);
        last = now;
      }
    }
  });
});
