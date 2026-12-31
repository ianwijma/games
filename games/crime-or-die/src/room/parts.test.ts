/** The list of the message. That its bytes are the same: `packets.test.ts`. */
import { describe, expect, test } from "vitest";
import type { Packs, WirePart } from "./part";
import { type LeftOut, PARTS } from "./parts";
import { quiet } from "./testnear";
import { type Near, NearReader, NearWriter, packNear } from "./wire";

/** The same writer or reader, but its pieces only say that it was their turn. */
function says<T extends NearWriter | NearReader>(one: T, seen: string[]): T {
  const names = Object.keys(one.today);
  const today = Object.fromEntries(names.map((name) => [name, () => seen.push(name)]));
  return Object.assign(one, { today });
}

describe("the list of the message", () => {
  test("has every piece of wire.ts once, and reads them in the order in which it packs them", () => {
    const [packs, reads]: [string[], string[]] = [[], []];
    const [w, r] = [
      says(new NearWriter(100), packs),
      says(new NearReader(packNear(quiet()).text), reads),
    ];
    for (const part of PARTS) {
      part.pack(w, quiet());
      part.read(r, quiet());
    }
    expect(reads).toEqual(packs);
    expect([...packs].sort()).toEqual(Object.keys(new NearWriter(100).today).sort());
    // All others measure from where the player is.
    expect(packs[0]).toBe("player");
  });

  test("does not compile when something that a page has to know is in no part of it", () => {
    type Others = Packs<Exclude<keyof Near, "race">>;
    // @ts-expect-error: the race is missing. When this line is an error, nobody hears any more what they forgot.
    const forgot: Record<LeftOut<readonly [Others]>, never> = {};
    const back: Record<LeftOut<readonly [Others, Packs<"race">]>, never> = {};
    const moved: Record<LeftOut<readonly [WirePart<"race">, Others]>, never> = {};
    expect([forgot, back, moved]).toEqual([{}, {}, {}]);
  });
});
