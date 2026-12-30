import { describe, expect, it } from "vitest";
import type { Beat } from "./beat";
import { newHand, plays, SKILLS } from "./bot";
import { bandOf } from "./climb";
import { QUICK, type Quick, quickMost } from "./quick";
import {
  type Head,
  HOLES,
  hit,
  newRound,
  type Round,
  STEP,
  step,
  type Told,
  timesOf,
  WAYS,
  type Way,
  type Who,
} from "./round";
import { notesOf, TUNE } from "./tune";

/** Goes on until this time, or until it is over, and gives all that was told. */
function until(round: Round, time: number, each?: () => void): Told[] {
  const told: Told[] = [];
  while (!round.over && round.time < time) {
    each?.();
    step(round);
    told.push(...round.told);
    round.told = [];
  }
  return told;
}
/** Nobody comes by himself, and this one is there. */
function alone(way: Way, who: Who, up: number, hole = 4): Round {
  const round = newRound(way, 1);
  if (round.plan.way === "climb") round.plan.next = 1e9;
  round.heads[hole] = headOf(who, up);
  return round;
}
const headOf = (who: Who, up: number): Head => ({
  ...{ id: 99, who, up, age: 1, helmet: who === "riot", until: 1e9, speed: 0 },
});
const what = (round: Round) => round.told.map((t) => t.what);

describe("every way to play", () => {
  it("gives the same round for the same seed and the same taps", () => {
    for (const way of WAYS) {
      const [a, b] = [1, 2].map(() => {
        const round = newRound(way, 7);
        const hand = newHand(SKILLS.used, 3);
        until(round, 25, () => plays(round, hand));
        return { ...round, plan: null };
      });
      expect(a).toEqual(b);
      expect(a?.bonks).toBeGreaterThan(10);
    }
  });

  it("never has two in one hole, and nobody comes where one still goes down", () => {
    for (const way of WAYS) {
      const round = newRound(way, 5, "wild");
      const hand = newHand(SKILLS.used, 5);
      const down = new Array<number>(HOLES).fill(-9);
      const there = new Array<boolean>(HOLES).fill(false);
      while (!round.over && round.time < 60) {
        plays(round, hand);
        step(round);
        for (const told of round.told) {
          if (!("hole" in told)) continue;
          if (told.what === "peek") {
            expect(there[told.hole]).toBe(false);
            if (way !== "beat")
              expect(round.time - (down[told.hole] as number)).toBeGreaterThan(0.38);
            there[told.hole] = true;
          } else if (["bonk", "ouch", "gone", "out", "cured"].includes(told.what)) {
            there[told.hole] = false;
            down[told.hole] = round.time;
          }
        }
        round.told = [];
      }
    }
  });

  it("takes points for the nurse, never below nothing, and ends the row", () => {
    for (const way of WAYS) {
      const round = alone(way, "nurse", 0.5);
      round.points = 30;
      round.chain = 9;
      hit(round, 4);
      expect(round).toMatchObject({ points: 0, chain: 0, ouches: 1 });
      expect(what(round)).toEqual(["ouch"]);
    }
  });

  it("ends the row when nobody is there", () => {
    const round = alone("quick", "cop", 0.5);
    round.chain = 9;
    hit(round, 3);
    expect(round).toMatchObject({ chain: 0, whiffs: 1, points: 0 });
    // And a hole that does not exist is nothing at all.
    hit(round, 9);
    expect(round.whiffs).toBe(1);
  });

  it("does nothing any more when it is over", () => {
    const round = newRound("quick", 1);
    until(round, 99);
    const { points } = round;
    hit(round, 4);
    step(round);
    expect(round).toMatchObject({ over: true, points, told: [] });
  });
});

describe("quick hands", () => {
  it("takes half a minute, and everybody in the list came", () => {
    const round = newRound("quick", 3);
    const told = until(round, 99);
    expect(round.time).toBeCloseTo(QUICK, 1);
    expect(told.filter((t) => t.what === "peek")).toHaveLength((round.plan as Quick).pops.length);
    expect(told.at(-1)).toEqual({ what: "over" });
  });

  it("wants two bonks for a helmet", () => {
    const round = alone("quick", "riot", 0.5);
    hit(round, 4);
    expect(what(round)).toEqual(["helmet"]);
    expect(round.heads[4]).not.toBeNull();
    hit(round, 4);
    expect(what(round)).toEqual(["helmet", "bonk"]);
    expect(round.heads[4]).toBeNull();
    // 5 for the helmet, 20 for him.
    expect(round.points).toBe(25);
  });

  it("counts a row for more, and five times at most", () => {
    expect([0, 5, 6, 12, 18, 24, 99].map(timesOf)).toEqual([1, 1, 2, 3, 4, 5, 5]);
  });

  it("never gives more than the most", () => {
    for (let seed = 1; seed < 12; seed++) {
      const round = newRound("quick", seed);
      const best = { ...SKILLS.good, sees: 0.2, differs: 0, hands: 0.02, fooled: 0, misses: 0 };
      const hand = newHand(best, seed);
      until(round, 99, () => plays(round, hand));
      expect(round.points).toBeLessThanOrEqual(quickMost(seed, "normal"));
      expect(round.points).toBeGreaterThan(quickMost(seed, "normal") * 0.8);
    }
  });
});

describe("let them come", () => {
  it("pays more the higher he is", () => {
    const points = [0.1, 0.5, 0.75, 0.95].map((up) => {
      const round = alone("climb", "cop", up);
      hit(round, 4);
      return round.points;
    });
    expect(points).toEqual([10, 20, 50, 100]);
    expect([0, 0.4, 0.68, 0.88].map(bandOf)).toEqual([0, 1, 2, 3]);
  });

  it("makes all others slip when he was nearly out", () => {
    const round = alone("climb", "cop", 0.95);
    round.heads[0] = headOf("cop", 0.8);
    round.heads[1] = headOf("nurse", 0.8);
    hit(round, 4);
    expect(round.heads[0]?.up).toBeCloseTo(0.5);
    // Not the nurse: you want her to get out.
    expect(round.heads[1]?.up).toBe(0.8);
    expect(what(round)).toEqual(["bonk", "shock"]);
  });

  it("costs a heart when he gets out, and three of them end it", () => {
    const round = alone("climb", "cop", 0.999);
    round.heads[0] = headOf("cop", 0.7);
    for (const left of [2, 1, 0]) {
      round.heads[4] = { ...headOf("cop", 0.999), speed: 1 };
      until(round, round.time + 0.02);
      expect(round.hearts).toBe(left);
    }
    // The others fell back: a moment to breathe.
    expect(round.heads[0]?.up).toBeCloseTo(0.2);
    expect(round.over).toBe(true);
  });

  it("gives a heart back when the nurse gets out, and never a fourth", () => {
    const round = alone("climb", "nurse", 0.999);
    round.hearts = 2;
    for (let k = 0; k < 2; k++) {
      round.heads[4] = { ...headOf("nurse", 0.999), speed: 1 };
      until(round, round.time + 0.02);
      expect(round.hearts).toBe(3);
    }
    expect(round.points).toBe(200);
  });

  it("ends by itself when nobody hits anything", () => {
    const round = newRound("climb", 2);
    until(round, 60);
    expect(round.over).toBe(true);
    expect(round.time).toBeLessThan(25);
  });
});

describe("on the beat", () => {
  it("has whole bars, and a hole is never asked for again too soon", () => {
    const notes = notesOf(TUNE);
    expect(TUNE.bars).toHaveLength(TUNE.bass.length);
    const last = new Map<number, number>();
    for (const { hole, at } of notes) {
      expect(at - (last.get(hole) ?? -9)).toBeGreaterThanOrEqual(1);
      last.set(hole, at);
    }
  });

  it("brings everybody, also when nobody hits them", () => {
    for (const pace of ["calm", "normal", "wild"] as const) {
      const round = newRound("beat", 1, pace);
      const told = until(round, 200);
      expect(told.filter((t) => t.what === "peek")).toHaveLength(notesOf(TUNE).length);
    }
  });

  it("is up exactly on the beat, and worth the most then", () => {
    for (const [off, grade, points] of [
      [0, 2, 30],
      [0.09, 1, 20],
      [-0.09, 1, 20],
      [-0.3, 0, 10],
    ] as const) {
      const round = newRound("beat", 1);
      const [first] = (round.plan as Beat).dues;
      if (!first) throw new Error("There is no tune");
      until(round, first.at + off - STEP / 2);
      if (off === 0) expect(round.heads[first.hole]?.up).toBeGreaterThan(0.58);
      hit(round, first.hole);
      expect(round.told.at(-1)).toMatchObject({ what: "bonk", grade, points });
    }
  });
});
