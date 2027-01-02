/**
 * Links that people have, by the version of the map maker that wrote them. What one of those says stays the same for ever: an older link
 * gets no island that it does not know. Whole maps of such links are in `map.test.ts` and `room/kept.test.ts`.
 */
import { describe, expect, test } from "vitest";
import {
  fromQuery,
  GENERATOR_VERSION,
  isNewer,
  isOurs,
  knows,
  MAKER,
  renewed,
  toQuery,
} from "./link";
import { RELEASE } from "./release";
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
  const maker = { generator, release: null };

  test("says what it always said", () => {
    const { settings, ...rest } = fromQuery(link);
    expect(rest).toEqual({
      ...{ maker, preset: null, code: "ABC234" },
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
    const again = toQuery(old.settings, { changedOnly: true, maker, code: "ABC234" });
    expect(fromQuery(again)).toEqual(old);
    expect(renewed(old)).toEqual({ ...defaults(), seed: "dusk-1", "island-count": 2 });
  });
});

test("what an older link does say wins, also about something newer", () => {
  const old = fromQuery("?generator=12&railway=yes&boat-islands=two");
  const { settings, unknown, maker } = old;
  expect(settings).toMatchObject({ railway: true, "boat-islands": "two", "grand-casino": false });
  expect(unknown).toEqual(["grand-casino", "nature-island", "prison-island"]);
  // Also in a short one that is written again, though those are the usual values of today.
  expect(fromQuery(toQuery(settings, { changedOnly: true, maker }))).toEqual(old);
});

test("a link of version 18 that leaves these out means what was usual then", () => {
  // Short links leave out what is usual. With another value here, every one of those that people have gives another map.
  expect(fromQuery("?generator=18").settings).toMatchObject({
    railway: true,
    "grand-casino": true,
    "nature-island": true,
    "boat-islands": "two",
    "prison-island": true,
  });
});

test("a link without a version, or with one that is no number, still gives a map", () => {
  expect(fromQuery("?seed=x")).toMatchObject({
    maker: MAKER,
    unknown: [],
    settings: { seed: "x" },
  });
  const none = { generator: 0, release: null };
  expect(fromQuery("?generator=what&seed=x")).toMatchObject({ maker: none, unknown: NEWER });
});

test("what comes after 0.9.0 is in every build that was made after it, and in no other", () => {
  const has = (release: string | null, generator = 19) => knows({ generator, release }, "0.9.0");
  for (const release of [
    "0.9.1",
    "0.10.0",
    "1.0.0-rc.0",
    "0.9.0-pr-7",
    "0.9.0-sha-21d5496",
    "0.9.0-dev",
  ])
    expect(has(release), release).toBe(true);
  for (const release of ["0.9.0", "0.9.0-rc.2", "0.8.12", "0.8.0-pr-7", "odd", null])
    expect(has(release), String(release)).toBe(false);
  expect(has(null, 18)).toBe(false);
  // Whatever this build is called, it is made of the code that you look at.
  expect(knows(MAKER, "99.0.0")).toBe(true);
  // With a number it stays as it was, for a release too.
  expect([knows(MAKER, 18), knows({ generator: 17, release: null }, 18)]).toEqual([true, false]);
});

test("which release is newer than which", () => {
  // Every pair, with the newer one first. Semver puts a preview before the release in its name. Here it was made after it.
  const pairs = [
    ["0.9.0", "0.8.0"],
    ["0.10.0", "0.9.0"],
    ["1.0.0", "0.99.99"],
    ["0.8.1", "0.8.0"],
    ["0.8.0-pr-123", "0.8.0"],
    ["0.8.0-dev", "0.8.0"],
    ["0.8.0-sha-21d5496", "0.8.0"],
    ["0.9.0-rc.0", "0.8.0"],
    ["0.9.0-rc.0", "0.8.0-pr-123"],
    ["0.9.0", "0.9.0-rc.0"],
    ["0.9.0", "0.8.0-dev"],
    ["0.9.0-rc.1", "0.9.0-rc.0"],
    ["0.9.0-rc.10", "0.9.0-rc.9"],
    ["0.9.0-rc.0", "0.9.0-beta.3"],
  ] as const;
  const newer = (release: string | null, own: string) => isNewer({ generator: 19, release }, own);
  for (const [one, other] of pairs) {
    expect([newer(one, other), newer(other, one)], `${one} and ${other}`).toEqual([true, false]);
  }
  // Of these nobody can say, so neither is refused.
  const same = [
    ["0.9.0", "0.9.0"],
    ["0.8.0-pr-123", "0.8.0-pr-7"],
    ["0.8.0-pr-123", "0.8.0-dev"],
    ["0.9.0-rc.1", "0.9.0-rc.1"],
    ["odd", "0.9.0"],
  ] as const;
  for (const [one, other] of same) {
    expect([newer(one, other), newer(other, one)], `${one} and ${other}`).toEqual([false, false]);
  }
  expect([newer(null, "0.9.0"), isNewer({ generator: 18, release: null }, "0.9.0")]).toEqual([
    ...[false, false],
  ]);
  expect(isNewer({ generator: 20, release: null }, "0.9.0")).toBe(true);
});

describe("a link of a release", () => {
  const of = (release: string | null) =>
    toQuery({ ...defaults(), seed: "x" }, { maker: { generator: 19, release }, changedOnly: true });

  test("says which one, beside a number that stays the same", () => {
    expect(of("0.9.0")).toBe("?generator=19&release=0.9.0&seed=x");
    expect(toQuery(defaults(), { changedOnly: true })).toBe(`?generator=19&release=${RELEASE}`);
    for (const release of ["0.9.0", "1.0.0-rc.1", "0.8.0-pr-123", "0.8.0-sha-21d5496"]) {
      const { maker, unknown } = fromQuery(of(release));
      expect([maker, unknown]).toEqual([{ generator: 19, release }, []]);
      expect(isOurs(maker)).toBe(false);
    }
    expect(isOurs(fromQuery(of(RELEASE)).maker)).toBe(true);
  });

  test("of nobody knows which one is not ours", () => {
    for (const odd of ["", "-1", "a b", "<b>", "x".repeat(61)]) {
      const { maker } = fromQuery(`?generator=19&release=${encodeURIComponent(odd)}`);
      expect(maker, odd).toEqual({ generator: 19, release: null });
      expect(isOurs(maker), odd).toBe(false);
    }
  });

  test("is newer than all it can hold for the game of before, which only reads the number", () => {
    // That game compares with 18. A number it can read, and another one than its own: then it never makes another city by mistake.
    expect(GENERATOR_VERSION).toBe(19);
  });
});
