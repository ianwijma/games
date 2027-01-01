/** What the phone says by itself once the quota is there, and when a friend wants the day to end (feedback 278). */
import { describe, expect, test } from "vitest";
import type { Run } from "../play/run";
import { cardOf, listed } from "./card";

const mates = (...names: string[]) => names.map((name) => ({ id: name.toLowerCase(), name }));
const run = (more: Partial<Run> = {}): Run =>
  ({ phase: "day", day: 3, until: 900, quota: 9000, banked: 9400, yes: [], ...more }) as Run;

describe("the card of the phone", () => {
  test("says nothing as long as the quota is not there, unless they stand on NEXT DAY", () => {
    const early = run({ banked: 5800 });
    expect(cardOf(early, "ann", mates("Ann"), false, 0)).toBeNull();
    const card = cardOf(early, "ann", mates("Ann"), true, 0);
    expect(card).toMatchObject({ title: "Too early for the next day", answers: [] });
    expect(card?.about).toContain("$3,200");
  });

  test("says that the quota is hit, and lets them end the day", () => {
    const card = cardOf(run(), "ann", mates("Ann"), false, 0);
    expect(card).toMatchObject({ title: "Quota hit!", about: "You can call it a day early" });
    expect(card?.answers.map(([, does]) => does)).toEqual(["yes", "away"]);
    expect(cardOf(run(), "ann", mates("Ann", "Bo"), false, 0)?.about).toContain("You can all");
  });

  test("warns about cash that is not in the bank", () => {
    expect(cardOf(run(), "ann", mates("Ann"), false, 1250)?.about).toContain("$1,250");
  });

  test("tells the others who wants to end it, and they can say yes", () => {
    const all = mates("Ann", "Bo", "Cy");
    const one = cardOf(run({ yes: ["bo"] }), "ann", all, false, 0);
    expect(one).toMatchObject({ title: "Bo calls it a day" });
    expect(one?.about).toContain("1 of 3");
    const two = cardOf(run({ yes: ["bo", "cy"] }), "ann", all, false, 0);
    expect(two).toMatchObject({ title: "Bo and Cy call it a day" });
    // Another card, so it comes up again.
    expect(two?.key).not.toBe(one?.key);
    const mine = cardOf(run({ yes: ["bo"] }), "bo", all, false, 0);
    expect(mine).toMatchObject({ about: "Waiting for Ann and Cy" });
    expect(mine?.answers.map(([, does]) => does)).toEqual(["back"]);
  });

  test("only by day, and not before the clock runs", () => {
    for (const more of [{ phase: "night" }, { phase: "wait" }, { until: 0 }] as Partial<Run>[]) {
      expect(cardOf(run(more), "ann", mates("Ann"), true, 0)).toBeNull();
    }
  });
});

describe("word by word", () => {
  const LEFT = ". The $1,250 on you is not in the bank yet";
  const all = mates("Ann", "Bo", "Cy");
  const ENDS = [
    ["End the day", "yes"],
    ["Keep going", "away"],
  ];
  const ASKS = [
    ["Me too", "yes"],
    ["Not yet", "away"],
  ];

  test("the quota is there, for one and for more of them", () => {
    expect(cardOf(run(), "ann", mates("Ann"), false, 1250.4)).toEqual({
      ...{ key: "made 3", title: "Quota hit!", answers: ENDS },
      about: `You can call it a day early${LEFT}`,
    });
    expect(cardOf(run({ day: 4 }), "ann", mates("Ann", "Bo"), false, 0.99)).toEqual({
      ...{ key: "made 4", title: "Quota hit!", answers: ENDS },
      about: "You can all call it a day early",
    });
    expect(cardOf(run(), "ann", mates("Ann"), false, 1)?.about).toMatch(/The \$1 on you/);
  });

  test("they stand on NEXT DAY", () => {
    expect(cardOf(run(), "ann", all, true, 1250)).toEqual({
      ...{ key: "stands 3", title: "Call it a day?", answers: [] },
      about: `Stay here for a moment to end day 3${LEFT}`,
    });
    expect(cardOf(run({ banked: 5800.4 }), "ann", all, true, 1250)).toEqual({
      ...{ key: "early 3", title: "Too early for the next day", answers: [] },
      about: "$3,200 to go for the quota",
    });
  });

  test("one of the others wants it, and then the second: also for who stands there already", () => {
    expect(cardOf(run({ yes: ["cy"] }), "ann", all, true, 1250)).toEqual({
      ...{ key: "asks 3 cy", title: "Cy calls it a day", answers: ASKS },
      about: `1 of 3 want to go to the next day${LEFT}`,
    });
    expect(cardOf(run({ yes: ["cy", "bo"] }), "ann", all, false, 0)).toEqual({
      ...{ key: "asks 3 bo cy", title: "Bo and Cy call it a day", answers: ASKS },
      about: "2 of 3 want to go to the next day",
    });
    // Whoever is not connected has no say.
    expect(cardOf(run({ yes: ["di"] }), "ann", all, false, 0)?.key).toBe("made 3");
  });

  test("they want it themselves: for whom they wait, and for nobody it is over in a moment", () => {
    const answers = [["Not yet after all", "back"]];
    expect(cardOf(run({ yes: ["ann"] }), "ann", all, true, 1250)).toEqual({
      ...{ key: "mine 3 2", title: "You call it a day", about: "Waiting for Bo and Cy", answers },
    });
    expect(cardOf(run({ yes: ["ann", "bo"] }), "ann", all, false, 0)).toEqual({
      ...{ key: "mine 3 1", title: "You call it a day", about: "Waiting for Cy", answers },
    });
    expect(cardOf(run({ yes: ["cy", "ann", "bo"] }), "ann", all, false, 0)).toBeNull();
    expect(cardOf(run({ yes: ["ann"] }), "ann", mates("Ann"), false, 0)).toBeNull();
  });
});

test("names in a row", () => {
  expect(listed([])).toBe("");
  expect(listed(mates("Ann", "Bo"))).toBe("Ann and Bo");
  expect(listed(mates("Ann"))).toBe("Ann");
  expect(listed(mates("Ann", "Bo", "Cy"))).toBe("Ann, Bo and Cy");
});
