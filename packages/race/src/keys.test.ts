import { describe, expect, it } from "vitest";
import { courseOf, everybody } from "./course";
import { KEYS, type Spring, springsOf, startKeys, strain, tickKeys, turnKey } from "./keys";
import { luck } from "./luck";
import { standing } from "./race";
import { type Deed, replay, type Script } from "./replay";

const draws = (many: number, seed = 1) => {
  const roll = luck(seed);
  return Array.from({ length: many }, () => Math.floor(roll() * 2 ** 24));
};
const script = (more: Partial<Script> = {}): Script => ({
  course: courseOf(5),
  ...{ luck: draws(90), deeds: [] },
  ...more,
});

describe("a race out of a few numbers", () => {
  it("is always the same one, and the first part of it does not change by what comes later", () => {
    const whole = replay(script());
    expect(replay(script())).toEqual(whole);
    expect(whole.first).not.toBeNull();
    for (const ticks of [0, 1, 17, 40]) {
      expect(replay(script(), ticks).ticks).toEqual(whole.ticks.slice(0, ticks + 1));
      expect(replay(script({ luck: draws(90).slice(0, ticks) })).ticks).toHaveLength(ticks + 1);
    }
  });

  it("is only another one for who gets a banana", () => {
    const deeds: Deed[] = [
      [20, 2, 0, 0],
      [31, 4, 1, 0],
    ];
    const [before, after] = [replay(script()), replay(script({ deeds }))];
    expect(after.thrown[2]).toHaveLength(1);
    expect(after.happened).toContainEqual({ at: 31, what: "wound", who: 4 });
    for (const who of [0, 1, 3, 5]) {
      expect(after.ticks.map((t) => t[who])).toEqual(before.ticks.map((t) => t[who]));
    }
  });

  it("is only another one for whose key is turned", () => {
    const keys = { seed: 8, wound: [10, null, 10, null, null, null] };
    const deeds: Deed[] = [[14, 0, 2, 3]];
    const [before, after] = [replay(script({ keys })), replay(script({ keys, deeds }))];
    for (const who of [1, 2, 3, 4, 5]) {
      expect(after.ticks.map((t) => t[who])).toEqual(before.ticks.map((t) => t[who]));
    }
    expect(after.ticks[15]?.[0]?.cell).toBe(after.ticks[14]?.[0]?.cell);
    expect(before.ticks[15]?.[0]?.cell).toBeGreaterThan(before.ticks[14]?.[0]?.cell ?? 0);
  });
});

describe("a spring", () => {
  it("creaks before it breaks, and is empty then", () => {
    const spring: Spring = { ...(springsOf(3)[0] as Spring), turns: 0, limit: 15 };
    const roll = luck(2);
    const heard: number[] = [];
    for (let k = 0; k < 15; k++) {
      expect(turnKey(spring, roll)).toBe(false);
      heard.push(strain(spring));
    }
    expect(heard.slice(0, 11).every((s) => s === 0)).toBe(true);
    expect(heard.slice(-4)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(turnKey(spring, roll)).toBe(true);
    expect(spring.turns).toBe(0);
  });

  it("can take another number of turns in every race, between the least and the most", () => {
    const seen = new Set(
      Array.from({ length: 60 }, (_, seed) => springsOf(seed).map((s) => s.limit)).flat(),
    );
    expect(Math.min(...seen)).toBe(KEYS.limit[0]);
    expect(Math.max(...seen)).toBe(KEYS.limit[1]);
  });

  it("runs down, and then a crook stands still until the cop has it", () => {
    const race = startKeys(courseOf(2), 4, [6, null, null, null, null, null]);
    const roll = luck(9);
    const none = everybody.map(() => 0);
    for (let k = 0; k < 60; k++) tickKeys(race, roll, none);
    expect(race.springs[0]?.turns).toBe(0);
    expect(standing(race)[0]?.caught).toBe(true);
  });

  it("rewards who listens: not the careful one, and not the greedy one", () => {
    /** Winds until it creaks so much, and again when so little is left. */
    const wins = (stop: (s: Spring) => boolean) => {
      let won = 0;
      for (let seed = 0; seed < 260; seed++) {
        const own = springsOf(seed)[0] as Spring;
        const [spring, roll] = [{ ...own, turns: 0 }, luck(seed + 7)];
        let first = 0;
        while (!stop(spring) && first < 40) {
          first++;
          if (turnKey(spring, roll)) break;
        }
        const race = startKeys(courseOf(seed), seed, [first, null, null, null, null, null]);
        while (!race.first && race.ticks.length < 160) {
          const now = race.springs[0] as Spring;
          const winds = now.turns < 5 || (now.stood && !stop(now));
          tickKeys(race, roll, [winds ? 2 : 0]);
        }
        if (race.first?.who === 0) won++;
      }
      return won / 260;
    };
    const [careful, listens, greedy] = [
      wins((s) => s.turns >= 9),
      wins((s) => strain(s) >= 0.5),
      wins((s) => s.turns >= 21),
    ];
    expect(listens).toBeGreaterThan(careful + 0.08);
    expect(listens).toBeGreaterThan(greedy + 0.04);
  });
});
