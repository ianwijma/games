/**
 * The table of `testtable.ts` keeps the map of the last one. Here stands what that may not change: a table knows nothing of the one before it, a
 * save is opened on a map that is made for it, and a test that watches the map maker sees what the game does.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import * as maker from "../map/generate";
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
/** What of a map was really made since then. `makeCity` itself is not the one to watch: then the table leaves it alone. */
const watches = () => vi.spyOn(maker.Assembly.prototype, "add");

describe("a table that stands on the map of the one before", () => {
  test("gets the same map without making it, and another one when the settings differ", () => {
    const first = town();
    const made = watches();
    expect(town().city).toEqual(first.city);
    expect(made).not.toHaveBeenCalled();
    expect(town("another").city.code).not.toBe(first.city.code);
    expect(made).toHaveBeenCalled();
  });

  test("sees only those in the yards who were worked out on this one", () => {
    // From so high up it only gives who is there already: see `Works.near`.
    const there = (live: ReturnType<typeof town>) =>
      live.flow.works.near(-9000, -9000, 9000, 9000).crew.length;
    const cold = there(town("cold"));
    const warm = town("cold");
    for (const _ of warm.flow.works.work());
    expect(there(warm)).toBeGreaterThan(cold);
    expect(there(town("cold"))).toBe(cold);
  });

  test("shares no part of the map either, because things hang on those too", () => {
    const [a, b] = [town().city, town().city];
    expect(a).not.toBe(b);
    expect(a.terrain).not.toBe(b.terrain);
    for (const [n, island] of a.islands.entries()) {
      const other = must(b.islands[n]);
      expect(island).not.toBe(other);
      expect(island.transit).not.toBe(other.transit);
      expect(island.blocks).not.toBe(other.blocks);
    }
  });
});

test("a save is opened on a map that is made for it, also with the same settings", () => {
  const { own } = tracked();
  const world = must(own.world);
  const live = town();
  const config = { ...own.defaultConfig, mode: "roam" as const };
  const players = [{ id: "ann", name: "Ann" }];
  const head: Head = own.setup({ players, config, random: { int: () => 0 } } as never);
  const data = JSON.parse(JSON.stringify(world.toSave(head, live)));
  const saved = world.fromSave(data, {} as never);
  const { state } = must(world.rejoin)(saved, saved.head, { mode: "recover" } as never);
  const made = watches();
  const again = town("h", state.world as never);
  expect(again.city.code).toBe(live.city.code);
  expect(made).toHaveBeenCalled();
});

test("a test that watches the map maker itself sees every map, and keeps its spy", () => {
  town();
  const { makeCity } = maker;
  const spy = vi.spyOn(maker, "makeCity").mockImplementation((settings) => makeCity(settings));
  town();
  town();
  expect(spy).toHaveBeenCalledTimes(2);
  expect(vi.isMockFunction(maker.makeCity)).toBe(true);
});
