/**
 * The lists of the map that are stored as numbers: building 12 is the twelfth one in `DESIGNS`. A map code, a link and a level file
 * count on them. Red here means that a number means something else now. A new name goes at the end of its list, and here too. Of a spot
 * only the number is the last one, and the name stands in its own group: see `spots.ts`.
 */
import { describe, expect, test } from "vitest";
import { DESIGNS } from "./designs";
import { fromQuery, toQuery } from "./link";
import { defaults, ZONES } from "./settings";
import { STATION_LOOKS } from "./stations";
import { pinsIn } from "./testpins";
import { THEMES } from "./themes";
import { THINGS } from "./things";
import {
  BRIDGES,
  BUILDING,
  BUILDING_STRIDE,
  FADES,
  FIELD_STRIDE,
  LEG_STRIDE,
  PARK,
  PART_STRIDE,
  PATH,
  RAIL_STRIDE,
  ROAD,
  ROWS,
  SHORE,
  SPORT,
  SPOT,
  SPOT_STRIDE,
  STATION_PLANS,
  STATION_THINGS,
  SUNK,
  SYSTEMS,
  VIADUCT_LEG,
  VIADUCT_STRIDE,
  WATER,
  WATER_STRIDE,
} from "./types";

const holds = pinsIn(new URL("./lists.json", import.meta.url));

/** The names by their number. Every number has one name, and none is left out. */
function inOrder(numbers: Readonly<Record<string, number>>): string[] {
  const all = Object.entries(numbers).sort(([, a], [, b]) => a - b);
  const wrong = all.flatMap(([name, n], i) => {
    const before = all[i - 1];
    if (before?.[1] === n) return `${n} is ${before[0]} and ${name}`;
    const next = (before?.[1] ?? -1) + 1;
    return n === next ? [] : `${name} is ${n}, and the next free number is ${next}`;
  });
  expect(wrong).toEqual([]);
  return all.map(([name]) => name);
}

describe("the numbers in a map", () => {
  test.each([
    ["roads", ROAD],
    ["shores", SHORE],
    ["parts of a building", BUILDING],
    ["paths", PATH],
    ["parks", PARK],
    ["sports", SPORT],
    ["spots", SPOT],
  ])("%s", (name, numbers) => holds(name, inOrder(numbers)));

  test("the names of the spots come from low to high, and all fit in a byte", () => {
    // `draw/meshes.ts` and `traffic/works.ts` look the name of a number up by its place in `Object.keys(SPOT)`.
    expect(Object.values(SPOT)).toEqual(Object.values(SPOT).sort((a, b) => a - b));
    expect(Math.max(...Object.values(SPOT))).toBeLessThan(256);
  });

  test.each<[string, readonly string[]]>([
    ["zones", ZONES],
    ["themes", THEMES.map((t) => t.name)],
    ["designs", DESIGNS.map((d) => d.name)],
    ["street things", THINGS.map((t) => t.setting)],
    ["metro stations", STATION_LOOKS.metro],
    ["elevated stations", STATION_LOOKS.express],
    ["tram stops", STATION_LOOKS.tram],
    ["train stations", STATION_LOOKS.train],
    ["bridges", BRIDGES],
    ["transit", SYSTEMS],
    ["things in a station", STATION_THINGS],
  ])("%s", (name, list) => holds(name, [...list]));

  test("plans of a station", () => holds("plans of a station", STATION_PLANS));

  test("which ground is water, lies deep or has rows", () => {
    const names = inOrder(PATH);
    const named = (list: readonly number[]) => list.map((n) => names[n]);
    holds("special paths", { rows: named(ROWS), water: named(WATER), sunk: named(SUNK) });
  });

  test("how many numbers belong together", () => {
    expect({ BUILDING_STRIDE, FIELD_STRIDE, SPOT_STRIDE, WATER_STRIDE }).toEqual({
      ...{ BUILDING_STRIDE: 9, FIELD_STRIDE: 7, SPOT_STRIDE: 5, WATER_STRIDE: 7 },
    });
    expect({ VIADUCT_STRIDE, VIADUCT_LEG, PART_STRIDE, LEG_STRIDE, RAIL_STRIDE }).toEqual({
      ...{ VIADUCT_STRIDE: 3, VIADUCT_LEG: 5, PART_STRIDE: 3, LEG_STRIDE: 5, RAIL_STRIDE: 3 },
    });
    expect(FADES).toBe(128);
  });
});

describe("a link of a map", () => {
  /**
   * A link leaves out what has its usual value. So another usual value makes another city out of every old link and every save, and a
   * setting with another name is one that they do not know.
   *
   * The first two parts say what made the map: a number that stays 19, and the release. In a test that is "dev".
   */
  test("the version, and the name, the place and the usual value of every setting", () => {
    holds("usual settings", toQuery(defaults()).split("&"));
  });

  test("an old link still says the same", () => {
    const link = "?generator=12&preset=Old+town&map-code=XFTNHD&seed=neon-1000&island-count=2";
    const { settings, unknown, ...about } = fromQuery(link);
    const maker = { generator: 12, release: null };
    expect(about).toEqual({ maker, preset: "Old town", code: "XFTNHD" });
    const later = "railway grand-casino nature-island boat-islands prison-island";
    expect(unknown.join(" ")).toBe(later);
    const without = { railway: false, "grand-casino": false, "nature-island": false };
    const islands = { "boat-islands": "none", "prison-island": false, "island-count": 2 };
    expect(settings).toEqual({ ...defaults(), seed: "neon-1000", ...without, ...islands });
    // And it goes out the way it came in.
    const { preset, code } = about;
    const own = { changedOnly: true, maker, preset: preset ?? "", code: code ?? "" };
    expect(toQuery(settings, own)).toBe(link);
  });
});
