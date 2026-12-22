/**
 * The three reproductions of round four (2C, "Belts on guests"): what a seat's page draws on belts is
 * the host's, kind by kind and within `TOLERANCE` (see `beltprobe.ts`):
 *
 * - (a) two full lines joined by one belt: the line downstream does not blank;
 * - (b) a full belt feeding an arm: the page drops one item for each the arm takes, no faster;
 * - (c) an arm in the middle of a mixed line that ends at a blocked splitter: the same kinds in the
 *   same order, and nothing crossing a splitter that holds.
 *
 * Each was seen failing on the page of the round before (the page guessed the items from counts).
 */
import { describe, expect, it } from "vitest";
import type { ItemId } from "../items";
import type { Rig } from "../testing";
import { changed, newRig, probe, report, run, type Tile } from "./beltprobe";

const row = (from: number, to: number, y: number): Tile[] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, y]);

function full(rig: Rig, tiles: Tile[], kinds: (x: number) => ItemId[] = () => []): void {
  for (const [x, y] of tiles) {
    rig.put("belt", x, y, 0);
    const k = kinds(x);
    rig.fill(x, y, k.length > 0 ? k.map((i) => [i, 1]) : [["iron-ore", 4]]);
  }
}

describe("belt pictures are the host's, belt by belt", () => {
  it("(a) two full lines joined by a belt: the line downstream stays full", () => {
    const rig = newRig();
    full(rig, row(48, 51, 70));
    full(rig, row(53, 63, 70));
    const p = probe(rig, 56, 72, [row(48, 63, 70)]);
    run(p, 60, { after: 40 });
    expect(p.bad, report(p)).toEqual([]);
    rig.put("belt", 52, 70, 0);
    changed(p);
    run(p, 300);
    expect(p.bad, report(p)).toEqual([]);
  });

  it("(b) a full belt into an arm: no faster than the arm takes", () => {
    const rig = newRig();
    full(rig, row(48, 55, 70));
    rig.put("arm", 56, 70, 0);
    rig.put("chest", 57, 70, 0);
    const p = probe(rig, 56, 72, [row(48, 55, 70)]);
    run(p, 60, { after: 40 });
    expect(p.bad, report(p)).toEqual([]);
    run(p, 30 * 40);
    expect(p.bad, report(p)).toEqual([]);
  });

  it("(c) an arm mid-belt before a blocked splitter: the same ores in the same order", () => {
    const rig = newRig();
    const mix = (x: number): ItemId[] =>
      x % 3 === 0
        ? ["coal", "iron-ore", "iron-ore", "coal"]
        : x % 3 === 1
          ? ["iron-ore", "coal", "coal", "iron-ore"]
          : ["coal", "coal", "iron-ore", "iron-ore"];
    full(rig, row(48, 55, 70), mix);
    rig.put("splitter", 56, 70, 0);
    rig.put("arm", 52, 71, 1);
    rig.put("chest", 52, 72, 0);
    const p = probe(rig, 56, 74, [row(48, 55, 70), [[56, 70]]]);
    run(p, 60, { after: 40 });
    expect(p.bad, report(p)).toEqual([]);
    run(p, 30 * 30);
    expect(p.bad, report(p)).toEqual([]);
  });
});
