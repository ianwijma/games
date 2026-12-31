/** What the compiler says about the list of the message. That its bytes are the same, and in the same order: `packets.test.ts`. */
import { expect, test } from "vitest";
import type { WirePart } from "./part";
import type { LeftOut } from "./parts";
import type { Near } from "./wire";
import type { Packs } from "./wire/near";

test("a list of the message does not compile when something that a page has to know is in no part of it", () => {
  type Others = Packs<Exclude<keyof Near, "race">>;
  // @ts-expect-error: the race is missing. When this line is an error, nobody hears any more what they forgot.
  const forgot: Record<LeftOut<readonly [Others]>, never> = {};
  const packed: Record<LeftOut<readonly [Others, Packs<"race">]>, never> = {};
  const moved: Record<LeftOut<readonly [WirePart<"race">, Others]>, never> = {};
  expect([forgot, packed, moved]).toEqual([{}, {}, {}]);
});
