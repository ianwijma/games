import { expect, test, vi } from "vitest";
import { codeOf, partCodesOf } from "./code";
import { makeCity, stepsOf } from "./generate";
import { PRESETS } from "./presets";
import { defaults } from "./settings";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 30_000 });

const make = (name: string, seed: string) =>
  makeCity({ ...defaults(), ...PRESETS.find((p) => p.name === name)?.settings, seed });

test.each([
  "Old town",
  "Tower jungle",
  "Port of call",
  "Neon strip",
  "Works district",
  "Steep bay",
])("%s: a finished map gives the same code as the map maker", (name) => {
  const city = make(name, `code ${name}`);
  expect(codeOf(city)).toBe(city.code);
});

test("another number gives another code, and only for the part that it is in", () => {
  const city = make("Old town", "code");
  const before = partCodesOf(city);
  const [, island] = city.islands;
  if (island) island.spotKind[0] = (island.spotKind[0] as number) + 1;
  expect(codeOf(city)).not.toBe(city.code);
  const changed = partCodesOf(city).filter(({ code }, i) => code !== before[i]?.code);
  expect(changed.map((p) => [p.island?.index, p.layer])).toEqual([[1, "built"]]);
});

test("a finished map in parts goes in the order in which the map maker hands them out", () => {
  const city = make("Port of call", "parts");
  expect([...stepsOf(city)].map((s) => s.type)).toEqual([
    "coast",
    ...city.islands.flatMap(() => ["ground", "built"]),
    "done",
  ]);
});
