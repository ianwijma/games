/**
 * `shownStatus` (spec 3B, d299): a smelter blocked at every look for `jamTicks` belt ticks says "too
 * much" of what blocks it, and says nothing otherwise. Looks are made by hand on a rig, at belt
 * ticks the test sets.
 */
import { describe, expect, it } from "vitest";
import { addRow, jamLine } from "./area/jamline";
import { rigOf } from "./area/link";
import { pitCentre } from "./gen";
import type { ItemId } from "./items";
import { LOOK_GAP, MISS_TICKS, shownStatus, sweepJams } from "./jam";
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
  /** A look at a belt tick; the host tick is a tenth of it unless given (the cheat rate 10). */
  const look = (tick: number, host = Math.floor(tick / 10)) => {
    rig.world.beltTick = tick;
    rig.world.area.ticks = host;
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
    // One look without the blocker changes nothing (it may come back), a later one ends it.
    expect(look(TUNING.jamTicks + 1)).toBe("muchcoal");
    expect(rig.world.area.jams.size).toBe(1);
    expect(look(TUNING.jamTicks + 200)).toBe("idle");
    expect(rig.world.area.jams.size).toBe(0);
  });

  it("a look without the blocker keeps what is shown for MISS_TICKS host ticks after the last sighting, counted in ticks, not looks", () => {
    const { rig, m, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    look(0, 0);
    expect(look(100, 7)).toBe("muchcoal");
    m.f = 5;
    // Looks 2 ticks apart: several misses in a row, but not more than 10 ticks since the sighting.
    expect(look(110, 9)).toBe("muchcoal");
    expect(look(120, 11)).toBe("muchcoal");
    expect(look(130, 13)).toBe("muchcoal");
    expect(look(140, 7 + MISS_TICKS)).toBe("muchcoal");
    // `seen` did not move on the misses: one tick more and it is over.
    expect(look(150, 7 + MISS_TICKS + 1)).toBe("idle");
    expect(rig.world.area.jams.size).toBe(0);
  });

  it("a miss while the blocker comes back keeps it, and it never goes off", () => {
    const { rig, m, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    look(0, 0);
    for (let host = 7; host < 200; host += 7) {
      expect(look(host * 10, host), `host ${host}`).toBe("muchcoal");
      // Every other look the front item has moved for a moment.
      const q = rig.beltAt(X - 2, Y)?.q ?? [];
      const front = q[0];
      if (front) front[1] = host % 14 === 0 ? 3 : 16;
    }
    expect(m.f).toBe(20);
  });

  it("goes at once when the smelter works, is full or has no recipe", () => {
    for (const patch of [{ in: [1] }, { in: [1], out: 20 }, { r: undefined }]) {
      const { rig, m, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
      look(0, 0);
      expect(look(100, 7)).toBe("muchcoal");
      Object.assign(m, patch);
      if (patch.r === undefined && "r" in patch) delete m.r;
      expect(look(110, 8)).not.toBe("muchcoal");
      expect(rig.world.area.jams.size).toBe(0);
    }
  });

  it("a gap of 45 host ticks between looks keeps the run", () => {
    const { look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    look(0, 0);
    expect(look(30, 45)).toBe("idle"); // 30 belt ticks of the 60: not yet
    expect(look(80, 90)).toBe("muchcoal"); // 80 belt ticks since the start: the run went on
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

  it("looks more than the gap of host ticks apart start again, whatever the belts' clock did", () => {
    const { look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    expect(look(0)).toBe("idle");
    // A save period at the cheat rate 10: 7 host ticks, 70 belt ticks. They belong together.
    expect(look(70, 7)).toBe("muchcoal");
    expect(look(140, 14)).toBe("muchcoal");
    const late = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    expect(late.look(0)).toBe("idle");
    expect(late.look(100, LOOK_GAP + 1)).toBe("idle");
    expect(late.look(100 + TUNING.jamTicks, LOOK_GAP + 2)).toBe("muchcoal");
    // 10 seconds away: at rate 1 and at rate 10 alike the 2 seconds start again.
    for (const rate of [1, 10]) {
      const away = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
      away.look(0);
      expect(away.look(TUNING.jamTicks, 7)).toBe("muchcoal");
      expect(away.look(TUNING.jamTicks + 300 * rate, 7 + 300)).toBe("idle");
    }
  });

  it("a clock that stands still does not bring it closer, however many host ticks pass", () => {
    const { look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    for (let i = 0; i < 500; i++) expect(look(10, i)).toBe("idle");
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

/** A smelter with the rows the test adds, and a look at a tick (belt and host alike). */
function rows(patch: Partial<MachineState>, x = X + 12) {
  const rig = rigOf(1, SIDE);
  const smelter = rig.put("smelter", x, Y, 0);
  const m = rig.machineAt(x, Y) as MachineState;
  Object.assign(m, structuredClone(patch));
  const look = (tick: number) => {
    rig.world.beltTick = tick;
    rig.world.area.ticks = Math.floor(tick / 10);
    return shownStatus(rig.world, smelter, m);
  };
  /** The status after a long look: it must have shown by now if it ever does. */
  const settled = () => {
    look(0);
    return look(TUNING.jamTicks + 10);
  };
  return { rig, smelter, m, x, look, settled };
}

describe("the missing item must be stuck behind the blocker (condition 4)", () => {
  const PLATE: Partial<MachineState> = { r: "iron-plate", in: [0], f: 20 };

  it("two separate belts: coal used up beside a full ore belt says No coal", () => {
    const t = rows({ r: "iron-plate", in: [20] });
    addRow(t.rig, t.x, Y, ["iron-ore", "iron-ore"], "iron-ore");
    addRow(t.rig, t.x, Y + 1, [], null);
    expect(t.settled()).toBe("nofuel");
  });

  it("two separate belts: ore used up beside a full coal belt says it waits", () => {
    const t = rows(PLATE);
    addRow(t.rig, t.x, Y, ["coal", "coal"], "coal");
    addRow(t.rig, t.x, Y + 1, [], null);
    expect(t.settled()).toBe("idle");
  });

  it("a belt that holds only the wrong item never gives the label", () => {
    const t = rows(PLATE);
    addRow(t.rig, t.x, Y, ["coal", "coal"], "coal");
    expect(t.settled()).toBe("idle");
    const bricks = rows({ r: "brick", in: [20] });
    addRow(bricks.rig, bricks.x, Y, ["stone", "stone"], "stone");
    expect(bricks.settled()).toBe("nofuel");
  });

  it("a slow mine's stone on another belt does not give the label for the coal in front of the arm", () => {
    const t = rows({ r: "brick", in: [1], f: 20 });
    addRow(t.rig, t.x, Y, ["coal", "coal"], "coal");
    addRow(t.rig, t.x, Y + 1, [], null);
    // Many crafts: a stone arrives on the other belt, stands, and goes into the smelter.
    for (let craft = 0; craft < 6; craft++) {
      t.rig.fill(t.x - 2, Y + 1, [["stone", 1]], 5);
      t.m.in[0] = 1;
      for (let tick = craft * 100; tick < craft * 100 + 100; tick += 7) {
        expect(t.look(tick), `craft ${craft} at ${tick}`).toBe("idle");
      }
    }
  });

  it("shows with a second arm at an empty belt when the mixed belt is blocked", () => {
    const t = rows(PLATE);
    addRow(t.rig, t.x, Y, COAL, "iron-ore");
    addRow(t.rig, t.x, Y + 1, [], null);
    expect(t.settled()).toBe("muchcoal");
  });

  it("shows with the missing item many tiles upstream", () => {
    const t = rows(PLATE);
    addRow(t.rig, t.x, Y, ["coal", "coal"], "coal");
    for (let k = 4; k <= 12; k++) t.rig.put("belt", t.x - k, Y, 0);
    t.rig.fill(t.x - 12, Y, [["iron-ore", 1]]);
    t.rig.fill(t.x - 3, Y, [["coal", 4]]);
    expect(t.settled()).toBe("muchcoal");
    // Not when the search stops at 64 pieces before it gets there.
    const far = rows(PLATE);
    addRow(far.rig, far.x, Y, ["coal", "coal"], "coal");
    for (let k = 4; k <= 80; k++) far.rig.put("belt", far.x - k, Y, 0);
    far.rig.fill(far.x - 80, Y, [["iron-ore", 1]]);
    expect(far.settled()).toBe("idle");
  });

  it("shows with a standing splitter in between, and not when the splitter lets items go another way", () => {
    const build = (standing: boolean) => {
      const t = rows(PLATE);
      addRow(t.rig, t.x, Y, ["coal", "coal"], "coal");
      t.rig.put("splitter", t.x - 4, Y, 0);
      t.rig.put("belt", t.x - 5, Y, 0);
      t.rig.fill(t.x - 4, Y, [["coal", 1]], standing ? 16 : 0);
      t.rig.fill(t.x - 5, Y, [["iron-ore", 1]]);
      // The tile between the splitter and the belt in front of the arm.
      t.rig.fill(t.x - 3, Y, [["coal", 4]]);
      return t;
    };
    expect(build(true).settled()).toBe("muchcoal");
    expect(build(false).settled()).toBe("idle");
  });

  it("never shows when the belt that feeds the blocker holds nothing the smelter lacks, whatever stands beside it", () => {
    const t = rows(PLATE);
    addRow(t.rig, t.x, Y, ["coal", "coal"], "coal");
    addRow(t.rig, t.x, Y + 1, ["iron-ore"], "iron-ore");
    // The other arm has ore and takes it: the smelter still gets work.
    expect(t.settled()).toBe("idle");
  });
});

describe("the memory of blocked smelters", () => {
  it("forgets a smelter that nobody looks at any more", () => {
    const { rig, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    look(0);
    look(TUNING.jamTicks);
    expect(rig.world.area.jams.size).toBe(1);
    rig.world.area.ticks = TUNING.jamTicks + 3 * LOOK_GAP;
    sweepJams(rig.world);
    expect(rig.world.area.jams.size).toBe(0);
  });

  it("keeps a smelter that is looked at", () => {
    const { rig, look } = line({ r: "iron-plate", in: [0], f: 20 }, COAL, "iron-ore");
    for (let t = 0; t <= 2_000; t += 7) look(t);
    expect(rig.world.area.jams.size).toBe(1);
  });
});
