/** The client's belt simulation (d159): items glide between the host's pictures and never go back. */
import { describe, expect, it } from "vitest";
import { beltPoint } from "../art/factory";
import { pitCentre } from "../gen";
import { createRig, type Rig } from "../testing";
import { BELT_TICKS_PER_TILE } from "../tuning";
import type { State } from "../types";
import { locate } from "../world";
import { BeltSim, STEP_MS } from "./beltsim";

const C = pitCentre(128);
const Y = C + 6;
const X0 = C + 4;

/** A guest's copy of the round: the buildings, but not what the belts hold. */
function guestOf(rig: Rig): State {
  const copy: State = structuredClone(rig.state);
  for (const delta of Object.values(copy.chunks)) {
    delete delta.belt;
    delete delta.mine;
    delete delta.chest;
  }
  return copy;
}

function line(rig: Rig, tiles: number): void {
  for (let i = 0; i < tiles; i++) rig.put("belt", X0 + i, Y, 0);
}

/** Where the only item is, in ticks from the start of the line (every tile is 16), drawn. */
function whereDrawn(sim: BeltSim, tiles: number): number | null {
  for (let i = 0; i < tiles; i++) {
    const at = locate(X0 + i, Y);
    const q = sim.tile(at.key, at.index);
    const e = q?.[0];
    if (e) return i * BELT_TICKS_PER_TILE + sim.drawPos(e);
  }
  return null;
}

const eventOf = (x: number, q: [string, number][]) => {
  const at = locate(x, Y);
  return { k: at.key, i: at.index, q };
};

describe("belt simulation", () => {
  it("draws an item strictly further on at every frame between two events", () => {
    const rig = createRig(1);
    line(rig, 8);
    const guest = guestOf(rig);
    const sim = new BeltSim();
    const first = eventOf(X0, [["coal", 0]]);
    sim.apply(first.k, first.i, first.q as never);
    let now = 1000;
    sim.advance(now, guest);
    let last = whereDrawn(sim, 8) as number;
    // 60 fps for 5 seconds: the item crosses 8 tiles in 128 ticks = 4.3 s.
    for (let f = 0; f < 250; f++) {
      now += 1000 / 60;
      sim.advance(now, guest);
      const at = whereDrawn(sim, 8) as number;
      if (at > 8 * BELT_TICKS_PER_TILE - 1.5) break; // reached the end of the line
      expect(at).toBeGreaterThan(last);
      last = at;
    }
    expect(last).toBeGreaterThan(5 * BELT_TICKS_PER_TILE);
  });

  it("also at 144 fps and at 20 fps, and a long pause does not make it jump", () => {
    for (const fps of [144, 20]) {
      const rig = createRig(1);
      line(rig, 8);
      const guest = guestOf(rig);
      const sim = new BeltSim();
      const e = eventOf(X0, [["coal", 0]]);
      sim.apply(e.k, e.i, e.q as never);
      let now = 0;
      sim.advance(now, guest);
      let last = whereDrawn(sim, 8) as number;
      for (let f = 0; f < 200; f++) {
        now += 1000 / fps;
        sim.advance(now, guest);
        const at = whereDrawn(sim, 8) as number;
        if (at > 7 * BELT_TICKS_PER_TILE) break;
        expect(at).toBeGreaterThanOrEqual(last);
        expect(at - last).toBeLessThan(2.5); // never more than a couple of ticks a frame
        last = at;
      }
    }
    const rig = createRig(1);
    line(rig, 8);
    const guest = guestOf(rig);
    const sim = new BeltSim();
    const e = eventOf(X0, [["coal", 0]]);
    sim.apply(e.k, e.i, e.q as never);
    sim.advance(0, guest);
    sim.advance(60_000, guest); // a hidden tab for a minute
    expect(whereDrawn(sim, 8) as number).toBeLessThan(10); // at most a few steps were played
  });

  it("follows the host: the same core gives the same tile and place after the same ticks", () => {
    const rig = createRig(1);
    line(rig, 6);
    rig.fill(X0, Y, [["coal", 2]], 8); // 8 and 4 along the first tile
    const sim = new BeltSim();
    const world = rig.state; // the host's own page also has the real items
    sim.advance(0, world);
    for (let tick = 1; tick <= 60; tick++) {
      rig.step();
      sim.advance(tick * STEP_MS + 0.5, world);
      for (let i = 0; i < 6; i++) {
        const at = locate(X0 + i, Y);
        expect(sim.tile(at.key, at.index)).toEqual(rig.beltAt(X0 + i, Y)?.q);
      }
    }
  });

  it("never draws an item backwards when an older-looking event arrives", () => {
    const rig = createRig(1);
    line(rig, 8);
    const guest = guestOf(rig);
    const sim = new BeltSim();
    const e = eventOf(X0, [["coal", 0]]);
    sim.apply(e.k, e.i, e.q as never);
    let now = 0;
    sim.advance(now, guest);
    let last = -1;
    for (let f = 0; f < 120; f++) {
      now += 1000 / 60;
      if (f === 40 || f === 70) {
        // An event made 8 ticks ago: the item was 8 ticks behind where the copy has it by now.
        const at = whereDrawn(sim, 8) as number;
        const tile = Math.floor(at / BELT_TICKS_PER_TILE);
        const old = Math.max(0, Math.floor(at - tile * BELT_TICKS_PER_TILE) - 8);
        const ev = eventOf(X0 + tile, [["coal", old]]);
        sim.apply(ev.k, ev.i, ev.q as never);
      }
      sim.advance(now, guest);
      const at = whereDrawn(sim, 8) as number;
      expect(at).toBeGreaterThan(last);
      last = at;
    }
  });

  it("takes an event that is ahead, and catches up on screen by a few ticks a step", () => {
    const rig = createRig(1);
    line(rig, 4);
    const guest = guestOf(rig);
    const sim = new BeltSim();
    const e = eventOf(X0, [["coal", 0]]);
    sim.apply(e.k, e.i, e.q as never);
    sim.advance(0, guest);
    const shown = whereDrawn(sim, 4) as number;
    const ahead = eventOf(X0, [["coal", 10]]);
    sim.apply(ahead.k, ahead.i, ahead.q as never);
    expect(sim.tile(ahead.k, ahead.i)?.[0]?.[1]).toBe(10); // the copy is right now
    let last = whereDrawn(sim, 4) as number;
    expect(last).toBeCloseTo(shown, 6); // but nothing jumped on screen
    for (let step = 1; step <= 30; step++) {
      sim.advance(step * STEP_MS + 0.5, guest);
      const at = whereDrawn(sim, 4) as number;
      expect(at).toBeGreaterThan(last);
      expect(at - last).toBeLessThanOrEqual(2 + 1e-9); // its own tick and one to catch up
      last = at;
    }
    expect(last).toBeCloseTo(shown + 40, 0); // 30 steps and the 10 it was ahead
  });

  it("keeps the gap and the cap when an event brings new items", () => {
    const rig = createRig(1);
    line(rig, 2);
    const guest = guestOf(rig);
    const sim = new BeltSim();
    const e = eventOf(X0, [["coal", 0]]);
    sim.apply(e.k, e.i, e.q as never);
    sim.advance(0, guest);
    // A mine put two more on at the start; the host's picture has all three.
    const all = eventOf(X0, [
      ["coal", 9],
      ["stone", 5],
      ["wood", 1],
    ]);
    sim.apply(all.k, all.i, all.q as never);
    const q = sim.tile(all.k, all.i) ?? [];
    expect(q.map((x) => x[0])).toEqual(["coal", "stone", "wood"]);
    for (let j = 1; j < q.length; j++) {
      expect(
        (q[j - 1] as [string, number])[1] - (q[j] as [string, number])[1],
      ).toBeGreaterThanOrEqual(4);
    }
  });

  it("an older event does not bring back an item that has moved on to the next tile", () => {
    const rig = createRig(1);
    line(rig, 3);
    const guest = guestOf(rig);
    const sim = new BeltSim();
    const first = eventOf(X0, [["coal", 12]]);
    sim.apply(first.k, first.i, first.q as never);
    sim.advance(0, guest);
    sim.advance(5 * STEP_MS + 1, guest); // it reached the end in step 4 and crossed
    const next = locate(X0 + 1, Y);
    expect(sim.tile(first.k, first.i)).toEqual([]);
    expect(sim.tile(next.key, next.index)?.map((e) => e[0])).toEqual(["coal"]);
    const old = eventOf(X0, [["coal", 14]]); // made two ticks before it left
    sim.apply(old.k, old.i, old.q as never);
    expect(sim.tile(first.k, first.i)).toEqual([]);
  });

  it("the pit takes an item that reaches it, and a removed belt takes its items with it", () => {
    const rig = createRig(1);
    for (let i = 0; i < 3; i++) rig.put("belt", C - 4 + i, C, 0); // the last one points into the pit
    const guest = guestOf(rig);
    const sim = new BeltSim();
    const at = locate(C - 2, C);
    sim.apply(at.key, at.index, [["coal", 12]]);
    sim.advance(0, guest);
    sim.advance(10 * STEP_MS + 1, guest);
    expect(sim.tile(at.key, at.index)).toEqual([]);
    // Remove the middle belt: the copy forgets it once the buildings change.
    const mid = locate(C - 3, C);
    delete guest.chunks[mid.key]?.b?.[mid.index];
    sim.invalidate();
    sim.advance(1000, guest);
    expect(sim.tile(mid.key, mid.index)).toBeUndefined();
  });

  describe("a chest in front of a belt", () => {
    /** Two belts east and a chest after them; the guest knows the buildings, not what is inside. */
    function chestLine() {
      const rig = createRig(1);
      line(rig, 2);
      rig.put("chest", X0 + 2, Y, 0);
      const guest = guestOf(rig);
      const sim = new BeltSim();
      const last = locate(X0 + 1, Y);
      const chest = locate(X0 + 2, Y);
      return { guest, sim, last, chest };
    }

    it("follows the host tick for tick while the chest has room", () => {
      const rig = createRig(1);
      line(rig, 3);
      rig.put("chest", X0 + 3, Y, 0);
      rig.fill(X0, Y, [["coal", 3]], 10);
      const sim = new BeltSim();
      sim.advance(0, rig.state);
      for (let tick = 1; tick <= 70; tick++) {
        rig.step();
        sim.advance(tick * STEP_MS + 0.5, rig.state);
        for (let i = 0; i < 3; i++) {
          const at = locate(X0 + i, Y);
          expect(sim.tile(at.key, at.index)).toEqual(rig.beltAt(X0 + i, Y)?.q);
        }
      }
      expect(rig.chestAt(X0 + 3, Y)).toEqual([{ item: "coal", n: 3 }, null, null]);
    });

    it("takes what reaches it while it is not said to be full", () => {
      const { guest, sim, last } = chestLine();
      sim.apply(last.key, last.index, [["coal", 12]]);
      sim.advance(0, guest);
      sim.advance(10 * STEP_MS + 1, guest);
      expect(sim.tile(last.key, last.index)).toEqual([]);
    });

    it("holds the item at the end while the chest is full, and lets it in when it is not", () => {
      const { guest, sim, last, chest } = chestLine();
      sim.setChest(chest.key, chest.index, true);
      sim.apply(last.key, last.index, [["coal", 12]]);
      sim.advance(0, guest);
      sim.advance(30 * STEP_MS + 1, guest);
      expect(sim.tile(last.key, last.index)).toEqual([["coal", BELT_TICKS_PER_TILE]]);
      sim.setChest(chest.key, chest.index, false);
      sim.advance(32 * STEP_MS + 1, guest);
      expect(sim.tile(last.key, last.index)).toEqual([]);
    });

    it("puts back an item the host's picture still has: the chest refused it", () => {
      const { guest, sim, last, chest } = chestLine();
      sim.apply(last.key, last.index, [["coal", 12]]);
      sim.advance(0, guest);
      sim.advance(6 * STEP_MS + 1, guest);
      expect(sim.tile(last.key, last.index)).toEqual([]); // let in: the chest was not known to be full
      // The host says the chest was full after all, and its picture has the coal at the end.
      sim.setChest(chest.key, chest.index, true);
      sim.apply(last.key, last.index, [["coal", BELT_TICKS_PER_TILE]]);
      expect(sim.tile(last.key, last.index)).toEqual([["coal", BELT_TICKS_PER_TILE]]);
      sim.advance(20 * STEP_MS + 1, guest);
      expect(sim.tile(last.key, last.index)).toEqual([["coal", BELT_TICKS_PER_TILE]]);
    });

    it("a belt past the chest, or a removed chest, leaves the item waiting at the end", () => {
      const { guest, sim, last, chest } = chestLine();
      sim.apply(last.key, last.index, [["coal", 12]]);
      sim.advance(0, guest);
      delete guest.chunks[chest.key]?.b?.[chest.index];
      sim.invalidate();
      sim.advance(30 * STEP_MS + 1, guest);
      expect(sim.tile(last.key, last.index)).toEqual([["coal", BELT_TICKS_PER_TILE]]);
    });
  });

  it("goes round a turn on the belt's arc: continuous, from edge to edge", () => {
    const out: [number, number] = [0, 0];
    // A belt going +y (1) fed from a belt going +x (0): comes in at the west edge, leaves by the south edge.
    beltPoint(1, 0, 0, out);
    expect(out[0]).toBeCloseTo(0, 6);
    expect(out[1]).toBeCloseTo(0.5, 6);
    beltPoint(1, 0, 1, out);
    expect(out[0]).toBeCloseTo(0.5, 6);
    expect(out[1]).toBeCloseTo(1, 6);
    let last = -1;
    for (let u = -0.0625; u <= 1.0001; u += 0.0625) {
      beltPoint(1, 0, u, out);
      const travelled = out[0] + out[1];
      expect(travelled).toBeGreaterThan(last); // always on its way
      last = travelled;
    }
    // Straight: along the middle of the tile.
    beltPoint(2, null, 0.25, out);
    expect(out[0]).toBeCloseTo(0.75, 6);
    expect(out[1]).toBeCloseTo(0.5, 6);
  });
});
