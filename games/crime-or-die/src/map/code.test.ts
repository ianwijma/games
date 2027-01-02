import { expect, test, vi } from "vitest";
import { codeOf, partCodesOf } from "./code";
import { generate, makeCity, stepsOf } from "./generate";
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

/** Hills, an airport, a railway and islets. One without any of those. And one with a river into the harbour. */
test.each(["Garden suburbs", "Neon strip", "Smoke and river"])(
  "%s: who asks for it gets the rough coasts first, and the same city after them",
  (name) => {
    const settings = { ...defaults(), ...PRESETS.find((p) => p.name === name)?.settings };
    const [rough, ...rest] = generate({ ...settings, seed: "rough" }, { rough: true });
    expect(rest).toEqual([...generate({ ...settings, seed: "rough" })]);
    const [exact] = rest;
    if (rough?.type !== "coast" || exact?.type !== "coast") throw new Error("That is no coast");
    expect([rough.rough, exact.rough]).toEqual([true, undefined]);
    expect([rough.bridges.length, rough.terrain.wide]).toEqual([0, 0]);
    const own = exact.coasts.filter((c) => !c.far);
    expect(own.length).toBeLessThan(exact.coasts.length);
    expect(rough.coasts.map((c) => [c.index, c.name, c.x, c.y])).toEqual(
      own.map((c) => [c.index, c.name, c.x, c.y]),
    );
    // Near an airport and on a hill the map bends in another way. That is all that can move, and never far.
    const off = own.flatMap(({ shore }, i) => {
      const first = rough.coasts[i]?.shore as Float32Array;
      expect(first.length).toBe(shore.length);
      return Array.from(shore, (v, k) => Math.abs((first[k] as number) - v));
    });
    expect(Math.max(...off)).toBeLessThan(350);
    expect(off.filter((o) => o > 5).length / off.length).toBeLessThan(0.25);
  },
);

test("a finished map in parts goes in the order in which the map maker hands them out", () => {
  const city = make("Port of call", "parts");
  expect([...stepsOf(city)].map((s) => s.type)).toEqual([
    "coast",
    ...city.islands.flatMap(() => ["ground", "built"]),
    "done",
  ]);
});
