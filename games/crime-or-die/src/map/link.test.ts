/**
 * Links that people have, by the version of the map maker that wrote them. What one of those says stays the same for ever: an older link
 * gets no island that it does not know. Whole maps of such links are in `map.test.ts` and `room/kept.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { fromQuery, renewed, toQuery } from "./link";
import { defaults } from "./settings";

const NEWER = ["railway", "grand-casino", "nature-island", "boat-islands", "prison-island"];
/** How many of those a link of each version knows. */
const KNOWN = [
  [12, 0],
  [13, 1],
  [14, 2],
  [15, 2],
  [16, 3],
  [17, 4],
  [18, 5],
] as const;

describe.each(KNOWN)("a link of version %i", (generator, known) => {
  const link = `?generator=${generator}&seed=dusk-1&island-count=2&map-code=ABC234`;

  test("says what it always said", () => {
    const { settings, ...rest } = fromQuery(link);
    expect(rest).toEqual({
      ...{ generator, preset: null, code: "ABC234" },
      unknown: NEWER.slice(known),
    });
    const off = { "boat-islands": "none" } as Record<string, string>;
    const without = NEWER.slice(known).map((name) => [name, off[name] ?? false]);
    expect(settings).toEqual({
      ...defaults(),
      ...{ seed: "dusk-1", "island-count": 2 },
      ...Object.fromEntries(without),
    });
  });

  test("is the same link when it is written again, and a new city has all that is new", () => {
    const old = fromQuery(link);
    const again = toQuery(old.settings, { changedOnly: true, generator, code: "ABC234" });
    expect(fromQuery(again)).toEqual(old);
    expect(renewed(old)).toEqual({ ...defaults(), seed: "dusk-1", "island-count": 2 });
  });
});

test("a link without a version, or with one that is no number, still gives a map", () => {
  expect(fromQuery("?seed=x")).toMatchObject({ unknown: [], settings: { seed: "x" } });
  expect(fromQuery("?generator=what&seed=x")).toMatchObject({ generator: 0, unknown: NEWER });
});
