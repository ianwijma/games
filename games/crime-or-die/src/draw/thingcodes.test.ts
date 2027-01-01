/**
 * What stands in the shops, the hospitals, the hotels, the banks and the police stations, as it is drawn: everything in many states, with
 * other dice, another clock and another size. In `thingcodes.json` stands for each how many calls that takes and a code for all of them.
 * What people play with has its own pins: `gamethings.test.ts`.
 *
 * Whoever only moves this code changes none of them. When a change is meant, its new code goes into that file in the same commit: the
 * test says it. A new thing gets a line in there too.
 */
import { expect, test } from "vitest";
import { THING_SIZE, type ThingName } from "../shops/kind";
import games from "./gamethings.json";
import { drawThing } from "./shopthings";
import { codeOfStates, nth } from "./testcalls";
import pins from "./thingcodes.json";

const STATES = 30;
const TONES = [
  [200, 60, 60],
  [60, 60, 200],
  [60, 160, 60],
] as const;

test("everything that stands in a room is drawn as it was", () => {
  const names = (Object.keys(THING_SIZE) as ThingName[]).filter((name) => !(name in games));
  const now = names.map((name) => {
    const [long, deep] = THING_SIZE[name];
    const code = codeOfStates(STATES, (s, k) => {
      // Shelves and counters are made to measure.
      const size: [number, number] = [
        long * nth(k, 1, 1, 0.6, 1.9),
        deep * nth(k, 1, 1, 1, 1.3, 1),
      ];
      const one = nth(k, undefined, undefined, 1, undefined, 2, undefined, 0);
      drawThing(name, s.at(0, 0), size, (k * 0.618 + 0.13) % 1, TONES, one, (k * 7.31) % 60);
    });
    return [name, code];
  });
  expect(Object.fromEntries(now)).toEqual(pins);
});
