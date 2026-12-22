/** Machine outputs and "No valid output" (spec 1C, d210, d211), and the label stack. */
import { describe, expect, it } from "vitest";
import { outputValid } from "./arm";
import { outputTile } from "./factory";
import { pitCentre } from "./gen";
import { KINDS } from "./kinds";
import { EMPTY, FULL, labels } from "./labels";
import { createRig } from "./testing";
import { TUNING } from "./tuning";
import type { Rot } from "./types";

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;
const PER = TUNING.mineSecondsPerOre * 30;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** A mine on some ore, and the tile it outputs onto. */
function mineRig(rot: Rot = 0) {
  const rig = createRig(1);
  const at = must(rig.mineSpot());
  const mine = rig.put("mine", at.x, at.y, rot);
  return { rig, at, mine, out: outputTile(mine) };
}

describe("outputValid: a machine outputs only onto a belt piece or a chest", () => {
  it("bare ground, the pit and another machine are no valid output", () => {
    const { rig, mine } = mineRig();
    expect(outputValid(rig.state, mine)).toBe(false); // open ground
    const pit = createRig(1);
    const m = pit.put("mine", C + 2, C - 1, 2); // its output tile (C + 1, C) is the pit
    expect(outputValid(pit.state, m)).toBe(false);
    const { rig: next, mine: first, out } = mineRig();
    next.put("arm", out.x, out.y, 0);
    expect(outputValid(next.state, first)).toBe(false); // an arm
    const other = mineRig();
    other.rig.put("mine", other.out.x, other.out.y, 0);
    expect(outputValid(other.rig.state, other.mine)).toBe(false); // another machine
  });

  it("a belt, a chest, or a splitter input is valid", () => {
    for (const kind of ["belt", "chest"] as const) {
      const { rig, mine, out } = mineRig();
      rig.put(kind, out.x, out.y, 0);
      expect(outputValid(rig.state, mine)).toBe(true);
    }
    const a = mineRig();
    a.rig.put("splitter", a.out.x, a.out.y, 0); // its first lane's back is the mine
    expect(outputValid(a.rig.state, a.mine)).toBe(true);
    const b = mineRig();
    b.rig.put("splitter", b.out.x, b.out.y - 1, 0); // its second lane's back is the mine
    expect(outputValid(b.rig.state, b.mine)).toBe(true);
    const c = mineRig();
    c.rig.put("splitter", c.out.x, c.out.y, 3); // the mine is at its short end
    expect(outputValid(c.rig.state, c.mine)).toBe(false);
    const d = mineRig();
    d.rig.put("splitter", d.out.x, d.out.y, 2); // the mine is in front of it
    expect(outputValid(d.rig.state, d.mine)).toBe(false);
  });

  it("a belt that faces the machine is no valid output", () => {
    const { rig, mine, out } = mineRig();
    rig.put("belt", out.x, out.y, 2); // faces back at the mine
    expect(outputValid(rig.state, mine)).toBe(false);
  });

  it("belts, chests and the pieces always count as valid (they have no output of their own)", () => {
    const rig = createRig(1);
    for (const kind of Object.keys(KINDS) as (keyof typeof KINDS)[]) {
      if (KINDS[kind].pushes) continue;
      const b = rig.put(kind, X0, Y, 0);
      expect(outputValid(rig.state, b)).toBe(true);
    }
  });

  it("the page reads the same from the buildings: a copy without host truth agrees", () => {
    const { rig, mine, out } = mineRig();
    rig.put("belt", out.x, out.y, 0);
    const copy = rig.copy();
    for (const delta of Object.values(copy.chunks)) {
      delete delta.belt;
      delete delta.mine;
    }
    expect(outputValid(copy, mine)).toBe(outputValid(rig.state, mine));
  });
});

describe("a machine with no valid output keeps working and passes nothing on", () => {
  it("a mine onto bare ground mines one ore and holds it, and says so", () => {
    const { rig, at, mine } = mineRig();
    rig.run(PER * 3);
    const state = must(rig.mineAt(at.x, at.y));
    expect(state.held).toBe(state.ore); // one held, and no more mined
    expect(state.t).toBe(0);
    expect(labels(rig.state, mine)).toEqual([FULL, "No valid output"]);
  });

  it("a mine into another machine holds its ore", () => {
    const { rig, at, out } = mineRig();
    rig.put("arm", out.x, out.y, 0);
    rig.run(PER + 5);
    expect(must(rig.mineAt(at.x, at.y)).held).not.toBeNull();
  });

  it("a mine into a chest on its output tile fills the chest", () => {
    const { rig, mine, out } = mineRig();
    rig.put("chest", out.x, out.y, 0);
    rig.run(PER * 2);
    expect(must(rig.chestAt(out.x, out.y)).filter((s) => s !== null)).toHaveLength(1);
    expect(labels(rig.state, mine)).toEqual([]);
  });

  it("an arm with no valid target grabs one item and holds it", () => {
    const rig = createRig(1);
    const arm = rig.put("arm", X0, Y, 0);
    rig.put("chest", X0 - 1, Y, 0);
    must(rig.chestAt(X0 - 1, Y))[0] = { item: "coal", n: 5 };
    rig.run(200);
    expect(must(rig.armAt(X0, Y))).toMatchObject({ i: "coal", p: 2 });
    expect(must(rig.chestAt(X0 - 1, Y))[0]).toEqual({ item: "coal", n: 4 });
    expect(outputValid(rig.state, arm)).toBe(false);
    expect(labels(rig.state, arm)).toEqual(["No valid output"]);
    // Something that takes the item in front of it, and it goes on.
    rig.put("chest", X0 + 1, Y, 0);
    expect(outputValid(rig.state, arm)).toBe(true);
    rig.run(2);
    expect(must(rig.chestAt(X0 + 1, Y))[0]).toEqual({ item: "coal", n: 1 });
    expect(labels(rig.state, arm)).toEqual([]);
  });
});

describe("labels: they stack, one drawer for every building", () => {
  it("a mine can say Full and No valid output at once, Empty and No valid output too", () => {
    const { rig, mine } = mineRig();
    expect(labels(rig.state, mine, { mine: "waiting" })).toEqual([FULL, "No valid output"]);
    expect(labels(rig.state, mine, { mine: "empty" })).toEqual([EMPTY, "No valid output"]);
    expect(labels(rig.state, mine, { mine: "working" })).toEqual(["No valid output"]);
  });

  it("a page without host truth uses the host's pictures", () => {
    const { rig, mine, out } = mineRig();
    rig.put("belt", out.x, out.y, 0);
    const copy = rig.copy();
    for (const delta of Object.values(copy.chunks)) delete delta.mine;
    expect(labels(copy, mine)).toEqual([]);
    expect(labels(copy, mine, { mine: "waiting" })).toEqual([FULL]);
  });

  it("a full chest says Full, from its slots or from its picture", () => {
    const rig = createRig(1);
    const chest = rig.put("chest", X0, Y, 0);
    expect(labels(rig.state, chest)).toEqual([]);
    must(rig.chestAt(X0, Y)).splice(
      0,
      3,
      { item: "wood", n: 20 },
      { item: "coal", n: 20 },
      { item: "stone", n: 20 },
    );
    expect(labels(rig.state, chest)).toEqual([FULL]);
    expect(labels(rig.state, chest, { chestFull: false })).toEqual([]);
  });

  it("belts and the pieces say nothing", () => {
    const rig = createRig(1);
    for (const kind of ["belt", "splitter"] as const) {
      expect(labels(rig.state, rig.put(kind, X0, Y, 0))).toEqual([]);
    }
  });
});

describe("kinds: the table the rules and the page read", () => {
  it("sizes, blocking, and the sides of each kind", () => {
    expect(KINDS.mine.size).toBe(2);
    for (const kind of ["belt", "chest", "splitter", "arm"] as const) {
      expect(KINDS[kind].size).toBe(1);
    }
    expect(KINDS.splitter.lanes).toBe(2); // 1 deep, 2 wide
    expect(
      Object.entries(KINDS)
        .filter(([, k]) => k.blocks)
        .map(([n]) => n),
    ).toEqual(["mine", "arm", "smelter", "crafter-1", "crafter-2", "crafter-3"]);
    expect(KINDS.smelter.size).toBe(2);
    for (const kind of ["crafter-1", "crafter-2", "crafter-3"] as const) {
      expect(KINDS[kind].size).toBe(3);
    }
    expect(KINDS.splitter.ins).toEqual(["back", "back"]); // one per lane
    expect(KINDS.splitter.outs).toEqual(["front", "front"]);
    expect(KINDS.belt.ins).toEqual(["back", "left", "right"]);
    expect(KINDS.arm.ins).toEqual(["back"]);
    expect(KINDS.arm.outs).toEqual(["front"]);
    expect(KINDS.chest.outs).toEqual([]);
    expect(KINDS.chest.ins).toHaveLength(4);
  });
});
