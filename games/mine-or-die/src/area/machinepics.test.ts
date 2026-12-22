/**
 * 3A "Sync", the picture of a smelter or crafter in the chunk (`mc`): what it says, how long
 * "working" is held, what a guest refuses, what a machine-only chunk leaves behind, what a steady
 * machine costs the stream and what a dense chunk costs in pieces. The last group runs over the
 * real session (`openTable`), which `npm run test:async` runs again behind a delayed worker port.
 */
import { describe, expect, it } from "vitest";
import { pitCentre } from "../gen";
import { ITEM_IDS, type ItemId } from "../items";
import { RECIPE_LIST, recipesFor } from "../recipes";
import { type Rig, rigFrom } from "../testing";
import { TICK_RATE, TUNING } from "../tuning";
import type { BuildingKind, MachineState } from "../types";
import { deltaOf, locate } from "../world";
import { applyPart, encodeContent } from "./chunk";
import { chunkVersion, machinesOf } from "./guest";
import { openTable } from "./harness";
import { link, rigOf } from "./link";
import { type Json, MACHINE_STATUS, pieceBytes } from "./wire";

/** The map these tests stand on: larger than the rig's small one, for the chunks they name. */
const SIDE = 512;
const C = pitCentre(SIDE);
const X = C + 5;
const Y = C + 6;
const KEY = `${Math.floor(X / 16)},${Math.floor(Y / 16)}`;
const BL = "0".repeat(64);

/** A machine of `kind` at (x, y) with the fields of `patch` set. */
function station(
  rig: Rig,
  kind: BuildingKind,
  x: number,
  y: number,
  patch: Partial<MachineState> = {},
): MachineState {
  rig.put(kind, x, y, 0);
  const m = rig.machineAt(x, y) as MachineState;
  Object.assign(m, structuredClone(patch));
  return m;
}

/** What a seat's page holds of the machine whose origin is (x, y): `[recipe, status]` as the page reads them. */
function shown(l: ReturnType<typeof link>, x = X, y = Y): [string | null, string] | undefined {
  const m = machinesOf(l.cache, `${Math.floor(x / 16)},${Math.floor(y / 16)}`).find(
    (i) => i.index === locate(x, y).index,
  );
  return m && [m.recipe, m.status];
}

describe("the picture of a machine in the chunk", () => {
  it("says the recipe's place in the list and the status's number, per machine", () => {
    const rig = rigOf(2, SIDE);
    // Statuses by hand: no recipe norecipe 4; inputs and fuel there working 0; no input idle 1;
    // inputs but no coal nofuel 3; output at 20 full 2.
    station(rig, "smelter", X, Y);
    station(rig, "smelter", X + 3, Y, { r: "iron-plate", in: [1], f: 1 });
    station(rig, "smelter", X + 6, Y, { r: "iron-plate", in: [0], f: 1 });
    station(rig, "smelter", X + 9, Y, { r: "iron-plate", in: [1] });
    station(rig, "smelter", X + 6, Y + 3, { r: "copper-plate", in: [1], f: 1, out: 20 });
    const content = encodeContent(rig.world, 16, 16, {});
    const at = (x: number, y: number) => content.mc[locate(x, y).index];
    expect(at(X, Y)).toEqual([-1, 4]);
    expect(at(X + 3, Y)).toEqual([0, 0]);
    expect(at(X + 6, Y)).toEqual([0, 1]);
    expect(at(X + 9, Y)).toEqual([0, 3]);
    expect(at(X + 6, Y + 3)).toEqual([1, 2]);
    expect(RECIPE_LIST[1]?.id).toBe("copper-plate");
  });

  it("a seat reads it from the chunk, in range, whoever owns the world", () => {
    const rig = rigOf(2, SIDE);
    station(rig, "smelter", X, Y, { r: "iron-plate", in: [1], f: 1 });
    station(rig, "crafter-1", X + 4, Y, { r: "gear", in: [0] });
    for (const seat of [0, 1]) {
      const l = link(rig, seat);
      l.step();
      expect(shown(l)).toEqual(["iron-plate", "working"]);
      expect(shown(l, X + 4, Y)).toEqual(["gear", "idle"]);
    }
  });

  it("a chunk encoded for the first time shows what is there, and the busy picture is held after", () => {
    const rig = rigOf(2, SIDE);
    const m = station(rig, "smelter", X, Y, { r: "iron-plate", in: [0], f: 1 });
    const l = link(rig, 0);
    l.step();
    expect(shown(l)).toEqual(["iron-plate", "idle"]); // nothing was working before it
    // Working shows at once ...
    m.in = [1];
    l.step();
    expect(shown(l)).toEqual(["iron-plate", "working"]);
    // ... and is left when an encode has not seen it for the hold. It was last seen at tick T; the
    // encodes come every 4 ticks, so 116 ticks later it still works and 120 later it does not.
    m.in = [0];
    const T = rig.world.area.ticks;
    const seen: Record<number, string> = {};
    for (let k = 1; k <= 31; k++) {
      rig.run(4);
      l.step();
      seen[rig.world.area.ticks - T] = (shown(l) as [string, string])[1];
    }
    expect(seen[TUNING.pictureHoldTicks - 4]).toBe("working");
    expect(seen[TUNING.pictureHoldTicks]).toBe("idle");
    expect(seen[TUNING.pictureHoldTicks + 4]).toBe("idle");
  });

  it("a hold that restarts: a machine seen working again is held from then on", () => {
    const rig = rigOf(1, SIDE);
    const m = station(rig, "smelter", X, Y, { r: "iron-plate", in: [1], f: 1 });
    const l = link(rig, 0);
    l.step();
    m.in = [0];
    rig.run(80);
    l.step();
    expect(shown(l)?.[1]).toBe("working"); // 80 < 120
    m.in = [1];
    l.step(); // seen working at tick 80
    m.in = [0];
    rig.run(100);
    l.step();
    expect(shown(l)?.[1]).toBe("working"); // 100 after the last sight, not 180 after the first
    rig.run(24);
    l.step();
    expect(shown(l)?.[1]).toBe("idle"); // 124 after it
  });

  it("a recipe change shows at once and drops the hold", () => {
    const rig = rigOf(1, SIDE);
    const m = station(rig, "smelter", X, Y, { r: "iron-plate", in: [1], f: 1 });
    const l = link(rig, 0);
    l.step();
    m.in = [0];
    rig.run(8);
    l.step();
    expect(shown(l)).toEqual(["iron-plate", "working"]); // held
    m.r = "copper-plate";
    l.step();
    expect(shown(l)).toEqual(["copper-plate", "idle"]); // the new recipe, and no hold from the old
  });

  it("a machine that loses its recipe says so at once", () => {
    const rig = rigOf(1, SIDE);
    const m = station(rig, "smelter", X, Y, { r: "iron-plate", in: [1], f: 1 });
    const l = link(rig, 0);
    l.step();
    delete m.r;
    m.in = [];
    l.step();
    expect(shown(l)).toEqual([null, "norecipe"]);
  });
});

describe("what a guest takes of an mc entry", () => {
  const withB = (kind: string, mc: unknown) =>
    applyPart(null, {
      set: { b: { "5": [kind, 0, 1, "p"] }, mc: { "5": mc } },
      bl: BL,
    } as never);

  it("takes a recipe that kind makes on a smelter or crafter", () => {
    const gear = RECIPE_LIST.findIndex((r) => r.id === "gear");
    expect(withB("smelter", [0, 0])?.mc["5"]).toEqual([0, 0]);
    expect(withB("smelter", [-1, 4])?.mc["5"]).toEqual([-1, 4]);
    expect(withB("crafter-1", [gear, 1])?.mc["5"]).toEqual([gear, 1]);
  });

  it("refuses the whole part for a key that is no smelter or crafter", () => {
    expect(withB("arm", [-1, 4])).toBeNull();
    expect(withB("chest", [-1, 4])).toBeNull();
    expect(applyPart(null, { set: { mc: { "5": [-1, 4] } }, bl: BL })).toBeNull();
  });

  it("refuses a recipe the kind does not make", () => {
    const gear = RECIPE_LIST.findIndex((r) => r.id === "gear");
    const tooMany = RECIPE_LIST.findIndex(
      (r) => r.machine === "crafter" && !recipesFor("crafter-1").some((o) => o.id === r.id),
    );
    expect(tooMany).toBeGreaterThan(-1);
    expect(withB("smelter", [gear, 0])).toBeNull();
    expect(withB("crafter-1", [0, 0])).toBeNull();
    expect(withB("crafter-1", [tooMany, 0])).toBeNull();
  });

  it("refuses a wrong shape or range", () => {
    for (const bad of [
      [0],
      [0, 0, 0],
      [-2, 0],
      [RECIPE_LIST.length, 0],
      [0, -1],
      [0, MACHINE_STATUS.length],
      [0.5, 0],
      ["0", 0],
      1,
      null,
      { 0: 0, 1: 0 },
    ]) {
      expect(withB("smelter", bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("what a machine leaves behind", () => {
  it("a chunk with machines only is pruned when the machines are gone", () => {
    const rig = rigOf(1, SIDE);
    station(rig, "smelter", X, Y, { r: "iron-plate", in: [1], f: 1 });
    station(rig, "crafter-1", X + 4, Y);
    rig.put("arm", X + 8, Y, 0);
    rig.place(0, X + 4.5, Y + 4.5);
    const l = link(rig, 0);
    l.step();
    const rec = () => rig.world.area.chunks.get(KEY);
    const keys = () => Object.keys(rec()?.streak ?? {});
    // Three keys of each machine, four of the arm (mode, busy, item, item seen) and the flag that
    // the chunk has some of these.
    expect(keys().filter((k) => /^m[rsw]\d+$/.test(k))).toHaveLength(6);
    expect(keys().filter((k) => /^a[mbis]\d+$/.test(k))).toHaveLength(4);
    expect(rec()?.streak.hp).toBe(1);
    // The player takes all three away with the real action: the last building of the chunk goes,
    // and the chunk's delta is pruned with it, so `statePictures` has nothing to run on.
    for (const x of [X, X + 4, X + 8]) rig.act(0, { type: "remove", x, y: Y });
    expect(rig.world.chunks[KEY]).toBeUndefined();
    l.step();
    expect(keys().filter((k) => /^[a-z]{2,}\d+$/.test(k))).toEqual([]);
    expect(rec()?.streak.hp).toBe(0);
    expect(machinesOf(l.cache, KEY)).toEqual([]);
  });

  it("a machine replaced by one with no recipe on the same tile keeps no hold of the old one", () => {
    const rig = rigOf(1, SIDE);
    station(rig, "smelter", X, Y, { r: "iron-plate", in: [1], f: 1 });
    const l = link(rig, 0);
    l.step();
    expect(shown(l)?.[1]).toBe("working");
    const delta = deltaOf(rig.world, KEY);
    delete delta.b?.[locate(X, Y).index];
    delete delta.machine?.[locate(X, Y).index];
    station(rig, "smelter", X, Y);
    l.step();
    expect(shown(l)).toEqual([null, "norecipe"]);
  });
});

/** chest, arm, smelter, arm, chest in a row inside chunk 16,16: the smelter is fed and emptied by arms. */
function line(rig: Rig): MachineState {
  rig.put("chest", X - 2, Y, 0);
  rig.put("arm", X - 1, Y, 0);
  const m = station(rig, "smelter", X, Y, { r: "iron-plate", in: [0] });
  rig.put("arm", X + 2, Y, 0);
  rig.put("chest", X + 3, Y, 0);
  const source = rig.chestAt(X - 2, Y) as NonNullable<ReturnType<Rig["chestAt"]>>;
  source[0] = { item: "iron-ore", n: TUNING.stackSize };
  source[1] = { item: "coal", n: TUNING.stackSize };
  source[2] = { item: "iron-ore", n: TUNING.stackSize };
  return m;
}

/**
 * Chunk (cx, cy) full of machines and arms: 16 blocks of 4 x 4 tiles, a machine in the corner of
 * each and an arm on every other tile of the block.
 */
function denseMachines(rig: Rig, cx: number, cy: number): { machines: number; arms: number } {
  const kinds: BuildingKind[] = ["smelter", "crafter-1", "crafter-2", "crafter-3"];
  const size = (kind: BuildingKind): number => (kind === "smelter" ? 2 : 3);
  let machines = 0;
  let arms = 0;
  for (let block = 0; block < 16; block++) {
    const kind = kinds[block % 4] as BuildingKind;
    const ox = cx * 16 + (block % 4) * 4;
    const oy = cy * 16 + Math.floor(block / 4) * 4;
    const list = recipesFor(kind);
    const recipe = list[list.length - 1];
    if (!recipe) throw new Error("no recipe");
    station(rig, kind, ox, oy, {
      r: recipe.id,
      in: recipe.fed.map(() => 5),
      f: 3,
      out: 7,
    });
    machines += 1;
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        if (tx < size(kind) && ty < size(kind)) continue;
        rig.put("arm", ox + tx, oy + ty, ((tx + ty) % 4) as 0 | 1 | 2 | 3, "p000000000");
        const arm = rig.armAt(ox + tx, oy + ty) as NonNullable<ReturnType<Rig["armAt"]>>;
        arm.i = ITEM_IDS[(tx * 4 + ty) % ITEM_IDS.length] as ItemId;
        arm.p = (1 + (tx % 3)) as 1 | 2 | 3;
        arms += 1;
      }
    }
  }
  return { machines, arms };
}

describe("what a machine costs the stream", () => {
  const versionsOf = (pieces: { k: string; key?: string; ver?: number }[]): number[] =>
    pieces.filter((p) => p.k === "ch" && p.key === KEY).map((p) => p.ver as number);

  it("a smelter with an arm in and an arm out, fed for 60 s, makes at most 5 chunk versions", () => {
    const rig = rigOf(2, SIDE);
    line(rig);
    const l = link(rig, 0);
    const seen = new Set<number>();
    for (let tick = 0; tick < 60 * TICK_RATE; tick += 4) {
      rig.run(4);
      for (const v of versionsOf(l.step() as never)) seen.add(v);
    }
    expect(seen.size).toBeGreaterThan(0);
    expect(seen.size).toBeLessThanOrEqual(5);
    // It did work: 60 s are 18 crafts of 96 ticks (3.2 s) and the first needs a few ticks to arrive.
    const out = rig.chestAt(X + 3, Y) as NonNullable<ReturnType<Rig["chestAt"]>>;
    const plates = out.reduce((n, s) => n + (s?.item === "iron-plate" ? s.n : 0), 0);
    expect(plates).toBeGreaterThanOrEqual(16);
    expect(plates).toBeLessThanOrEqual(18);
  });

  it("a stopped one shows it within 5 s", () => {
    const rig = rigOf(2, SIDE);
    const m = line(rig);
    const l = link(rig, 0);
    for (let i = 0; i < 100; i++) {
      rig.run(4);
      l.step();
    }
    expect(shown(l)?.[1]).toBe("working");
    // Nothing more comes in; it stops when what it holds is used up.
    const source = rig.chestAt(X - 2, Y) as NonNullable<ReturnType<Rig["chestAt"]>>;
    source.fill(null);
    let stoppedAt = -1;
    let shownAt = -1;
    for (let i = 0; i < 100 && shownAt < 0; i++) {
      rig.run(4);
      l.step();
      const ticks = rig.world.area.ticks;
      if (stoppedAt < 0 && !m.w && (m.in[0] ?? 0) < 1) stoppedAt = ticks;
      if (shown(l)?.[1] === "idle") shownAt = ticks;
    }
    expect(stoppedAt).toBeGreaterThan(0);
    expect(shownAt).toBeGreaterThan(0);
    expect(shownAt - stoppedAt).toBeGreaterThanOrEqual(TUNING.pictureHoldTicks - 8);
    expect(shownAt - stoppedAt).toBeLessThanOrEqual(5 * TICK_RATE);
  });

  it("the densest chunk of machines and arms arrives in at most 8 pieces of 8 KB", () => {
    const rig = rigOf(1, SIDE);
    const cx = 3;
    const cy = 3;
    const { machines, arms } = denseMachines(rig, cx, cy);
    // By hand: 4 smelters with 12 arms each and 12 crafters with 7 each.
    expect(machines).toBe(16);
    expect(arms).toBe(4 * 12 + 12 * 7);
    const p = rig.head.players[rig.ids[0] as string];
    if (p) {
      p.x = (cx + 0.5) * 16;
      p.y = (cy + 0.5) * 16;
    }
    const l = link(rig, 0);
    const sent = l.step() as { k: string; key: string }[];
    const mine = sent.filter((d) => d.k === "ch" && d.key === `${cx},${cy}`);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThanOrEqual(8);
    for (const d of mine) expect(pieceBytes(l.id, d as unknown as Json)).toBeLessThanOrEqual(8192);
    expect(machinesOf(l.cache, `${cx},${cy}`)).toHaveLength(16);
    expect(Object.keys(encodeContent(rig.world, cx, cy, {}).am)).toHaveLength(arms);
  });
});

describe("the picture of a machine over the real session", () => {
  it("reaches a seat in range, owner or guest, and not one out of range", async () => {
    const r = await openTable(3, { side: 512 });
    const me = r.head().players[r.idOf(0)] as { x: number; y: number };
    const x = Math.floor(me.x) + 3;
    const y = Math.floor(me.y);
    const key = `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
    // Seat 1 goes 120 tiles away (a ghost can stand anywhere), and only then does the machine appear.
    expect((await r.t.tool(1, "ghost", { on: true })).outcome).toBe("accepted");
    await r.t.advance(700);
    let moved = false;
    for (let d = 0; d < 20 && !moved; d++) {
      moved = (await r.t.tool(1, "teleport", { x: x + 120, y: y + d })).outcome === "accepted";
      if (!moved) await r.t.advance(700); // the cheat is rate limited
    }
    expect(moved).toBe(true);
    await r.t.advance(1_000);
    station(rigFrom(r.head(), r.world()), "smelter", x, y, { r: "iron-plate", in: [1], f: 1 });
    await r.t.advance(1_500);
    const index = locate(x, y).index;
    for (const seat of [0, 2]) {
      const found = machinesOf(r.cacheOf(seat), key).find((m) => m.index === index);
      expect(found, `seat ${seat}`).toMatchObject({ recipe: "iron-plate", status: "working" });
    }
    // Seat 1 holds an older version of that chunk, or none: never the machine.
    expect(machinesOf(r.cacheOf(1), key)).toEqual([]);
    const ver = r.world().area.chunks.get(key)?.ver as number;
    expect(chunkVersion(r.cacheOf(1), key) ?? 0).toBeLessThan(ver);
  }, 60_000);
});
