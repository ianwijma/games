/** Mines, belts and the pit (spec 1B, "Rules", "Belt order", "Mine output tile" and their tests). */
import { describe, expect, it } from "vitest";
import { outputTile, PICTURE_REFRESH_TICKS } from "./factory";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import { createRig, type Rig } from "./testing";
import { MONEY_MAX, TUNING } from "./tuning";
import type { Rot } from "./types";
import { locate, tileAt } from "./world";

const C = pitCentre(128);

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const sum = (rig: Rig, x: number, y: number): number =>
  (rig.beltAt(x, y)?.q ?? []).reduce((n, [, c]) => n + c, 0);

/** Eight belts in a row along y = C, pointing +x, the last one into the pit. */
function lineIntoPit(rig: Rig, length = 8): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [];
  for (let i = 0; i < length; i++) {
    const x = C - 1 - length + i;
    rig.put("belt", x, C, 0);
    tiles.push({ x, y: C });
  }
  return tiles;
}

describe("mine", () => {
  it("takes one ore every mineSecondsPerOre and puts it on the output belt", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    const out = outputTile({ id: 0, kind: "mine", x: at.x, y: at.y, rot: 0, by: "p0" });
    for (let i = 0; i < 12; i++) rig.put("belt", out.x + i, out.y, 0);
    const per = TUNING.mineSecondsPerOre * 30;
    rig.run(per - 1);
    expect(sum(rig, out.x, out.y)).toBe(0);
    rig.run(1);
    expect(rig.beltAt(out.x, out.y)?.q).toEqual([["iron-ore", 1]]);
    rig.run(per * 9);
    let items = 0;
    for (let i = 0; i < 12; i++) items += sum(rig, out.x + i, out.y);
    expect(items).toBe(10);
    // The ore came out of the ground.
    let taken = 0;
    for (const d of Object.values(rig.state.chunks)) {
      for (const n of Object.values(d.taken ?? {})) taken += n;
    }
    expect(taken).toBe(10);
  });

  it("takes from the covered ore tile with the most left", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot("iron-ore", 2));
    rig.put("mine", at.x, at.y, 0);
    const out = outputTile({ id: 0, kind: "mine", x: at.x, y: at.y, rot: 0, by: "p0" });
    for (let i = 0; i < 4; i++) rig.put("belt", out.x + i, out.y, 0);
    const ores = [
      { x: at.x, y: at.y },
      { x: at.x + 1, y: at.y },
      { x: at.x, y: at.y + 1 },
      { x: at.x + 1, y: at.y + 1 },
    ].filter((t) => tileAt(rig.state, t.x, t.y).ore === "iron-ore");
    // Make the second ore tile the fullest by wearing the others down a little.
    for (const [i, t] of ores.entries()) {
      if (i === 1) continue;
      const { key, index } = locate(t.x, t.y);
      must(rig.state.chunks[key]?.taken)[index] = 50;
    }
    const fullest = must(ores[1]);
    rig.run(TUNING.mineSecondsPerOre * 30);
    const { key, index } = locate(fullest.x, fullest.y);
    expect(rig.state.chunks[key]?.taken?.[index]).toBe(1);
  });

  it("waits when its output is blocked, and goes on when there is room", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    const out = outputTile({ id: 0, kind: "mine", x: at.x, y: at.y, rot: 0, by: "p0" });
    rig.run(TUNING.mineSecondsPerOre * 30 * 3);
    const { key, index } = locate(at.x, at.y);
    const st = must(rig.state.chunks[key]?.mine?.[index]);
    expect(st.held).toBe("iron-ore"); // one ore held, nothing taken after it
    expect(st.t).toBe(0);
    // Only "waiting" was ever said (a refresh may say it again; a change would say something else).
    const said = rig.events.filter((e) => e.t === "mine");
    expect(said.length).toBeGreaterThan(0);
    for (const e of said) expect(e).toEqual({ t: "mine", k: key, i: index, status: "waiting" });
    rig.put("belt", out.x, out.y, 0);
    rig.run(1);
    expect(rig.beltAt(out.x, out.y)?.q).toEqual([["iron-ore", 1]]);
    expect(rig.state.chunks[key]?.mine?.[index]?.held).toBeNull();
  });

  it("shows empty when the covered ore is gone", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    for (const t of [
      { x: at.x, y: at.y },
      { x: at.x + 1, y: at.y },
      { x: at.x, y: at.y + 1 },
      { x: at.x + 1, y: at.y + 1 },
    ]) {
      const tile = tileAt(rig.state, t.x, t.y);
      if (tile.ore === null) continue;
      const { key, index } = locate(t.x, t.y);
      must(rig.state.chunks[key]?.taken)[index] =
        tile.left + (rig.state.chunks[key]?.taken?.[index] ?? 0);
    }
    rig.run(TUNING.mineSecondsPerOre * 30);
    const { key, index } = locate(at.x, at.y);
    expect(rig.events.filter((e) => e.t === "mine")).toEqual([
      { t: "mine", k: key, i: index, status: "empty" },
    ]);
    expect(rig.state.chunks[key]?.mine?.[index]?.held).toBeNull();
  });

  it.each([0, 1, 2, 3] as Rot[])("mine output tile for rot %i", (rot) => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, rot);
    const want = [
      { x: at.x + 2, y: at.y },
      { x: at.x + 1, y: at.y + 2 },
      { x: at.x - 1, y: at.y + 1 },
      { x: at.x, y: at.y - 1 },
    ][rot] as { x: number; y: number };
    expect(outputTile({ id: 0, kind: "mine", x: at.x, y: at.y, rot, by: "p0" })).toEqual(want);
    // A belt on each of the four candidate tiles, all pointing away: only the right one gets it.
    const all = [
      { x: at.x + 2, y: at.y },
      { x: at.x + 1, y: at.y + 2 },
      { x: at.x - 1, y: at.y + 1 },
      { x: at.x, y: at.y - 1 },
    ];
    for (const t of all) rig.put("belt", t.x, t.y, rot);
    rig.run(TUNING.mineSecondsPerOre * 30);
    for (const t of all) {
      expect(sum(rig, t.x, t.y)).toBe(t.x === want.x && t.y === want.y ? 1 : 0);
    }
  });

  it("does not put an item on a belt that faces back at it", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    rig.put("belt", at.x + 2, at.y, 2); // faces -x, towards the mine
    rig.run(TUNING.mineSecondsPerOre * 30 + 5);
    expect(sum(rig, at.x + 2, at.y)).toBe(0);
  });

  it("has no output past the map edge: ore never wraps to the other side", () => {
    const side = 128;
    const rig = createRig(1);
    // Left edge, facing -x: the output tile is (-1, y + 1), not the belt at (side - 1, y).
    const left = rig.put("mine", 0, 10, 2);
    rig.put("belt", side - 1, 10, 0);
    // Right edge, facing +x: the output tile is (side, y), not the belt at (0, y + 1).
    const right = rig.put("mine", side - 2, 20, 0);
    rig.put("belt", 0, 21, 0);
    for (const m of [left, right]) {
      const { key, index } = locate(m.x, m.y);
      must(rig.state.chunks[key]?.mine?.[index]).held = "iron-ore";
    }
    rig.run(5);
    expect(sum(rig, side - 1, 10)).toBe(0);
    expect(sum(rig, 0, 21)).toBe(0);
    for (const m of [left, right]) {
      const { key, index } = locate(m.x, m.y);
      expect(rig.state.chunks[key]?.mine?.[index]?.held).toBe("iron-ore");
    }
  });

  it("feeds the pit directly when its output tile is a pit tile", () => {
    const rig = createRig(1);
    // No ore here (the start area is clear), so the mine is handed the ore it would have mined.
    const mine = rig.put("mine", C + 2, C - 1, 2); // output tile (C+1, C) is a pit tile
    expect(outputTile(mine)).toEqual({ x: C + 1, y: C });
    const money = rig.state.money;
    const { key, index } = locate(mine.x, mine.y);
    must(rig.state.chunks[key]?.mine?.[index]).held = "iron-ore";
    rig.run(1);
    expect(rig.state.money).toBe(money + 100);
    expect(rig.state.earned).toBe(100);
  });
});

describe("belt", () => {
  it("carries 7.5 items a second into the pit", () => {
    const rig = createRig(1);
    const line = lineIntoPit(rig);
    for (const t of line) rig.fill(t.x, t.y, [["iron-ore", TUNING.beltCap]]);
    rig.run(120);
    expect(rig.state.money).toBe(30 * 100); // 30 items in 4 seconds
    expect(rig.state.earned).toBe(30 * 100);
  });

  it("backs up when the end is blocked and loses nothing", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    const out = outputTile({ id: 0, kind: "mine", x: at.x, y: at.y, rot: 0, by: "p0" });
    for (let i = 0; i < 3; i++) rig.put("belt", out.x + i, out.y, 0);
    rig.run(TUNING.mineSecondsPerOre * 30 * 40);
    let items = 0;
    for (let i = 0; i < 3; i++) {
      expect(sum(rig, out.x + i, out.y)).toBeLessThanOrEqual(TUNING.beltCap);
      items += sum(rig, out.x + i, out.y);
    }
    expect(items).toBe(3 * TUNING.beltCap);
    const { key, index } = locate(at.x, at.y);
    expect(rig.state.chunks[key]?.mine?.[index]?.held).toBe("iron-ore"); // one more is waiting
    // The picture says so: the last tile is backed up.
    const last = rig.events.filter((e) => e.t === "belt").at(-1);
    expect(last).toMatchObject({ t: "belt", item: "iron-ore", moving: false });
  });

  it("an item moves one tile at most in a tick", () => {
    const rig = createRig(1);
    for (let i = 0; i < 5; i++) rig.put("belt", C + 4 + i, C + 6, 0);
    rig.fill(C + 4, C + 6, [["coal", 1]], TUNING.beltTicksPerItem);
    rig.step();
    expect(sum(rig, C + 5, C + 6)).toBe(1);
    expect(sum(rig, C + 6, C + 6)).toBe(0);
    rig.run(TUNING.beltTicksPerItem - 1);
    expect(sum(rig, C + 6, C + 6)).toBe(0);
    rig.step();
    expect(sum(rig, C + 6, C + 6)).toBe(1);
  });

  it("takes an item from the side and turns", () => {
    const rig = createRig(1);
    // Down the row y = C+6 to x = C+8, then up (-y) along x = C+8: a turn.
    for (let x = C + 4; x <= C + 7; x++) rig.put("belt", x, C + 6, 0);
    for (let y = C + 6; y >= C + 3; y--) rig.put("belt", C + 8, y, 3);
    rig.fill(C + 4, C + 6, [["coal", 1]], TUNING.beltTicksPerItem);
    rig.run(200);
    expect(sum(rig, C + 8, C + 3)).toBe(1); // came round the corner to the end
    expect(rig.beltAt(C + 8, C + 3)?.q).toEqual([["coal", 1]]);
  });

  it("a belt facing back is not a next tile", () => {
    const rig = createRig(1);
    rig.put("belt", C + 4, C + 6, 0);
    rig.put("belt", C + 5, C + 6, 2); // faces back at the first
    rig.fill(C + 4, C + 6, [["coal", 1]], TUNING.beltTicksPerItem);
    rig.run(60);
    expect(sum(rig, C + 4, C + 6)).toBe(1);
    expect(sum(rig, C + 5, C + 6)).toBe(0);
  });

  it("belt merge order: straight first, then the left side; the same twice", () => {
    const build = (withStraight: boolean) => {
      const rig = createRig(1);
      const x = C + 6;
      const y = C + 6;
      rig.put("belt", x, y, 0); // D, no next tile
      if (withStraight) rig.put("belt", x - 1, y, 0); // straight behind
      rig.put("belt", x, y - 1, 1); // left of D (looking along +x), points +y into D
      rig.put("belt", x, y + 1, 3); // right of D, points -y into D
      rig.fill(x, y, [["iron-ore", 3]], 0);
      if (withStraight) rig.fill(x - 1, y, [["coal", 1]], TUNING.beltTicksPerItem);
      rig.fill(x, y - 1, [["stone", 1]], TUNING.beltTicksPerItem);
      rig.fill(x, y + 1, [["wood", 1]], TUNING.beltTicksPerItem);
      rig.step();
      return { rig, x, y };
    };
    const a = build(true);
    expect(a.rig.beltAt(a.x, a.y)?.q).toEqual([
      ["iron-ore", 3],
      ["coal", 1],
    ]);
    expect(a.rig.beltAt(a.x, a.y - 1)?.q).toEqual([["stone", 1]]);
    expect(a.rig.beltAt(a.x, a.y + 1)?.q).toEqual([["wood", 1]]);
    const b = build(false);
    expect(b.rig.beltAt(b.x, b.y)?.q).toEqual([
      ["iron-ore", 3],
      ["stone", 1],
    ]);
    expect(b.rig.beltAt(b.x, b.y + 1)?.q).toEqual([["wood", 1]]);
    // The same state gives the same result byte for byte.
    const c = build(true);
    expect(JSON.stringify(c.rig.state)).toBe(JSON.stringify(a.rig.state));
  });

  it("a mine's output goes after the belts of a tile", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const out = outputTile(mine);
    rig.put("belt", out.x, out.y, 0);
    rig.put("belt", out.x - 0, out.y - 1, 1); // a side belt into the output tile, from the left
    rig.fill(out.x, out.y, [["iron-ore", 3]], 0);
    rig.fill(out.x, out.y - 1, [["stone", 1]], TUNING.beltTicksPerItem);
    const { key, index } = locate(mine.x, mine.y);
    must(rig.state.chunks[key]?.mine?.[index]).held = "coal";
    rig.step();
    expect(rig.beltAt(out.x, out.y)?.q).toEqual([
      ["iron-ore", 3],
      ["stone", 1],
    ]);
    expect(rig.state.chunks[key]?.mine?.[index]?.held).toBe("coal"); // no room left for it
  });

  it("emits a belt picture at most every half second, and only on change", () => {
    const rig = createRig(1);
    rig.put("belt", C + 4, C + 6, 0);
    rig.fill(C + 4, C + 6, [["coal", 2]], 0);
    rig.run(1);
    expect(rig.events.filter((e) => e.t === "belt")).toHaveLength(1);
    rig.run(10);
    expect(rig.events.filter((e) => e.t === "belt")).toHaveLength(1); // dead end: backs up at tick 4
    rig.run(10);
    const beltEvents = rig.events.filter((e) => e.t === "belt");
    expect(beltEvents).toHaveLength(2); // the change to "backed up" waited for the half second
    expect(beltEvents[1]).toMatchObject({ item: "coal", moving: false });
  });
});

describe("picture refresh (a reloaded guest holds nothing the host would resend)", () => {
  it("sends an unchanged belt and mine picture again within the refresh period, a few per tick", () => {
    const rig = createRig(1);
    const tiles = 24;
    for (let i = 0; i < tiles; i++) rig.put("belt", C + 4 + i, C + 6, 0);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    rig.run(PICTURE_REFRESH_TICKS + 5); // everything settled: backed up or idle, nothing changes now
    const seen = rig.events.length;
    rig.run(PICTURE_REFRESH_TICKS);
    const again = rig.events.slice(seen);
    const keys = new Set(
      again.filter((e) => e.t === "belt" || e.t === "mine").map((e) => `${e.t}:${e.k}:${e.i}`),
    );
    expect(keys.size).toBe(tiles + 1); // every picture came again, even though none changed
    expect(again.filter((e) => e.t === "belt" || e.t === "mine")).toHaveLength(tiles + 1);
  });
});

describe("pit (d156)", () => {
  it("sells from a belt: money and earned both rise, no action counts", () => {
    const rig = createRig(1);
    const line = lineIntoPit(rig, 1);
    const t = must(line[0]);
    rig.fill(t.x, t.y, [["iron-plate", 1]], TUNING.beltTicksPerItem);
    rig.step();
    expect(rig.state.money).toBe(400);
    expect(rig.state.earned).toBe(400);
    expect(rig.state.samples.cur.p0).toEqual({ act: 0, walk: 0 });
  });

  it("takes an item without a price from a belt and gives 0", () => {
    const rig = createRig(1);
    const t = must(lineIntoPit(rig, 1)[0]);
    rig.fill(t.x, t.y, [["sapling", 1]], TUNING.beltTicksPerItem);
    rig.step();
    expect(rig.beltAt(t.x, t.y)?.q).toEqual([]);
    expect(rig.state.money).toBe(0);
  });

  it("sells a stack by hand within reach; an item without a price gives 0 and counts no action", () => {
    const rig = createRig(1);
    rig.place(0, C - 4, C + 0.5);
    rig.give(0, "iron-ore", 5);
    rig.give(0, "sapling", 3);
    rig.act(0, { type: "sell", slot: 0 });
    expect(rig.state.money).toBe(500);
    expect(rig.state.earned).toBe(500);
    expect(rig.state.players.p0?.inv[0]).toBeNull();
    rig.act(0, { type: "sell", slot: 1 });
    expect(rig.state.money).toBe(500);
    expect(rig.state.players.p0?.inv[1]).toBeNull();
    expect(rig.state.samples.cur.p0?.act).toBe(0);
    expect(() => rig.act(0, { type: "sell", slot: 1 })).toThrow("Nothing in that slot.");
  });

  it("refuses a sale from too far away", () => {
    const rig = createRig(1);
    rig.place(0, C - 9, C + 0.5);
    rig.give(0, "iron-ore", 1);
    expect(() => rig.act(0, { type: "sell", slot: 0 })).toThrow("Too far away.");
    expect(countItem(must(rig.state.players.p0).inv, "iron-ore")).toBe(1);
  });

  it("stops money at MONEY_MAX", () => {
    const rig = createRig(1);
    rig.state.money = MONEY_MAX - 50;
    rig.place(0, C - 4, C + 0.5);
    rig.give(0, "iron-ore", 5);
    rig.act(0, { type: "sell", slot: 0 });
    expect(rig.state.money).toBe(MONEY_MAX);
  });
});
