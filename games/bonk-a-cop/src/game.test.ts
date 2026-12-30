import { HAMMERS, HATS, newHand, newRound, plays, SKILLS, step } from "@games/bonk";
import { createKept } from "@games/react/solo";
import { describe, expect, it } from "vitest";
import { bestOf, finish, id, newGame, readGame, todaysSeed } from "./game";
import { count, GOALS, newTally, type Tally, textOf } from "./goals";
import { FIRST, listOf, MACHINES, PRIZES, take } from "./prizes";

const tally = (more: Partial<Tally>): Tally => ({ ...newTally(), ...more });
function box(game?: unknown) {
  const all = new Map<string, string>();
  const area = {
    getItem: (key: string) => all.get(key) ?? null,
    setItem: (key: string, value: string) => void all.set(key, value),
  };
  const kept = createKept(`games:${id}`, 1, () => area);
  if (game !== undefined) kept.write(game as object);
  return kept;
}

describe("goals", () => {
  it("get harder: the same thing never asks less later on, and no two are the same", () => {
    const most = new Map<string, number>();
    for (const { kind, n } of GOALS) {
      expect(n, kind).toBeGreaterThan(most.get(kind) ?? 0);
      most.set(kind, n);
    }
    expect(new Set(GOALS.map(textOf)).size).toBe(GOALS.length);
    // Every kind of thing is asked for, or nobody needed to count it.
    expect(new Set(GOALS.map((g) => g.kind))).toEqual(new Set(Object.keys(newTally())));
  });

  it("count what really happens in a round", () => {
    const round = newRound(6);
    const hand = newHand(SKILLS.good, 6);
    const sum = newTally();
    let streak = 0;
    let slams = 0;
    while (!round.over && round.time < 70) {
      plays(round, hand);
      step(round);
      slams += round.told.filter((t) => t.what === "slam").length;
      streak = count(sum, round, round.told, true, streak);
      round.told = [];
    }
    expect(sum).toMatchObject({ points: round.points, bonks: round.bonks, today: round.points });
    expect(sum.lasts).toBeGreaterThan(0);
    // What the big one hits for 100 is no hit at the last moment of yours.
    expect(sum.lasts).toBeLessThanOrEqual(round.grades[3]);
    expect(sum).toMatchObject({ slams, cured: round.cured });
    expect(slams).toBeGreaterThan(0);
    expect(sum.under).toBeGreaterThan(1);
    expect(sum.seconds).toBe(Math.floor(round.time));
  });

  it("a row for 100 ends with one for less, and with the nurse", () => {
    const round = newRound(1);
    const hits = (...grades: (0 | 3)[]) =>
      grades.map((grade) => ({
        ...{ what: "bonk", hole: 0, who: "cop", id: 1, up: 0.9, grade, points: 10 },
      })) as Parameters<typeof count>[2];
    const sum = newTally();
    let row = count(sum, round, hits(3, 3, 0, 3), false, 0);
    expect([row, sum.streak, sum.lasts]).toEqual([1, 2, 3]);
    row = count(sum, round, [{ what: "ouch", hole: 0, id: 2, up: 0.5, points: 0 }], false, row);
    expect(row).toBe(0);
    expect(sum.today).toBe(0);
  });

  it("does not count the lesson in the seconds", () => {
    const round = newRound(1, { lesson: true });
    round.lesson = null;
    Object.assign(round, { time: 21.5, begins: 9 });
    const sum = newTally();
    count(sum, round, [], false, 0);
    expect([sum.seconds, sum.clean]).toEqual([12, 12]);
    round.out = 1;
    round.time = 30;
    count(sum, round, [], false, 0);
    expect([sum.seconds, sum.clean]).toEqual([21, 12]);
  });
});

describe("the shelf", () => {
  it("has a first one of every kind, and everything else has a number of its own", () => {
    for (const what of ["hammer", "hat", "machine"] as const) {
      const [first, ...others] = listOf(what);
      expect(first).toMatchObject({ id: FIRST[what], at: 0 });
      expect(others.every((p) => p.at > 0)).toBe(true);
    }
    const at = PRIZES.map((p) => p.at).filter((n) => n > 0);
    expect(new Set(at).size).toBe(at.length);
    expect(PRIZES).toHaveLength(
      [HAMMERS, HATS, MACHINES].reduce((n, all) => n + Object.keys(all).length, 0),
    );
  });

  it("gives only what is yours, and everything to who tries a preview", () => {
    expect(take(FIRST, "hammer", "gold", 100)).toEqual(FIRST);
    expect(take(FIRST, "hammer", "gold", 7_500).hammer).toBe("gold");
    expect(take(FIRST, "hammer", "gold", 0, true).hammer).toBe("gold");
    expect(take(FIRST, "hat", "gold", 9_999, true)).toEqual(FIRST);
  });

  it("has something new after the first round, and never a long time nothing", () => {
    const at = PRIZES.map((p) => p.at).filter((n) => n > 0);
    expect(at[0]).toBeLessThan(40);
    for (const [k, n] of at.entries()) {
      if (k > 0) expect(n - (at[k - 1] as number)).toBeLessThanOrEqual(1_500);
    }
  });
});

describe("after a round", () => {
  it("writes down what is new, and never calls the first one a record", () => {
    const game = newGame();
    const first = finish(game, null, tally({ points: 700, bonks: 20 }));
    expect(first).toMatchObject({ record: false, goals: [], gave: 0, prizes: [] });
    const news = finish(game, null, tally({ points: 900, bonks: 30, lasts: 1 }));
    // Two goals: hit somebody for 100, and 25 in one round.
    expect(news).toMatchObject({ record: true, goals: [0, 1], gave: 20 });
    expect(news.prizes.map((p) => p.id)).toEqual(["party", "squeaky"]);
    expect(game).toMatchObject({ best: 900, bonks: 70, rounds: 2, done: [0, 1] });
  });

  it("keeps the round of today apart, and forgets it the next day", () => {
    const game = newGame();
    finish(game, null, tally({ points: 5_000 }));
    finish(game, "2026-12-30", tally({ points: 800 }));
    finish(game, "2026-12-30", tally({ points: 600 }));
    expect(bestOf(game, "2026-12-30")).toBe(800);
    expect(bestOf(game, "2026-12-31")).toBe(0);
    expect(finish(game, "2026-12-31", tally({ points: 100 })).record).toBe(false);
    expect(game.best).toBe(5_000);
    expect(todaysSeed("2026-12-30")).not.toBe(todaysSeed("2026-12-31"));
  });
});

describe("what is kept", () => {
  it("comes back as it was", () => {
    const game = newGame();
    finish(game, "2026-12-30", tally({ points: 900, bonks: 80, lasts: 1 }));
    game.own = take(game.own, "hat", "party", game.bonks);
    const kept = box(game);
    expect(readGame(kept)).toEqual(game);
  });

  it("begins again where it is broken, and the rest stays", () => {
    const kept = box({
      ...{ bonks: 130, best: "lots", rounds: -2, done: [1, 1, 999, "x", 0], today: { day: 4 } },
      own: { hammer: "gold", hat: "party", machine: 7 },
    });
    expect(readGame(kept)).toEqual({
      ...{ bonks: 130, best: 0, rounds: 0, done: [1, 0], today: null },
      own: { hammer: "rubber", hat: "party", machine: "wood" },
    });
    expect(readGame(kept, true).own.hammer).toBe("gold");
    expect(readGame(box())).toEqual(newGame());
    expect(readGame(box({ own: null, done: null }))).toEqual(newGame());
  });
});
