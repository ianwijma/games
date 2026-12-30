import { describe, expect, it } from "vitest";
import { hit, mostPoints, newRound, type Round, slam, type Told, type Who } from "./round";
import { KEYS } from "./run";
import { feltOf, saysOf } from "./words";

const there = (...heads: [hole: number, who: Who, up: number][]): Round => {
  const round = newRound(1);
  for (const [hole, who, up] of heads)
    round.heads[hole] = { id: hole, who, up, age: 1, helmet: who === "riot", speed: 0, stops: up };
  return round;
};
const wordsOf = (told: readonly Told[]) => told.flatMap((t) => saysOf(t)?.text ?? []);

describe("words", () => {
  it("say what a hit brought, and are big when it was one", () => {
    const round = there([4, "cop", 0.5], [5, "cop", 0.95], [6, "nurse", 0.6]);
    for (const hole of [4, 5]) hit(round, hole);
    expect(wordsOf(round.told)).toEqual(["+20", "Just in time! +100"]);
    expect(round.told.flatMap((t) => saysOf(t)?.how ?? [])).toEqual(["small", "big"]);
    round.told = [];
    hit(round, 6);
    expect(wordsOf(round.told)).toEqual(["Not her! -100"]);
  });

  it("of the big one come when it lands, and what nobody has to know says nothing", () => {
    const round = there([4, "cop", 0.5], [5, "riot", 0.7]);
    round.power = 8;
    slam(round);
    const [says] = round.told.map(saysOf);
    expect(says).toMatchObject({ text: "2 at once! +70", at: null });
    expect(says?.after).toBeGreaterThan(0.2);
    const whiff: Told = { what: "whiff", hole: 0 };
    expect([saysOf(whiff), feltOf(whiff)]).toEqual([null, null]);
  });
});

describe("keys", () => {
  it("lie as the holes do, on the left and on a block of numbers", () => {
    const rows = [
      ["KeyZ", "KeyX", "KeyC", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyW", "KeyE"],
      Array.from({ length: 9 }, (_, k) => `Numpad${k + 1}`),
    ];
    for (const row of rows)
      expect(row.map((key) => KEYS[key])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("the most that somebody can have", () => {
  it("grows with the time, and is nothing before anybody came", () => {
    expect(mostPoints(0.4)).toBe(0);
    const all = [5, 20, 60, 120].map(mostPoints);
    expect([...all].sort((a, b) => a - b)).toEqual(all);
    // Enough for the first ones in five seconds, and no more than that.
    expect(all[0]).toBeLessThan(1000);
  });
});
