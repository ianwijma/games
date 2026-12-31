/** "Bonk a Cop" in an arcade: what it costs and pays, and that nobody makes up a score. The rules are tested in `packages/bonk`. */
import { HAMMERS, HATS, newHand, newRound, plays, SKILLS, STEP, step } from "@games/bonk";
import { describe, expect, test } from "vitest";
import { dressOf, LOOKS, looksOf } from "../designer/bonk/look";
import { Rng } from "../map/num";
import { Bonk, endsWith, GOAL, PLAY, PRICE, RECORD } from "./bonk";
import type { BonkView } from "./bonkview";
import { prizesIn } from "./prizes";

const RICH = 1000;
const machine = (seed = 1) => {
  const b = new Bonk("bright", new Rng(seed, 2, 3));
  b.sit(0);
  return b;
};
const view = (b: Bonk) => b.view(0) as BonkView;
/** Somebody plays for so many seconds, and their page says that they have so many points. */
function earns(b: Bonk, seconds: number, points: number) {
  expect(b.ask(0, PLAY, PRICE, RICH)).toBe(PRICE);
  const paid = [];
  for (let t = 0; t < seconds; t += 0.1) paid.push(...b.step(0.1));
  for (const what of endsWith(points)) expect(b.ask(0, what, 0, 0)).toBe(0);
  paid.push(...b.step(0.1));
  return paid;
}

describe("a machine with Bonk a Cop", () => {
  test("lets something fall out for enough points, and nothing for less", () => {
    const b = machine();
    expect(earns(b, 60, GOAL - 10)).toEqual([]);
    expect(view(b)).toMatchObject({ phase: "idle", score: GOAL - 10, got: null });
    const [prize, ...more] = earns(b, 60, GOAL);
    expect(more).toEqual([]);
    expect(prize).toMatchObject({ seat: 0, much: 0, bet: PRICE });
    expect(prize?.prize).toBe(view(b).got);
    expect(prizesIn("bright")).toContain(view(b).got);
    // The next one begins with nothing.
    b.ask(0, PLAY, PRICE, RICH);
    expect(view(b)).toMatchObject({ phase: "on", got: null, score: null });
  });
  test("pays for the record once, on top of what falls out", () => {
    const b = machine();
    const { best } = view(b);
    expect(best).toBeGreaterThanOrEqual(7000);
    expect(best).toBeLessThanOrEqual(12_000);
    const money = (paid: ReturnType<typeof earns>) => paid.reduce((sum, p) => sum + p.much, 0);
    expect(money(earns(b, 150, best))).toBe(0);
    expect(money(earns(b, 150, best + 5))).toBe(RECORD);
    expect(view(b)).toMatchObject({ best: best + 5, beaten: true, paid: RECORD });
    expect(view(b).got).not.toBeNull();
    expect(money(earns(b, 150, best + 900))).toBe(0);
  });
  test("does not believe what cannot be true", () => {
    const b = machine();
    expect(earns(b, 2, 999_999)).toEqual([]);
    expect(view(b).score).toBeLessThan(GOAL);
  });
  test("believes everybody who really played like that", () => {
    for (const [name, skill] of Object.entries(SKILLS)) {
      for (let seed = 1; seed <= 12; seed++) {
        const b = machine(seed);
        b.ask(0, PLAY, PRICE, RICH);
        const round = newRound(view(b).seed, { lesson: seed % 2 === 0 });
        const hand = newHand(skill, seed);
        while (!round.over && round.time < 200) {
          plays(round, hand);
          step(round);
        }
        for (let t = 0; t < round.time; t += STEP * 4) b.step(STEP * 4);
        for (const what of endsWith(round.points)) b.ask(0, what, 0, 0);
        expect(view(b).score, name).toBe(round.points);
      }
    }
  });
});

describe("how it looks", () => {
  test("every machine has paint, a hammer and hats of its own, always the same, and all of them come by", () => {
    const [looks, hammers, hats] = [new Set<unknown>(), new Set<string>(), new Set<string>()];
    for (let look = 0; look < 1000; look++) {
      looks.add(looksOf(look));
      const { hammer, hat } = dressOf(look);
      hammers.add(hammer);
      hats.add(hat);
      expect(dressOf(look)).toEqual({ hammer, hat });
    }
    expect(looks.size).toBe(LOOKS.length);
    expect(hammers.size).toBe(Object.keys(HAMMERS).length);
    expect(hats.size).toBe(Object.keys(HATS).length);
  });
});
