/** What makes it safe that tests share a city: see `testcities.ts`. */
import { expect, test, vi } from "vitest";
import * as map from "./map/index";
import { defaults, generate, LOOK_SETTINGS, makeCity, PRESETS, type Settings } from "./map/index";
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

test("the map maker never asks for a setting that is left out of that", () => {
  const asked = new Set<string>();
  const listens = (settings: Settings) =>
    new Proxy(settings, {
      get: (all, name) => {
        asked.add(String(name));
        return all[String(name)];
      },
      ownKeys: () => {
        throw new Error("It takes all settings at once");
      },
    });
  // Together they have every kind of island.
  const presets = PRESETS.filter((p) => ["Twelve islands", "Safari coast"].includes(p.name));
  expect(presets).toHaveLength(2);
  for (const settings of [{}, ...presets.map((p) => p.settings)])
    for (const _ of generate(listens({ ...defaults(), ...settings })));
  expect(asked.size).toBeGreaterThan(50);
  expect(LOOK_SETTINGS.map((s) => s.name).filter((name) => asked.has(name))).toEqual([]);
});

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
