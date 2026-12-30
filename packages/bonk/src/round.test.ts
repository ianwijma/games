import { describe, expect, it } from "vitest";
import { newHand, plays, SKILLS } from "./bot";
import {
  BANDS,
  bandOf,
  FULL,
  HER_GRACE,
  type Head,
  HOLES,
  hit,
  newRound,
  type Round,
  slam,
  step,
  type Told,
  type Who,
} from "./round";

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
const headOf = (who: Who, up: number, more: Partial<Head> = {}): Head => ({
  ...{ id: 99, who, up, age: 1, helmet: who === "riot", speed: 0, stops: null },
  ...more,
});
/** Nobody comes by himself, and these are there. */
function there(...heads: [hole: number, who: Who, up: number][]): Round {
  const round = newRound(1);
  round.next = 1e9;
  for (const [hole, who, up] of heads) round.heads[hole] = headOf(who, up);
  return round;
}
const what = (round: Round) => round.told.map((t) => t.what);

describe("a round", () => {
  it("is the same for the same seed and the same taps", () => {
    const [a, b] = [1, 2].map(() => {
      const round = newRound(7);
      const hand = newHand(SKILLS.used, 3);
      until(round, 40, () => plays(round, hand));
      return JSON.stringify({ ...round, dice: null });
    });
    expect(a).toBe(b);
  });

  it("never has two in one hole, and nobody comes where one still goes down", () => {
    const round = newRound(5);
    const hand = newHand(SKILLS.used, 5);
    const down = new Array<number>(HOLES).fill(-9);
    const busy = new Array<boolean>(HOLES).fill(false);
    until(round, 80, () => {
      plays(round, hand);
      for (const told of round.told) {
        if (told.what === "slam") {
          for (const { hole } of told.hits) [busy[hole], down[hole]] = [false, round.time];
        }
        if (!("hole" in told)) continue;
        const { hole } = told;
        if (told.what === "peek") {
          expect(busy[hole]).toBe(false);
          expect(round.time - (down[hole] as number)).toBeGreaterThan(0.38);
          busy[hole] = true;
        } else if (["bonk", "ouch", "out", "cured"].includes(told.what)) {
          [busy[hole], down[hole]] = [false, round.time];
        }
      }
    });
  });

  it("ends by itself when nobody hits anything, and goes on when somebody does", () => {
    const idle = newRound(2);
    until(idle, 60);
    expect(idle.over).toBe(true);
    expect(idle.time).toBeLessThan(20);
    const round = newRound(2);
    const hand = newHand(SKILLS.used, 2);
    until(round, 600, () => plays(round, hand));
    expect(round.time).toBeGreaterThan(40);
    expect(round.time).toBeLessThan(300);
  });

  it("does nothing any more when it is over", () => {
    const round = newRound(1);
    until(round, 99);
    const { points } = round;
    round.power = FULL;
    hit(round, 4);
    expect(slam(round)).toBe(false);
    step(round);
    expect(round).toMatchObject({ over: true, points, told: [] });
  });

  it("says every twenty seconds that it goes faster", () => {
    const round = newRound(3);
    const hand = newHand(SKILLS.good, 3);
    const waves = until(round, 61, () => plays(round, hand)).filter((t) => t.what === "wave");
    expect(waves).toEqual([2, 3, 4].map((wave) => ({ what: "wave", wave })));
  });
});

describe("a bonk", () => {
  it("is worth more the higher he is, and twice for the chief", () => {
    const worth = (who: Who, up: number) => {
      const round = there([4, who, up]);
      hit(round, 4);
      return round.points;
    };
    expect([0.2, 0.5, 0.75, 0.95].map((up) => worth("cop", up))).toEqual([10, 20, 50, 100]);
    expect(worth("chief", 0.95)).toBe(200);
    expect(BANDS.map(({ from }) => bandOf(from))).toEqual([0, 1, 2, 3]);
  });

  it("wants two for a helmet", () => {
    const round = there([4, "riot", 0.75]);
    hit(round, 4);
    expect(what(round)).toEqual(["helmet"]);
    expect(round.heads[4]?.up).toBeCloseTo(0.4);
    hit(round, 4);
    expect(what(round)).toEqual(["helmet", "bonk"]);
    expect(round.points).toBe(25 + 10);
  });

  it("makes all others slip when he was nearly out, but not the nurse", () => {
    const round = there([4, "cop", 0.95], [0, "cop", 0.8], [1, "nurse", 0.8]);
    hit(round, 4);
    expect(round.heads[0]?.up).toBeCloseTo(0.5);
    expect(round.heads[1]?.up).toBe(0.8);
    expect(what(round)).toEqual(["bonk", "shock"]);
  });

  it("on nobody ends the row and costs nothing else", () => {
    const round = there([4, "cop", 0.5]);
    Object.assign(round, { row: 9, points: 70 });
    hit(round, 3);
    expect(round).toMatchObject({ row: 0, whiffs: 1, points: 70 });
    // And a hole that does not exist is nothing at all.
    hit(round, 9);
    hit(round, -1);
    expect(round.whiffs).toBe(1);
  });
});

describe("the nurse", () => {
  it("costs points when you hit her, never below nothing", () => {
    const round = there([4, "nurse", 0.5]);
    Object.assign(round, { points: 30, row: 9 });
    hit(round, 4);
    expect(round).toMatchObject({ points: 0, row: 0, ouches: 1 });
    expect(what(round)).toEqual(["ouch"]);
  });

  it("is safe from a hammer that was on its way before she came", () => {
    const round = there();
    round.heads[4] = headOf("nurse", 0.3, { age: HER_GRACE - 0.05 });
    hit(round, 4);
    expect(what(round)).toEqual(["whiff"]);
    expect(round.heads[4]).not.toBeNull();
  });

  it("shows her whole face at once, and a policeman only his cap", () => {
    const [her, him] = (["nurse", "cop"] as const).map((who) => {
      const round = there();
      round.heads[4] = headOf(who, 0, { age: 0 });
      until(round, 0.17);
      return round.heads[4]?.up ?? 0;
    });
    expect(her).toBeGreaterThan(0.38);
    expect(him).toBeLessThan(0.2);
  });

  it("brings a heart back when she gets out, and never a fourth", () => {
    const round = there();
    round.hearts = 2;
    for (let k = 0; k < 2; k++) {
      round.heads[4] = headOf("nurse", 0.999, { speed: 1 });
      until(round, round.time + 0.02);
      expect(round.hearts).toBe(3);
    }
    expect(round).toMatchObject({ points: 100, cured: 2 });
  });
});

describe("somebody who gets out", () => {
  it("costs a heart and gives a moment to breathe, and the third ends it", () => {
    const round = there([0, "cop", 0.7]);
    for (const left of [2, 1, 0]) {
      round.heads[4] = headOf("cop", 0.999, { speed: 1 });
      until(round, round.time + 0.02);
      expect(round.hearts).toBe(left);
    }
    expect(round.heads[0]?.up).toBeCloseTo(0.2);
    expect(round.over).toBe(true);
  });
});

describe("the big one", () => {
  it("is loaded by who is worth 50 or more", () => {
    const round = there();
    for (const [up, power] of [
      [0.3, 0],
      [0.5, 0],
      [0.7, 1],
      [0.95, 3],
      [0.95, 5],
      [0.95, 7],
      [0.95, FULL],
      [0.95, FULL],
    ] as const) {
      round.heads[4] = headOf("cop", up);
      hit(round, 4);
      expect(round.power).toBe(power);
    }
    expect(what(round).filter((w) => w === "full")).toHaveLength(1);
  });

  it("hits everybody at once, helmet or not, and the nurse ducks", () => {
    const round = there([0, "cop", 0.2], [1, "riot", 0.75], [2, "nurse", 0.7], [8, "chief", 0.9]);
    expect(slam(round)).toBe(false);
    round.power = FULL;
    expect(slam(round)).toBe(true);
    expect(round).toMatchObject({ points: 10 + 50 + 200, bonks: 3, power: 0, slams: 1 });
    expect(round.heads.filter(Boolean).map((h) => h?.who)).toEqual(["nurse"]);
    const [told] = round.told;
    expect(told?.what === "slam" && told.hits.map((h) => h.hole)).toEqual([0, 1, 8]);
  });

  it("does not come down on nobody, so you never lose it", () => {
    const round = there([2, "nurse", 0.7]);
    round.power = FULL;
    expect(slam(round)).toBe(false);
    expect(round.power).toBe(FULL);
  });
});

describe("the lesson", () => {
  it("has one who waits for you, then the nurse, and then it is real", () => {
    const round = newRound(4, { lesson: true });
    const told = until(round, 9);
    // He never gets out, however long you wait.
    expect(told).toEqual([{ what: "peek", hole: 4, who: "cop", id: 1 }]);
    expect(round.heads[4]?.up).toBeCloseTo(0.94);
    hit(round, 4);
    expect(round.points).toBe(100);
    const next = until(round, 20);
    expect(next.map((t) => t.what)).toEqual(
      expect.arrayContaining(["bonk", "peek", "cured", "begins"]),
    );
    expect(round.lesson).toBeNull();
    expect(round.begins).toBeGreaterThan(9);
    const real = next.findIndex((t) => t.what === "begins");
    expect(next.slice(0, real).filter((t) => t.what === "out")).toEqual([]);
  });

  it("lets him come again when you hit too early, three times at most", () => {
    const round = newRound(4, { lesson: true });
    const told = until(round, 30, () => {
      const head = round.heads[4];
      if (head?.who === "cop" && round.lesson && head.up > 0.25) hit(round, 4);
    });
    const inLesson = told.slice(
      0,
      told.findIndex((t) => t.what === "begins"),
    );
    expect(inLesson.filter((t) => t.what === "bonk")).toHaveLength(3);
  });
});
