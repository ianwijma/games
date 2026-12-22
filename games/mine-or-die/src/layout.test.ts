/**
 * The kept belt links (2C): `stepFactory` links the belts once and again only when a building is
 * placed, removed or turned, a world is loaded or made. Two worlds run the same seeded random
 * factory with the same changes while running: one keeps its links, the other links from scratch
 * every tick (the old code path). After every tick the kept layout equals a full computation and
 * the two worlds are identical, so no item is lost or doubled and the order is the same.
 */
import { describe, expect, it } from "vitest";
import type { External } from "./beltflow";
import { build, mulberry32 } from "./client/beltfactory";
import { buildLayout, footprint, type Layout, layoutOf, touchBuildings } from "./factory";
import { GROUND } from "./gen";
import { createRig, type Rig, rigFrom } from "./testing";
import type { BuildingKind, Rot } from "./types";
import { buildingAt, inMap, isPit, tileAt } from "./world";
import { createWorld, dataOf, invOf } from "./worldstate";

/** What a layout says, without the closures and the identity of records. */
function shape(l: Layout): unknown {
  const ids = (xs: { id: string }[]) => xs.map((r) => r.id);
  const offers = (rows: (External | undefined)[][]) =>
    rows.map((row, n) => [n, row.map((e, p) => (e ? p : -1)).filter((p) => p >= 0)]);
  return {
    pieces: ids(l.pieces),
    mines: ids(l.mines),
    chests: ids(l.chests),
    arms: ids(l.arms),
    machines: ids(l.machines),
    pieceAt: [...l.pieceAt],
    mineOffers: offers(l.mineOffers),
    order: l.graph.order,
    links: l.graph.links.map((k) => ({
      kind: k.kind,
      cap: k.cap,
      ready: k.ready,
      gap: k.gap,
      feeders: k.feeders,
      outs: k.outs,
    })),
    empty: l.empty,
  };
}

const KINDS_TO_PLACE: BuildingKind[] = ["belt", "belt", "belt", "splitter", "chest", "arm"];

function freeFor(rig: Rig, kind: BuildingKind, x: number, y: number, rot: Rot): boolean {
  return footprint(kind, x, y, rot).every((t) => {
    if (!inMap(rig.world, t.x, t.y) || isPit(rig.world, t.x, t.y)) return false;
    if (buildingAt(rig.world, t.x, t.y)) return false;
    const tile = tileAt(rig.world, t.x, t.y);
    return tile.ground === GROUND && !tile.tree;
  });
}

/** One random change to the running factory, the same on every rig given. */
function change(rigs: Rig[], r: () => number): void {
  const x = 44 + Math.floor(r() * 12); // across the chunk edge at 48 and 64 vertically
  const y = 63 + Math.floor(r() * 20);
  const rot = Math.floor(r() * 4) as Rot;
  const kind = KINDS_TO_PLACE[Math.floor(r() * KINDS_TO_PLACE.length)] as BuildingKind;
  const how = Math.floor(r() * 5);
  for (const rig of rigs) {
    rig.place(0, x + 0.5, y + 0.5);
    const inv = invOf(rig.world, "p0");
    const slotOf = (k: string): number => inv.findIndex((s) => s?.item === k);
    try {
      if (how === 0 && freeFor(rig, kind, x, y, rot)) {
        rig.put(kind, x, y, rot);
      } else if (how === 1 && freeFor(rig, kind, x, y, rot)) {
        rig.give(0, kind, 1);
        rig.act(0, { type: "place", item: kind, slot: slotOf(kind), x, y, rot });
      } else if (how === 2) {
        rig.act(0, { type: "remove", x, y });
      } else {
        // Turn a belt (a belt placed onto a belt).
        rig.give(0, "belt", 1);
        rig.act(0, { type: "place", item: "belt", slot: slotOf("belt"), x, y, rot });
      }
    } catch {
      // A refused action changes nothing.
    }
  }
}

/** Reload: a new world from the saved data, and a copy of the head (what Continue does). */
function reload(rig: Rig): Rig {
  return rigFrom(structuredClone(rig.head), createWorld(structuredClone(dataOf(rig.world))));
}

function same(a: Rig, b: Rig, label: string): void {
  expect(JSON.stringify(a.copy()), label).toBe(JSON.stringify(b.copy()));
}

describe("kept belt links", () => {
  it("equal the full computation after every tick, in worlds that change while running", {
    timeout: 60_000,
  }, () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r = mulberry32(seed * 7919);
      let kept = createRig(1, { seed: 5 });
      let fresh = createRig(1, { seed: 5 });
      const layoutRand = mulberry32(seed);
      build(kept, layoutRand);
      build(fresh, mulberry32(seed));
      same(kept, fresh, `seed ${seed} start`);
      for (let tick = 1; tick <= 160; tick++) {
        if (r() < 0.25) change([kept, fresh], r);
        if (tick % 53 === 0) {
          kept = reload(kept);
          fresh = reload(fresh);
        }
        // The old code path: link again before the tick.
        touchBuildings(fresh.world);
        kept.step();
        fresh.step();
        const label = `seed ${seed} tick ${tick}`;
        expect(shape(layoutOf(kept.world)), label).toEqual(shape(buildLayout(kept.world)));
        same(kept, fresh, label);
      }
    }
  });

  it("keeps the same links while nothing about the buildings changes", () => {
    const rig = createRig(1, { seed: 5 });
    build(rig, mulberry32(3));
    rig.step();
    const first = layoutOf(rig.world);
    rig.run(20);
    expect(layoutOf(rig.world)).toBe(first);
  });
});
