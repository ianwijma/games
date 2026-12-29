/** What the phone says by itself once the quota is there, and when a friend wants the day to end (feedback 278). */
import { describe, expect, test } from "vitest";
import { cardOf, listed } from "./card";
import type { Run } from "./run";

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

test("names in a row", () => {
  expect(listed(mates("Ann"))).toBe("Ann");
  expect(listed(mates("Ann", "Bo", "Cy"))).toBe("Ann, Bo and Cy");
});
