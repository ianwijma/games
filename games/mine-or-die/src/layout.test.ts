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
import { plantProblem } from "./plant";
import { createRig, type Rig, rigFrom } from "./testing";
import type { BuildingKind, Rot } from "./types";
import { buildingAt, inMap, isPit, locate, tileAt, youngStage } from "./world";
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

/** Trees (3B) and the kept links live together: a tree is not a building, so no tree work touches them. */
describe("kept belt links and trees", () => {
  const hasBuildings = (rig: Rig, x: number, y: number): boolean => {
    const b = rig.world.chunks[locate(x, y).key]?.b;
    return b !== undefined && Object.keys(b).length > 0;
  };

  /**
   * A tile a sapling can go on, with a tile east of it a belt can go on, in a chunk that has buildings
   * (`withBuildings`) or none. The planter stands two tiles south of it, in reach of both.
   */
  function spot(rig: Rig, withBuildings: boolean): { x: number; y: number } {
    const found = rig.find((tile, x, y) => {
      if (hasBuildings(rig, x, y) !== withBuildings) return false;
      if (plantProblem(rig.world, { x: x + 0.5, y: y + 2.5 }, [], x, y) !== null) return false;
      return freeFor(rig, "belt", x + 1, y, 0) && tile.ore === null;
    });
    if (!found) throw new Error("no spot");
    rig.place(0, found.x + 0.5, found.y + 2.5);
    return found;
  }

  /** A rig with a factory (or none), and its layout made. */
  function rigWith(factory: boolean): Rig {
    const rig = createRig(1, { seed: 5 });
    if (factory) build(rig, mulberry32(3));
    rig.step();
    expect(layoutOf(rig.world).empty).toBe(!factory);
    return rig;
  }

  const treeOf = (rig: Rig, x: number, y: number) => {
    const { key, index } = locate(x, y);
    return rig.world.chunks[key]?.trees?.[index];
  };
  const growOf = (rig: Rig, x: number, y: number) => {
    const { key, index } = locate(x, y);
    return rig.world.chunks[key]?.grow?.[index];
  };
  const stageOf = (rig: Rig, x: number, y: number) => {
    const { key, index } = locate(x, y);
    return youngStage(rig.world.chunks[key], index);
  };

  function plantOn(rig: Rig, at: { x: number; y: number }): void {
    rig.give(0, "sapling", 1);
    const slot = invOf(rig.world, "p0").findIndex((s) => s?.item === "sapling");
    rig.act(0, { type: "plant", slot, x: at.x, y: at.y });
  }

  it.each([
    ["a chunk that has buildings", true, true],
    ["a chunk that has none", true, false],
    ["a world with no buildings at all", false, false],
  ])(
    "planting, growing through both stages and felling keep the same links, in %s",
    (_, factory, inBuilt) => {
      const rig = rigWith(factory);
      const first = layoutOf(rig.world);
      const at = spot(rig, inBuilt);
      rig.head.rate = 10;
      const stages = new Set<number>();
      const kept = () => expect(layoutOf(rig.world)).toBe(first);
      plantOn(rig, at);
      kept();
      expect(treeOf(rig, at.x, at.y)).toBe(2);
      while (treeOf(rig, at.x, at.y) === 2) {
        stages.add(stageOf(rig, at.x, at.y));
        rig.step();
        kept();
      }
      expect(stages).toEqual(new Set([1, 2]));
      expect(treeOf(rig, at.x, at.y)).toBe(1);
      rig.act(0, { type: "work", x: at.x, y: at.y });
      for (let i = 0; i < 40; i++) {
        rig.step();
        kept();
      }
      expect(treeOf(rig, at.x, at.y)).toBe(0);
    },
  );

  it("placing, removing and turning a building next to a young tree makes new links that equal a full computation", () => {
    const rig = rigWith(true);
    const at = spot(rig, true);
    plantOn(rig, at);
    const east = { x: at.x + 1, y: at.y };
    const belt = (rot: Rot) => {
      rig.give(0, "belt", 1);
      const slot = invOf(rig.world, "p0").findIndex((s) => s?.item === "belt");
      rig.act(0, { type: "place", item: "belt", slot, x: east.x, y: east.y, rot });
    };
    /** Runs a change to the buildings and checks the links it made. */
    const changed = (make: () => void): void => {
      const previous = layoutOf(rig.world);
      make();
      rig.step();
      const now = layoutOf(rig.world);
      expect(now).not.toBe(previous);
      expect(shape(now)).toEqual(shape(buildLayout(rig.world)));
      expect(stageOf(rig, at.x, at.y)).toBe(1);
    };
    changed(() => belt(0));
    changed(() => belt(1));
    changed(() => rig.act(0, { type: "remove", x: east.x, y: east.y }));
  });

  it.each([
    ["with buildings", true],
    ["with no buildings at all, where the factory step returns early", false],
  ])(
    "the time left goes down by exactly one per factory step at the rates 1 and 10, in a world %s",
    (_, factory) => {
      const rig = rigWith(factory);
      const { x, y } = spot(rig, factory);
      plantOn(rig, { x, y });
      for (const rate of [1, 10, 1, 10]) {
        rig.head.rate = rate;
        for (let i = 0; i < 20; i++) {
          const grow = growOf(rig, x, y) as number;
          const tick = rig.world.beltTick;
          rig.step();
          expect(rig.world.beltTick - tick).toBe(rate);
          expect(growOf(rig, x, y)).toBe(grow - (rig.world.beltTick - tick));
        }
      }
    },
  );
});
