/** The map: its numbers, its link, and the codes of whole cities. What is in a city: `zones.test.ts` and `variety.test.ts`. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { partCodesOf } from "./code";
import { makeCity } from "./generate";
import { fromQuery, renewed, toQuery } from "./link";
import pins from "./map.json";
import { atan2, cos, sin } from "./num";
import { PRESETS } from "./presets";
import { ALL_SETTINGS, defaults, type NumberSetting, type Settings } from "./settings";
import { small, withSettings } from "./testing/testmap";
import { pinsIn, WRITES } from "./testpins";
import type { City } from "./types";


declare global {
  interface ImportMeta {
    /** Filled in by the test runner (Vite). */
    glob: (files: string[], options: object) => Record<string, string>;
  }
}

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

const cities = new Map<string, City>();
/** A city with the same settings is made once for this file. A test that has to make its own uses `makeCity`. */
function cityOf(settings: Settings): City {
  const key = JSON.stringify(settings);
  const city = cities.get(key) ?? makeCity(settings);
  cities.set(key, city);
  return city;
}
// The next test file runs in the same process.
afterAll(() => cities.clear());

describe("numbers", () => {
  test("the map maker only uses maths that is the same in every browser", () => {
    // The folders in here too: a big file of the map has its parts in one.
    const files = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    expect(Object.keys(files).length).toBeGreaterThan(8);
    expect(Object.keys(files)).toContain("./testing/testmap.ts");
    for (const [file, text] of Object.entries(files)) {
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
      expect(code, file).not.toMatch(
        /Math\.(sin|cos|tan|atan2?|asin|acos|pow|exp|log\w*|hypot|cbrt|random)\b|\*\*|Date\.|performance\./,
      );
    }
  });

  test("sin, cos and atan2 match the real ones", () => {
    for (let a = -20; a < 20; a += 0.37) {
      expect(sin(a)).toBeCloseTo(Math.sin(a), 6);
      expect(cos(a)).toBeCloseTo(Math.cos(a), 6);
      expect(atan2(sin(a), cos(a))).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 2);
    }
  });
});

describe("settings and link", () => {
  test("every name is unique and written out in full", () => {
    const names = ALL_SETTINGS.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  test("defaults lie inside the slider, and the slider inside the limits", () => {
    for (const s of ALL_SETTINGS) {
      if (s.kind !== "number") continue;
      const n = s as NumberSetting;
      expect(n.min, n.name).toBeLessThanOrEqual(n.low);
      expect(n.max, n.name).toBeGreaterThanOrEqual(n.high);
      expect(n.value, n.name).toBeGreaterThanOrEqual(n.min);
      expect(n.value, n.name).toBeLessThanOrEqual(n.max);
    }
  });

  test("a link holds every setting and comes back the same", () => {
    const settings = withSettings({
      seed: "a b&c=d",
      "fire-hydrants": 1_000_000,
      "show-names": false,
    });
    const query = toQuery(settings);
    for (const s of ALL_SETTINGS) expect(query).toContain(`${s.name}=`);
    expect(fromQuery(query).settings).toEqual(settings);
    expect(fromQuery(toQuery(settings, { changedOnly: true })).settings).toEqual(settings);
    // Web servers commonly refuse an address over 8,000 characters.
    expect(query.length).toBeLessThan(7000);
  });

  test("nonsense in a link becomes a valid setting", () => {
    const { settings } = fromQuery(
      "?island-count=-5&hub-size=abc&main-road-plan=x&show-names=9&seed=",
    );
    expect(settings["island-count"]).toBe(1);
    expect(settings["hub-size"]).toBe(5.5);
    expect(settings["main-road-plan"]).toBe("mixed");
    expect(settings["show-names"]).toBe(true);
    expect(settings.seed).toBe("dusk-4821");
  });

  test("presets only use settings that exist", () => {
    const names = new Set(ALL_SETTINGS.map((s) => s.name));
    for (const p of PRESETS) for (const k of Object.keys(p.settings)) expect(names).toContain(k);
  });
});

/**
 * The cities whose code is pinned under "the city", in parts, so red says which island it is and which layer of it. Two branches that
 * change two islands change two lines of `map.json`, and git puts them together.
 *
 * Meant to change it? `PINS=write npx vitest run src/map/map.test.ts -t "island by island"`, and then the formatter: see `testpins.ts`.
 * Read the difference: only the islands that you changed may be in it.
 */
describe("island by island", () => {
  /** By name, and then by layer. */
  type Codes = Record<string, Record<string, string>>;
  const known = new WeakMap<City, Codes>();
  function codesOf(city: City): Codes {
    const old = known.get(city);
    if (old) return old;
    const codes: Codes = {};
    for (const { island, layer, code } of partCodesOf(city)) {
      const what = island?.index === 0 ? "main island" : island?.far?.parts.join(" and ");
      const name = island ? `${island.name}${what ? ` (${what})` : ""}` : "all islands together";
      // Two islands with one name would take each other's place here, and nobody would hear of it.
      expect(codes[name]?.[layer], `${name}, ${layer}, twice`).toBeUndefined();
      codes[name] = { ...codes[name], [layer]: code };
    }
    known.set(city, codes);
    return codes;
  }
  /** Only what is not the same in the default city, or one change would be in all of them. */
  function otherIn(settings: Settings): Codes {
    const usual = codesOf(cityOf(defaults()));
    const codes: Codes = {};
    for (const [name, layers] of Object.entries(codesOf(cityOf(settings)))) {
      const other = Object.entries(layers).filter(([layer, c]) => usual[name]?.[layer] !== c);
      if (other.length > 0) codes[name] = Object.fromEntries(other);
    }
    return codes;
  }
  /** "Vesper Holm (prison), ground" and its code. */
  const linesOf = (codes: Codes): [what: string, code: string][] =>
    Object.entries(codes).flatMap(([name, layers]) =>
      Object.entries(layers).map(([layer, c]): [string, string] => [`${name}, ${layer}`, c]),
    );

  const without = { "nature-island": false, "boat-islands": "none", "prison-island": false };
  const store = pinsIn(new URL("./map.json", import.meta.url));
  describe.each<[keyof typeof pins, () => Codes]>([
    ["the default city", () => codesOf(cityOf(defaults()))],
    ["without the prison island", () => otherIn(withSettings({ "prison-island": false }))],
    ["without any island that has no bridge", () => otherIn(withSettings(without))],
    ["of generator 12", () => otherIn(fromQuery("?generator=12").settings)],
  ])("%s", (name, now) => {
    if (WRITES) {
      test("store it", () => store(name, now()));
      return;
    }
    const stored = linesOf(pins[name]);
    test("has a pin for all that is in it, or is not as in the default city", () => {
      expect(linesOf(now()).map(([what]) => what)).toEqual(stored.map(([what]) => what));
    });
    test.each(stored)("%s", (what, code) => {
      expect(new Map(linesOf(now())).get(what)).toBe(code);
    });
  });
});

describe("the city", () => {
  test("the same settings give the same city, another seed another one", () => {
    expect(makeCity(small).code).toBe(makeCity(small).code);
    expect(makeCity({ ...small, seed: "other" }).code).not.toBe(makeCity(small).code);
  });

  test("the code of the default city does not change by accident", () => {
    // Also checked in Chromium, Firefox and WebKit. When this changes on purpose, raise
    // GENERATOR_VERSION in link.ts, so the page can warn about old links.
    //
    // "island by island" above says where the change is. After a merge, with all of that green and only a code here red (or in the next
    // test): both changes are in, so store this code again. Is an island red that you did not touch? Then look first.
    const without = { "nature-island": false, "boat-islands": "none", "prison-island": false };
    // All in one, so red shows each of them that is another one now.
    expect({
      usual: cityOf(defaults()).code,
      "without the prison": cityOf(withSettings({ "prison-island": false })).code,
      // The islands without a bridge come on top of it: without them it is the map of generator 15, to the last number.
      "without any island that has no bridge": cityOf(withSettings(without)).code,
    }).toEqual({
      usual: "YVH28L",
      "without the prison": "RF2334",
      "without any island that has no bridge": "BWJPJN",
    });
  });

  test("a link of before the railway still gives the map of then", () => {
    const of = (query: string) => fromQuery(query).settings;
    expect(of("?generator=12")).toMatchObject({ railway: false, "grand-casino": false });
    expect(cityOf(of("?generator=12")).code).toBe("XFTNHD");
    expect(of("?generator=12")).toMatchObject({ "nature-island": false, "boat-islands": "none" });
    expect(fromQuery("?generator=12&railway=yes").unknown).toEqual([
      "grand-casino",
      "nature-island",
      "boat-islands",
      "prison-island",
    ]);
    expect(of("?generator=13")).toMatchObject({ railway: true, "grand-casino": false });
    expect(of("")).toMatchObject({ railway: true, "grand-casino": true });
    expect(fromQuery("").unknown).toEqual([]);
  });

  test("a new city of an older link has all that is new, also when that link was written again", () => {
    const old = fromQuery("?generator=12&seed=x");
    expect(renewed(old)).toEqual({ ...defaults(), seed: "x" });
    const again = fromQuery(toQuery(old.settings, { changedOnly: true, generator: 12 }));
    expect(again).toEqual(old);
    // Who turned it off does not get it.
    const off = toQuery({ ...defaults(), railway: false }, { changedOnly: true });
    expect(renewed(fromQuery(off)).railway).toBe(false);
  });
});
