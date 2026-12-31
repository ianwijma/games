/** The list of the message. That its bytes are the same: `packets.test.ts`. */
import { describe, expect, test } from "vitest";
import type { Packs, WirePart } from "./part";
import { type LeftOut, PARTS } from "./parts";
import type { Near } from "./wire";

describe("the list of the message", () => {
  test("has every piece of wire.ts at most once, and where the player is first", () => {
    const pieces = PARTS.flatMap((part) => ("today" in part ? [part.today] : []));
    expect(new Set(pieces).size).toBe(pieces.length);
    // All others measure from there.
    expect(PARTS[0]).toEqual({ today: "player" });
  });

  test("does not compile when something that a page has to know is in no part of it", () => {
    type Others = Packs<Exclude<keyof Near, "race">>;
    // @ts-expect-error: the race is missing. When this line is an error, nobody hears any more what they forgot.
    const forgot: Record<LeftOut<readonly [Others]>, never> = {};
    const back: Record<LeftOut<readonly [Others, { today: "race" }]>, never> = {};
    const moved: Record<LeftOut<readonly [WirePart<"race">, Others]>, never> = {};
    expect([forgot, back, moved]).toEqual([{}, {}, {}]);
  });
});
