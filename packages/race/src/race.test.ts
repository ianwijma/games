import { describe, expect, it } from "vitest";
import { courseOf, everybody, LENGTHS, TICK } from "./course";
import { CROOKS } from "./crooks";
import { luck } from "./luck";
import { chancesNow, type Race, standing, startRace, throwBanana, tickOn, windUp } from "./race";
import { order, poseAt } from "./show";
import { VOICES } from "./sound";

const run = (seed: number, ticks = Infinity): Race => {
  const race = startRace(courseOf(seed));
  const roll = luck(seed + 1);
  while (!race.first && race.ticks.length <= ticks) tickOn(race, roll);
  return race;
};
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

describe("a race", () => {
  it("is the same for the same numbers", () => {
    expect(run(7)).toEqual(run(7));
    expect(run(7).ticks).not.toEqual(run(8).ticks);
  });

  it("ends, in about as many seconds as was asked for", () => {
    for (const [long, seconds] of Object.entries(LENGTHS)) {
      for (let seed = 0; seed < 12; seed++) {
        const race = startRace(courseOf(seed, long as keyof typeof LENGTHS));
        const roll = luck(seed);
        while (!race.first) tickOn(race, roll);
        const took = race.first.at * TICK;
        expect(took).toBeGreaterThan(seconds * 0.7);
        expect(took).toBeLessThan(seconds * 1.15);
      }
    }
  });

  it("has all its things on the track, apart from each other", () => {
    for (let seed = 0; seed < 200; seed++) {
      const { traps, length } = courseOf(seed);
      for (const [k, { cell }] of traps.entries()) {
        expect(cell).toBeGreaterThan((traps[k - 1]?.cell ?? 0) + 9);
        expect(cell).toBeLessThan(length - 9);
      }
    }
  });

  it("shows who is first at the moment that they are", () => {
    for (let seed = 0; seed < 60; seed++) {
      const race = run(seed);
      const { who, at } = race.first as { who: number; at: number };
      const poses = everybody.map((k) => poseAt(race, k, at + 0.001));
      expect(poses[who]?.home).toBeGreaterThanOrEqual(0);
      // Somebody else may be there at the very same moment: then luck chose one of them.
      const together = poses.filter((p) => p.home >= 0).length;
      if (together === 1) expect(order(poses)[0]).toBe(who);
      expect(everybody.some((k) => poseAt(race, k, at - 0.01).home >= 0)).toBe(false);
    }
  });

  it("never lets anybody run back, or away from the cop", () => {
    for (let seed = 0; seed < 30; seed++) {
      const race = run(seed);
      for (const who of everybody) {
        for (let k = 1; k < race.ticks.length; k++) {
          const [before, after] = [race.ticks[k - 1]?.[who], race.ticks[k]?.[who]];
          expect(after?.cell).toBeGreaterThanOrEqual(before?.cell ?? 0);
          if (before?.caught) expect(after).toEqual(before);
        }
      }
    }
  });
});

describe("the chances", () => {
  it("are 1 together, but for the small chance that the cop gets all six", () => {
    for (let seed = 0; seed < 8; seed++) {
      for (const ticks of [0, 40]) {
        const all = sum(chancesNow(run(seed, ticks)));
        expect(all).toBeLessThan(1 + 1e-6);
        expect(all).toBeGreaterThan(0.99);
      }
    }
  });

  it("are what really happens when the rest is run many times", () => {
    const times = 1200;
    for (const [seed, ticks] of [
      [3, 0],
      [12, 30],
      [21, 52],
    ] as const) {
      const race = run(seed, ticks);
      // With a banana and an extra turn in it, because those change the chances halfway.
      if (ticks === 30) throwBanana(race, 2);
      if (ticks === 52) windUp(race, 4);
      const said = chancesNow(race);
      const roll = luck(seed * 100);
      const wins = everybody.map(() => 0);
      for (let n = 0; n < times; n++) {
        const copy: Race = { ...race, ticks: [[...standing(race)]], happened: [], first: null };
        copy.ticks = [...race.ticks.slice(0, -1), [...standing(race)]];
        while (!copy.first) tickOn(copy, roll);
        const { who } = copy.first as { who: number };
        if (who >= 0) wins[who] = (wins[who] as number) + 1;
      }
      for (const who of everybody) {
        const chance = said[who] as number;
        const error = Math.sqrt((chance * (1 - chance)) / times);
        expect(Math.abs((wins[who] as number) / times - chance)).toBeLessThan(4 * error + 0.002);
      }
    }
  });

  it("are on average the same one tick later, so nobody gains by waiting", () => {
    const race = run(14, 40);
    const now = chancesNow(race);
    const roll = luck(5);
    const many = 70;
    const [sum, squares] = [everybody.map(() => 0), everybody.map(() => 0)];
    for (let n = 0; n < many; n++) {
      const copy: Race = { ...race, ticks: [...race.ticks], happened: [] };
      tickOn(copy, roll);
      for (const [who, chance] of chancesNow(copy).entries()) {
        sum[who] = (sum[who] as number) + chance;
        squares[who] = (squares[who] as number) + chance * chance;
      }
    }
    for (const who of everybody) {
      const mean = (sum[who] as number) / many;
      const error = Math.sqrt(Math.max(0, (squares[who] as number) / many - mean * mean) / many);
      expect(Math.abs(mean - (now[who] as number))).toBeLessThan(4 * error + 0.0005);
    }
  });

  it("get worse with a banana and better with an extra turn", () => {
    for (const seed of [2, 5, 9]) {
      const race = run(seed, 20);
      const before = chancesNow(race);
      const who = before.indexOf(Math.max(...before));
      expect(throwBanana(race, who)).toBe(true);
      // One at a time on a lane.
      expect(throwBanana(race, who)).toBe(false);
      const less = chancesNow(race)[who] as number;
      expect(less).toBeLessThan(before[who] as number);
      expect(windUp(race, who)).toBe(true);
      expect(chancesNow(race)[who]).toBeGreaterThan(less);
    }
  });

  it("let nobody have no chance, or be sure of it, before it begins", () => {
    for (let seed = 0; seed < 25; seed++) {
      for (const chance of chancesNow(run(seed, 0))) {
        expect(chance).toBeGreaterThan(0.004);
        expect(chance).toBeLessThan(0.75);
      }
    }
  });
});

describe("the crooks and their sounds", () => {
  it("are six, and none of them is good at everything", () => {
    expect(CROOKS).toHaveLength(6);
    for (const { falls } of CROOKS) expect(Math.max(...Object.values(falls))).toBeGreaterThan(0.12);
  });

  it("have samples that a speaker can play", () => {
    for (const voice of Object.values(VOICES)) {
      if (typeof voice !== "function") continue;
      const samples = voice(24000, 1);
      expect(samples.length).toBeGreaterThan(1000);
      expect(samples.every((s) => Math.abs(s) <= 1)).toBe(true);
    }
  });
});
