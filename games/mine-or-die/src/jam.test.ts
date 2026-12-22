/**
 * `shownStatus` (spec 3B, d299): a smelter blocked at every look for `jamTicks` belt ticks says "too
 * much" of what blocks it, and says nothing otherwise. Looks are made by hand on a rig, at belt
 * ticks the test sets.
 */
import { describe, expect, it } from "vitest";
import { jamLine } from "./area/jamline";
import { rigOf } from "./area/link";
import { pitCentre } from "./gen";
import type { ItemId } from "./items";
import { LOOK_GAP, shownStatus, sweepJams } from "./jam";
import { TUNING } from "./tuning";
import type { MachineState } from "./types";

const SIDE = 512;
const X = pitCentre(SIDE) + 8;
const Y = pitCentre(SIDE) + 6;
const COAL = ["coal", "iron-ore", "iron-ore", "iron-ore"] as ItemId[];
const ORE = ["iron-ore", "coal", "coal", "coal"] as ItemId[];

/** A line and the look of its smelter at a belt tick. */
function line(patch: Partial<MachineState>, front: ItemId[], back: ItemId) {
  const rig = rigOf(1, SIDE);
  const made = jamLine(rig, X, Y, patch, front, back);
  const look = (tick: number) => {
    rig.world.beltTick = tick;
    return shownStatus(rig.world, made.smelter, made.m);
  };
  return { rig, ...made, look };
}

describe("a blocked smelter", () => {
  it("says too much coal once it was blocked at every look for jamTicks, and not before", () => {
    const { look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    for (let t = 0; t < TUNING.jamTicks; t += 10) expect(look(t), `at ${t}`).toBe("idle");
    expect(look(TUNING.jamTicks - 1)).toBe("idle");
    expect(look(TUNING.jamTicks)).toBe("muchcoal");
  });

  it("says too much ore when it lacks coal and the ore slot is full", () => {
    const { look } = line({ r: "iron-plate", in: [20] }, ORE, "coal");
    expect(look(0)).toBe("nofuel");
    expect(look(TUNING.jamTicks)).toBe("muchore");
  });

  it("says too much stone for bricks", () => {
    const { look } = line({ r: "brick", in: [20] }, ["stone", "coal", "coal", "coal"], "coal");
    expect(look(0)).toBe("nofuel");
    expect(look(TUNING.jamTicks)).toBe("muchstone");
  });

  it("goes at the first look without a blocker, and the memory goes with it", () => {
    const { rig, m, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    look(0);
    expect(look(TUNING.jamTicks)).toBe("muchcoal");
    expect(rig.world.area.jams.size).toBe(1);
    m.f = 5; // room for coal: the arm takes it
    expect(look(TUNING.jamTicks + 1)).toBe("idle");
    expect(rig.world.area.jams.size).toBe(0);
  });

  it("starts again after a look without a blocker: no flicker from a blocker that comes and goes", () => {
    const { rig, m, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    expect(look(0)).toBe("idle");
    expect(look(40)).toBe("idle");
    // The output fills: the status is "full", the smelter is not looked at, the run is over.
    Object.assign(m, { in: [1], out: 20 });
    expect(look(50)).toBe("full");
    expect(rig.world.area.jams.size).toBe(0);
    Object.assign(m, { in: [0], out: 0 });
    expect(look(60)).toBe("idle");
    expect(look(100)).toBe("idle"); // 40 since the new start, not 100
    expect(look(120)).toBe("muchcoal");
  });

  it("looks apart by more than the gap start again, and looks a cheat rate 10 apart belong together", () => {
    const { look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    expect(look(0)).toBe("idle");
    // 7 ticks of a save period at rate 10: 70 belt ticks.
    expect(look(70)).toBe("muchcoal");
    expect(look(70 + LOOK_GAP)).toBe("muchcoal");
    const late = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    expect(late.look(0)).toBe("idle");
    expect(late.look(LOOK_GAP + 1)).toBe("idle");
    expect(late.look(LOOK_GAP + 1 + TUNING.jamTicks)).toBe("muchcoal");
  });

  it("a clock that stands still does not bring it closer", () => {
    const { look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    for (let i = 0; i < 500; i++) expect(look(10)).toBe("idle");
  });

  it("never shows while it still gets work", () => {
    // An arm holds an item.
    const held = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    Object.assign(held.rig.armAt(X - 1, Y) as object, { i: "iron-ore", p: 1 });
    held.look(0);
    expect(held.look(500)).toBe("idle");
    // A second arm has ore behind it.
    const second = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    second.rig.put("belt", X - 2, Y + 1, 0);
    second.rig.put("arm", X - 1, Y + 1, 0);
    second.rig.fill(X - 2, Y + 1, [["iron-ore", 1]]);
    second.look(0);
    expect(second.look(500)).toBe("idle");
    // The belt in front of the arm runs on: its front item is not standing.
    const running = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    running.rig.fill(X - 2, Y, [["coal", 1]], 10);
    running.look(0);
    expect(running.look(500)).toBe("idle");
    // The output is full.
    const full = line({ r: "iron-plate", in: [1], f: 20, out: 20 }, COAL, "iron-ore");
    full.look(0);
    expect(full.look(500)).toBe("full");
    // It works.
    const works = line({ r: "iron-plate", in: [1], f: 20 }, COAL, "iron-ore");
    works.look(0);
    expect(works.look(500)).toBe("working");
    expect(works.rig.world.area.jams.size).toBe(0);
  });

  it("needs an arm that faces the smelter", () => {
    const rig = rigOf(1, SIDE);
    rig.put("belt", X - 2, Y, 0);
    const smelter = rig.put("smelter", X, Y, 0);
    const m = rig.machineAt(X, Y) as MachineState;
    Object.assign(m, { r: "iron-plate", in: [0], f: 20 });
    rig.fill(X - 2, Y, [["coal", 1]]);
    rig.world.beltTick = 0;
    shownStatus(rig.world, smelter, m);
    rig.world.beltTick = 500;
    expect(shownStatus(rig.world, smelter, m)).toBe("idle");
  });

  it("reads a splitter in front of the arm: coal standing at the front blocks", () => {
    const rig = rigOf(1, SIDE);
    rig.put("splitter", X - 2, Y, 0);
    rig.put("arm", X - 1, Y, 0);
    const smelter = rig.put("smelter", X, Y, 0);
    const m = rig.machineAt(X, Y) as MachineState;
    Object.assign(m, { r: "iron-plate", in: [0], f: 20 });
    rig.fill(
      X - 2,
      Y,
      [
        ["coal", 1],
        ["iron-ore", 1],
      ],
      16,
    );
    const look = (tick: number) => {
      rig.world.beltTick = tick;
      return shownStatus(rig.world, smelter, m);
    };
    look(0);
    expect(look(TUNING.jamTicks)).toBe("muchcoal");
  });

  it("moves nothing", () => {
    const { rig, m, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    const before = JSON.stringify([
      rig.beltAt(X - 2, Y),
      rig.beltAt(X - 3, Y),
      rig.armAt(X - 1, Y),
      m,
    ]);
    for (let t = 0; t <= 200; t += 5) look(t);
    expect(
      JSON.stringify([rig.beltAt(X - 2, Y), rig.beltAt(X - 3, Y), rig.armAt(X - 1, Y), m]),
    ).toBe(before);
  });
});

describe("the memory of blocked smelters", () => {
  it("forgets a smelter that nobody looks at any more", () => {
    const { rig, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    look(0);
    look(TUNING.jamTicks);
    expect(rig.world.area.jams.size).toBe(1);
    rig.world.beltTick = TUNING.jamTicks + 3 * LOOK_GAP;
    sweepJams(rig.world);
    expect(rig.world.area.jams.size).toBe(0);
  });

  it("keeps a smelter that is looked at", () => {
    const { rig, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    for (let t = 0; t <= 2_000; t += 7) look(t);
    expect(rig.world.area.jams.size).toBe(1);
  });
});
