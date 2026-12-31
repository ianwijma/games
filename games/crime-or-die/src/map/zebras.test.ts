import { describe, expect, test } from "vitest";
import { makeCity } from "./generate";
import { defaults } from "./settings";
import { kerbsOf, pairsOf, shiftsOf } from "./zebras";

const city = makeCity(defaults());

describe("zebras at the corners", () => {
  test("both halves of one lie opposite each other, also where roads meet at a slant", () => {
    let [slanted, checked] = [0, 0];
    for (const { blocks } of city.islands) {
      const kerbs = kerbsOf(blocks, city.widths);
      const pairs = pairsOf(kerbs);
      const shifts = shiftsOf(kerbs, pairs);
      for (const [i, o, from, to] of pairs) {
        const [k, q] = [kerbs[i], kerbs[o]];
        const [a, b] = [shifts[i], shifts[o]];
        if (!k || !q || !a || !b) throw new Error("No such kerb");
        if (k.start && q.end && Math.abs(from) < 14) {
          checked++;
          if (Math.abs(from) > 1.5) slanted++;
          expect(a[0]).toBeCloseTo(from + b[1], 1);
        }
        if (k.end && q.start && Math.abs(to - k.len) < 14) {
          checked++;
          expect(k.len - a[1]).toBeCloseTo(to - b[0], 1);
        }
      }
      for (const [a, b] of shifts) {
        expect(Math.min(a, b)).toBeGreaterThanOrEqual(0);
        expect(Math.max(a, b)).toBeLessThan(28);
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(slanted).toBeGreaterThan(50);
  });
});
