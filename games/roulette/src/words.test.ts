/** Who sits there, and how it is said. */
import { describe, expect, it } from "vitest";
import { CREW } from "./crew";
import { COLOURS } from "./look";
import { endText, lettersFor, short } from "./words";

describe("everybody", () => {
  it("has a colour and letters of their own", () => {
    expect(new Set(COLOURS).size).toBeGreaterThanOrEqual(20);
    const names = CREW.map((g) => g.name);
    expect(new Set(lettersFor(names)).size).toBe(names.length);
    expect(lettersFor(["Sam", "Sam", "sam", "S"])[0]).toBe("S");
    expect(lettersFor([""])).toEqual(["?"]);
  });

  it("reads who has won", () => {
    expect(endText([10, 40, 20], 1, ["a", "b", "c"])).toBe("You have the most");
    expect(endText([10, 40, 20], 0, ["a", "b", "c"])).toBe("b has the most");
    expect(endText([40, 40, 20], 0, ["a", "b", "c"])).toBe("You share the first place");
    expect(endText([1240], 0, ["a"])).toBe("You have $1,240");
  });

  it("reads short amounts, never more than there is", () => {
    const all = [5, 250, 999, 1000, 2500, 2590, 73_480, 99_990, 100_000, 1_234_567].map(short);
    const right = ["5", "250", "999", "1k", "2.5k", "2.5k", "73.4k", "99.9k", "100k", "1234k"];
    expect(all).toEqual(right);
  });
});
