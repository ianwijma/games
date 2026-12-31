/**
 * Two tables that no other test reads in full, as they were on the day somebody stored them: the games that every arcade and casino
 * has, and the headquarters of the police with who works there. All kinds of shops are in `kinds.test.ts`.
 *
 * Red here means: somebody plays, walks or stands somewhere else than before. When that is what you want, write the new value here.
 */
import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { BETS, PLAYED } from "./games/played";
import { STATION_PLANS } from "./stationplans";

/** All that is in it, with its fields in their order. */
const codeOf = (what: unknown) =>
  createHash("sha256").update(JSON.stringify(what)).digest("hex").slice(0, 12);

describe("the games that every place has", () => {
  test("in an arcade, the widest first", () => {
    expect(PLAYED.map((game) => game.join(" "))).toEqual([
      "derby horserace",
      "bandit",
      "claw claws giantclaw",
      "pusher roundpusher pennycarousel",
      "arcadegame racer racers moto",
      "hammer",
      "lightgun gunbooth",
    ]);
  });

  test("in a casino, those with a dealer first", () => {
    expect(BETS.map((game) => game.join(" "))).toEqual([
      "craps",
      "poker",
      "blackjack",
      "baccarat",
      "roulette robotroulette",
      "sicbo",
      "moneywheel",
      "derby horserace",
      "pusher",
      "bandit slot slotring",
    ]);
  });
});

describe("the headquarters of the police", () => {
  const plan = STATION_PLANS.find((p) => p.id === "headquarters");
  const { floors = [], ...rest } = plan ?? {};

  test("what it is, and how it fits in a building", () => {
    expect(codeOf(rest)).toBe("3ebc5b197783");
  });

  test.each([
    [0, "the ground floor", [54, "e48c364e9362", "d30dc08b6e3c"]],
    [1, "one floor up", [35, "33b21b4bc9b6", "b5e7dfff213d"]],
    [2, "the cellar", [11, "34fe0e539128", "c359cd136871"]],
  ])("floor %i, %s: how many are there, what they do and what it looks like", (n, _, was) => {
    const { jobs = [], ...drawing } = floors[n] ?? {};
    expect([jobs.length, codeOf(jobs), codeOf(drawing)]).toEqual(was);
  });
});
