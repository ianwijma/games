/** The few words for who never saw a race machine: when they come, and that nobody hears them for ever. */
import { describe, expect, test } from "vitest";
import { hintFor, knownFrom } from "./help";

const at = (more: Partial<Parameters<typeof hintFor>[0]>) =>
  hintFor({
    ...{ way: "jump", stage: "bet", bets: true, put: 0, tick: 0, rides: false, did: false },
    ...more,
  })?.id ?? null;

describe("the first race", () => {
  test("first who to bet on, then the button, and on the way what they can do", () => {
    expect(at({})).toBe("bet");
    expect(at({ put: 25 })).toBe("go");
    const runs = { stage: "race", bets: false, put: 25, rides: true } as const;
    expect([0, 3, 4, 24, 25].map((tick) => at({ ...runs, tick }))).toEqual([
      ...[null, null, "take", "take", null],
    ]);
    expect(at({ ...runs, tick: 8, way: "tricks" })).toBe("trick");
  });
  test("nothing for who did it already, who has no bet, and who waits for the others", () => {
    const runs = { stage: "race", bets: false, put: 25, tick: 9 } as const;
    expect(at({ ...runs, rides: true, did: true })).toBeNull();
    expect(at({ ...runs, rides: false })).toBeNull();
    expect(at({ put: 25, bets: false })).toBeNull();
    expect(at({ stage: "home", bets: false, put: 25 })).toBeNull();
  });
});

test("what this browser keeps can be anything", () => {
  const nobody = { jump: false, tricks: false };
  for (const text of [null, "", "{", "7", '{"jump":true}', '["key"]']) {
    expect(knownFrom(text)).toEqual(nobody);
  }
  expect(knownFrom('["tricks"]')).toEqual({ jump: false, tricks: true });
});
