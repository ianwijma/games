/**
 * The table of `testtable.ts` keeps the map of the last one. Here stands what that may not change: a table knows nothing of the one before it, a
 * save is opened on a map that is made for it, and a test that watches the map maker sees what the game does.
 */
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import * as maker from "../map/generate";
import type { LiveCity } from "./city";
import { tidyConfig } from "./config";
import type { Head } from "./head";
import { must, tracked } from "./testtable";

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => {
  vi.restoreAllMocks();
});

/** The town of a new table. `seed`: of its map. */
function town(seed = "h", save: never | null = null) {
  const { own } = tracked();
  return must(own.world).create({ config: tidyConfig({ map: "One island", seed }), seed: 5, save });
}
/**
 * From now on a map that is really made stops at once, and says so: a whole one takes a second. `makeCity` itself is not the one to watch, because
 * then the table leaves it alone.
 */
const stops = () =>
  vi.spyOn(maker.Assembly.prototype, "add").mockImplementation(() => {
    throw new Error("a map is made");
  });
/** Who is in the yards there already. From so high up nobody is worked out for it: see `Works.near`. */
const inYards = (live: LiveCity) => live.flow.works.near(-9000, -9000, 9000, 9000).crew.length;

let first: LiveCity;
let cold: number;
beforeAll(() => {
  first = town();
  cold = inYards(first);
  for (const _ of first.flow.works.work());
});

describe("a table with the same settings as the one before", () => {
  let next: LiveCity;
  beforeAll(() => {
    stops();
    next = town();
  });
  test("stands on the same map, and that is not made again", () => {
    expect(next.city.code).toBe(first.city.code);
  });
  test("sees nobody in the yards who was only worked out on the one before", () => {
    expect(inYards(first)).toBeGreaterThan(cold);
    expect(inYards(next)).toBe(cold);
  });
  test("shares no part of the map either, because things hang on those too", () => {
    const [a, b] = [first.city, next.city];
    expect(a === b || a.terrain === b.terrain).toBe(false);
    for (const [n, island] of a.islands.entries()) {
      const other = must(b.islands[n]);
      expect(island === other || island.transit === other.transit).toBe(false);
    }
  });
});

test("with one other setting the map is made", () => {
  stops();
  expect(() => town("another")).toThrow("a map is made");
});

test("a save is opened on a map that is made for it, also with the same settings", () => {
  const { own } = tracked();
  const world = must(own.world);
  const players = [{ id: "ann", name: "Ann" }];
  const random = { int: () => 0 };
  const head: Head = own.setup({ players, config: own.defaultConfig, random } as never);
  const data = JSON.parse(JSON.stringify(world.toSave(head, first)));
  const saved = world.fromSave(data, {} as never);
  const { state } = must(world.rejoin)(saved, saved.head, { mode: "recover" } as never);
  stops();
  expect(() => town("h", state.world as never)).toThrow("a map is made");
});

test("a test that watches the map maker itself sees every map, and keeps its spy", () => {
  const spy = vi.spyOn(maker, "makeCity").mockImplementation(() => {
    throw new Error("the spy of the test");
  });
  for (const _ of [1, 2]) expect(() => town()).toThrow("the spy of the test");
  expect(spy).toHaveBeenCalledTimes(2);
  expect(vi.isMockFunction(maker.makeCity)).toBe(true);
});
