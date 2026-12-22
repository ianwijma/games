/**
 * Random factories, page against host (2C, "Belts on guests"). Over seeded random factories of
 * three lines that cross chunk edges (mines of several ores, a splitter, a line that joins another,
 * arms at the end and in the middle, chests, items of mixed kinds on every belt), the items a seat's
 * page draws are the host's, group by group and kind by kind, within the tolerance of `beltprobe.ts`:
 *
 * - while belts are placed, taken away and turned as the factory runs;
 * - after late, merged and skipped updates and a change made meanwhile;
 * - after a reconnect (the page hears every run again).
 *
 * The random numbers are made inside the test from the seed, so a failure names a seed to replay.
 */
import { describe, expect, it } from "vitest";
import { ITEM_IDS, type ItemId } from "../items";
import { play, row } from "./beltfactory";
import { newRig, probe, report, run } from "./beltprobe";

describe("random factories: the page draws the host's items", () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    it(`seed ${seed}: updates up to 30 ticks late, skipped, merged, a reconnect`, () => {
      const p = play(seed, 30);
      expect(p.bad, `seed ${seed}: ${report(p)}`).toEqual([]);
    });
  }

  it("updates later than the page can play again are asked for again, and the page heals", () => {
    for (const seed of [3, 7, 11]) {
      const p = play(seed, 120);
      expect(p.bad, `seed ${seed}: ${report(p)}`).toEqual([]);
    }
  });

  it("takes any item kind up to the highest id through the whole way", () => {
    const last = ITEM_IDS[ITEM_IDS.length - 1] as ItemId;
    const rig = newRig();
    const tiles = row(50, 60, 70);
    for (const [x, y] of tiles) rig.put("belt", x, y, 0);
    rig.fill(55, 70, [[last, 1]], 8);
    rig.fill(58, 70, [["iron-ore", 1]], 8);
    const p = probe(rig, 56, 72, [tiles]);
    run(p, 30, { after: 20 });
    expect(p.bad, report(p)).toEqual([]);
    const page = tiles.flatMap(([x, y]) =>
      (p.sim.tile(`${Math.floor(x / 16)},4`, (y % 16) * 16 + (x % 16)) ?? []).map((e) => e[0]),
    );
    expect(page).toContain(last);
  });
});
