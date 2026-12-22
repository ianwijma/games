/**
 * The hand-over of a run to the next (2C, "Belts on guests"): the owner and the page predict it with
 * the same function and the same facts (the net, `beltnet.ts`), so a wrong prediction cannot stay:
 *
 * - the next run is in a chunk the page does not have yet, or has just dropped;
 * - a second feeder is put on the next run's start, and taken away;
 * - the next run is blocked at the moment of the hand-over, and is freed.
 *
 * One line of belts across the edge between chunks (3, 4) and (4, 4), at y = 70, x = 56 to 72, three
 * mines of two ores along it and a chest at its end. The page is the host's at every tick, within
 * the tolerance of `beltprobe.ts`.
 */
import { describe, expect, it } from "vitest";
import { evictChunk } from "../area/guest";
import type { ItemId } from "../items";
import type { Rig } from "../testing";
import { giveOre, removeBelt, row } from "./beltfactory";
import { changed, newRig, probe, regroup, report, run } from "./beltprobe";

const Y = 70;
const WHOLE = row(56, 72, Y);
const A = row(56, 63, Y);

/** The line, three mines, items on the belts; `chest` puts a chest at the end. */
function line(chest: boolean): Rig {
  const rig = newRig();
  for (let x = 56; x <= 72; x++) {
    rig.put("belt", x, Y, 0);
    if (x % 2 === 0) rig.fill(x, Y, [[x % 4 === 0 ? "coal" : "iron-ore", 1]], 12);
  }
  [57, 60, 63].forEach((x, i) => {
    const ore: ItemId = i === 1 ? "coal" : "iron-ore";
    giveOre(rig, x, Y - 2, ore);
    rig.put("mine", x, Y - 2, 1);
    const mine = rig.mineAt(x, Y - 2);
    if (mine) mine.ore = ore as never;
  });
  if (chest) rig.put("chest", 73, Y, 0);
  return rig;
}

describe("a run hands over to the next, on the owner's side and on the page's", () => {
  it("the next run is in a chunk the page does not have yet, then has, then drops", () => {
    const rig = line(true);
    // A seat three chunks away holds (3, 4) and not (4, 4): the end of the first run has nobody
    // to hand over to, on either side.
    const p = probe(rig, 20, 72, [A], WHOLE);
    run(p, 200, { after: 60 });
    expect(p.bad, report(p)).toEqual([]);
    // It walks over: the chunk comes, the hand-over is predicted.
    rig.place(0, 60, 72);
    regroup(p, [WHOLE]);
    run(p, 240);
    expect(p.bad, report(p)).toEqual([]);
    // The page drops the chunk (its cache is full): the run before it is the host's still, and the
    // owner, told with the next acknowledgement, sends the chunk again.
    evictChunk(p.l.cache, "4,4");
    regroup(p, [A]);
    run(p, 60);
    regroup(p, [WHOLE]);
    run(p, 240);
    expect(p.bad, report(p)).toEqual([]);
  });

  it("a second feeder put on the start of the next run, and taken away", () => {
    const rig = line(true);
    const side = [
      [64, 73],
      [64, 72],
      [64, 71],
    ] as [number, number][];
    const p = probe(rig, 60, 72, [WHOLE], side);
    run(p, 160, { after: 60 });
    expect(p.bad, report(p)).toEqual([]);
    // A line of three belts puts coal on (64, 70) from below: that tile has two feeders now.
    for (const [x, y] of side) {
      rig.put("belt", x, y, 3);
      rig.fill(x, y, [["coal", 2]], 16);
    }
    regroup(p, [WHOLE, side]);
    run(p, 260);
    expect(p.bad, report(p)).toEqual([]);
    for (const [x, y] of side) removeBelt(rig, x, y);
    changed(p);
    run(p, 260);
    expect(p.bad, report(p)).toEqual([]);
    // And once more, the other way about: a feeder that was there from the start.
    for (const [x, y] of side) rig.put("belt", x, y, 3);
    changed(p);
    run(p, 200);
    expect(p.bad, report(p)).toEqual([]);
  });

  it("the next run is blocked at the moment of the hand-over, and is freed", () => {
    const rig = line(false);
    const p = probe(rig, 60, 72, [WHOLE]);
    // No chest: the second run fills up and holds the first (mines go on putting items on it).
    run(p, 1500, { after: 60 });
    expect(p.bad, report(p)).toEqual([]);
    let held = 0;
    for (let x = 56; x <= 72; x++) held += rig.beltAt(x, Y)?.q.length ?? 0;
    expect(held).toBeGreaterThan(40);
    // A chest at the end takes the items: the rows start to move.
    rig.put("chest", 73, Y, 0);
    changed(p);
    run(p, 600);
    expect(p.bad, report(p)).toEqual([]);
  });
});
