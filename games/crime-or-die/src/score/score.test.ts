import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults, type Settings } from "../map/settings";
import { type Check, within } from "./common";
import { scoreMap } from "./score";
import pins from "./score.json";

vi.setConfig({ testTimeout: 60_000 });

const scoreOf = (more: Settings) => {
  const settings = { ...defaults(), ...more };
  return scoreMap(makeCity(settings), settings);
};
const find = (checks: Check[], name: string) => checks.find((c) => c.name === name) as Check;

describe("the score of a map", () => {
  test("a value on target gives 1, and nothing is left at half the target outside it", () => {
    expect(within(10, 8, 12)).toBe(1);
    expect(within(15, 8, 12)).toBe(0.5);
    expect(within(18, 8, 12)).toBe(0);
    expect(within(6, 8, 12)).toBe(0.5);
    expect(within(0, 8, 12)).toBe(0);
    expect(within(50, 25, Infinity)).toBe(1);
  });

  test("normal maps pass every must and score high", () => {
    for (const seed of ["dusk-4821", "a", "b", "c", "d"]) {
      const { total, checks } = scoreOf({ seed });
      const failed = checks.filter((c) => c.must && c.score < 1).map((c) => c.name);
      expect(failed, seed).toEqual([]);
      expect(total, seed).toBeGreaterThan(87);
      expect(total, seed).toBeLessThanOrEqual(100);
      for (const c of checks) {
        expect(c.score, c.name).toBeGreaterThanOrEqual(0);
        expect(c.score, c.name).toBeLessThanOrEqual(1);
        // A rule that is broken says where.
        if (c.score < 0.5) expect(c.spots.length, `${seed}: ${c.name}`).toBeGreaterThan(0);
        for (const s of c.spots) expect(Number.isFinite(s.x + s.y), c.name).toBe(true);
      }
    }
  });

  test("a worse map scores lower, on the rule that it breaks", () => {
    const same = { "downtown-place": "centre", "more-centres": "none", railway: false };
    const good = scoreOf(same).checks;
    const worse: [rule: string, settings: Settings][] = [
      ["Enough jumps", { jumps: 0.5 }],
      ["A corner every few seconds", { "suburbs-block-length": 900, "downtown-block-length": 700 }],
      [
        "Streets run in many directions",
        { "road-bend": 0, "road-angle": 0, "main-road-plan": "main-street", "island-count": 1 },
      ],
      ["A stop is never far", { "transit-mix": "metro", "bus-lines": 1 }],
      [
        "No dead middles",
        { "industry-block-depth": 700, "industry-block-length": 700, "big-block-size": 1200 },
      ],
    ];
    for (const [rule, settings] of worse) {
      const { checks } = scoreOf({ ...same, ...settings });
      expect(find(checks, rule).score, rule).toBeLessThan(find(good, rule).score);
      expect(find(checks, rule).spots.length, rule).toBeGreaterThan(0);
    }
  });

  /**
   * Every check in its order: what it found, how good that is, what it counts for, and a code for all its words and spots. To the
   * centimetre and to four digits, because the last one differs from one version of Node to the other.
   */
  test("one whole answer, word for word", () => {
    const { total, checks } = scoreOf({ seed: "dusk-4821" });
    const cm = (v: number | undefined) => (v === undefined ? "" : Math.round(v * 100) || 0);
    const lines = checks.map((c) => {
      const spots = c.spots.map(({ x, y, height }) => [x, y, height].map(cm).join());
      const code = hashText([c.area, c.why, c.wanted, ...spots].join("|"));
      const counts = c.must ? "must" : `counts ${c.weight}`;
      return `${c.name}: ${c.found}, ${c.score.toFixed(4)}, ${counts}, ${code}`;
    });
    expect([`In all: ${total}`, ...lines]).toEqual(pins);
  });

  test("islands without a bridge fail a must", () => {
    const { checks } = scoreOf({ "bridges-per-link": 0 });
    const c = find(checks, "Bridges to every island");
    expect(c.must).toBe(true);
    expect(c.score).toBe(0);
    // Each spot is a whole island, so you look at it from far enough.
    for (const s of c.spots) expect(s.height).toBeGreaterThan(400);
  });

  test("what you leave out on purpose is not held against the map", () => {
    const { checks } = scoreOf({
      jumps: 0,
      "bank-density": 0,
      "transit-mix": "none",
      "bus-lines": 0,
      railway: false,
    });
    for (const name of ["Enough jumps", "A bank is never far", "A stop is never far"]) {
      expect(find(checks, name), name).toBeUndefined();
    }
    expect(find(checks, "Every island has the basics").score).toBe(1);
  });
});
