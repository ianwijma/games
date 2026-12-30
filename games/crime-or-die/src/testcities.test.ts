/** What makes it safe that tests share a city: see `testcities.ts`. */
import { expect, test, vi } from "vitest";
import * as map from "./map/index";
import {
  defaults,
  LOOK_SETTINGS,
  makeCity,
  PRESETS,
  type Setting,
  type Settings,
  type Value,
} from "./map/index";
import { small } from "./map/testing/testmap";
import { asShared, cityOf } from "./testcities";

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

test.each(["", "Twelve islands", "Safari coast"])(
  "every setting that does not count for that leaves the whole map as it is: %s",
  (name) => {
    const preset = PRESETS.find((p) => p.name === name);
    expect(preset?.name ?? "").toBe(name);
    const settings: Settings = { ...defaults(), ...preset?.settings };
    const looks = LOOK_SETTINGS.map((s) => [s.name, another(s, settings[s.name])] as const);
    for (const [look, value] of looks) expect(value, look).not.toBe(settings[look]);
    const other = makeCity({ ...settings, ...Object.fromEntries(looks) });
    expect(other).toEqual(makeCity(settings));
  },
);

test("nobody can change it without being told", () => {
  const settings = { ...small, seed: "changed" };
  const city = cityOf(settings);
  const [island] = city.islands;
  expect(() => Object.assign(city, { code: "AAAAAA" })).toThrow(TypeError);
  expect(() => city.islands.pop()).toThrow(TypeError);
  expect(() => Object.assign(island ?? {}, { theme: 3 })).toThrow(TypeError);
  const kinds = island?.spotKind ?? new Uint8Array();
  kinds[0] = (kinds[0] as number) + 1;
  expect(() => cityOf(settings)).toThrow("A test changed a city");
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
