/** What makes it safe that tests share a city: see `testcities.ts`. */
import { expect, test, vi } from "vitest";
import * as map from "./map/index";
import {
  defaults,
  ferriesOf,
  LOOK_SETTINGS,
  makeCity,
  mooringsOf,
  PRESETS,
  piersOf,
  quaysOf,
  type Setting,
  type Settings,
  type Value,
  withQuays,
} from "./map/index";
import { small } from "./map/testing/testmap";
import { asShared, cityOf } from "./testcities";
import { Flow } from "./traffic/flow";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 30_000 });

const inAnotherLight = { ...small, traffic: 0, walkers: 1, "time-of-day": 3, weather: "snow" };

test("the same map is the same city, whatever the light and the traffic", () => {
  const city = cityOf(small);
  expect(cityOf({ ...small })).toBe(city);
  expect(cityOf(inAnotherLight)).toBe(city);
  expect(cityOf({ ...small, seed: "other" })).not.toBe(city);
  expect(makeCity(small)).not.toBe(city);
});

/** Another value than this one. */
function another(s: Setting, now: Value | undefined): Value {
  if (s.kind === "toggle") return now !== true;
  if (s.kind === "number") return now === s.min ? s.max : s.min;
  if (s.kind === "choice") return s.options.find((o) => o.value !== now)?.value ?? "";
  return `${now} too`;
}

test.each(["Dusk City", "Twelve islands"])(
  "every setting that does not count for that leaves the whole map as it is: %s",
  (name) => {
    const preset = PRESETS.find((p) => p.name === name);
    expect(preset, name).toBeDefined();
    const settings: Settings = { ...defaults(), ...preset?.settings };
    const looks = LOOK_SETTINGS.map((s) => [s.name, another(s, settings[s.name])] as const);
    for (const [look, value] of looks) expect(value, look).not.toBe(settings[look]);
    const other = makeCity({ ...settings, ...Object.fromEntries(looks) });
    expect(other).toEqual(cityOf(settings));
  },
);

test("nobody can change it without being told", () => {
  const settings = { ...small, seed: "changed" };
  const city = cityOf(settings);
  const [island] = city.islands;
  if (!island) throw new Error("no island");
  expect(() => Object.assign(city, { code: "AAAAAA" })).toThrow(TypeError);
  expect(() => city.islands.pop()).toThrow(TypeError);
  expect(() => Object.assign(island, { theme: 3 })).toThrow(TypeError);
  // Of these the first counts for the code of a map, and the second does not.
  for (const list of [island.spotKind, island.blockDistrict]) {
    const was = list[0] as number;
    list[0] = was + 1;
    expect(() => cityOf(settings)).toThrow("A test changed a city");
    list[0] = was;
    expect(cityOf(settings)).toBe(city);
  }
});

test("nor the same city with its harbours", () => {
  const city = cityOf(defaults());
  const { spots } = withQuays(city).islands[0] ?? {};
  if (!spots) throw new Error("no spots");
  const last = spots.length - 1;
  const was = spots[last] as number;
  spots[last] = was + 1;
  expect(() => cityOf(defaults())).toThrow("A test changed a city");
  spots[last] = was;
  expect(cityOf(defaults())).toBe(city);
  const whole = withQuays(city);
  expect(() => whole.islands[0]?.places.pop()).toThrow(TypeError);
  // What is known of the harbours is no part of the city, but is kept for it.
  const known = [quaysOf(whole), piersOf(whole), ferriesOf(whole), mooringsOf(whole)];
  for (const [one] of known) {
    expect(one).toBeDefined();
    expect(() => Object.assign(one ?? {}, { x: 1 })).toThrow(TypeError);
  }
  const [berth] = quaysOf(whole)[0]?.berths ?? [];
  expect(() => Object.assign(berth ?? {}, { x: 1 })).toThrow(TypeError);
});

test("settings that cannot be written down are never taken for others", () => {
  const [one, two] = [Number.NaN, Number.POSITIVE_INFINITY].map((seed) => ({ ...small, seed }));
  if (!one || !two) throw new Error("no settings");
  expect(JSON.stringify(one)).toBe(JSON.stringify(two));
  expect(cityOf(one).code).not.toBe(cityOf(two).code);
});

test("who works in the yards of a shared city stands in the same order, whoever comes near first", () => {
  const city = cityOf(defaults());
  for (const of of [city, withQuays(city)])
    expect(new Flow(of, []).works.work().next().done).toBe(true);
  // In one that nobody shares it is worked out when somebody comes near.
  expect(new Flow({ ...city }, []).works.work().next().done).toBe(false);
});

test("the game gets the shared one only as long as it is asked to", () => {
  const city = cityOf(small);
  expect(asShared(() => map.makeCity(small))).toBe(city);
  const breaks = () => {
    throw new Error("broken");
  };
  expect(() => asShared(breaks)).toThrow("broken");
  expect(map.makeCity(small)).not.toBe(city);
});
