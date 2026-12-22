/**
 * The belt net (2C, "Belts on guests"): the one function that moves items on the owner's side and on
 * a page's side, proven equal to the host's belt rule; the item on the wire; what a page refuses.
 */
import { describe, expect, it } from "vitest";
import { advanceQueue, type BeltQueue, canEnter } from "../beltflow";
import { ITEM_IDS } from "../items";
import { BELT_GAP, BELT_TICKS_PER_TILE, TUNING } from "../tuning";
import {
  ADD,
  ANCHOR,
  accepts,
  applyNews,
  BLOCK,
  itemKind,
  itemPlace,
  type Net,
  type NetRun,
  newNet,
  packItem,
  runAt,
  runId,
  stepNet,
  TAKE,
  validNews,
} from "./beltnet";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const T = BELT_TICKS_PER_TILE;

/** A run of `length` belts with items at `places` (front first), as a net holds it. */
function runOf(
  id: number,
  length: number,
  places: number[],
  o: { to?: number; blocked?: boolean } = {},
): NetRun {
  return {
    id,
    length,
    total: length * T,
    items: places.map((c) => ({ c, k: 0, p: c })),
    blocked: o.blocked ?? false,
    to: o.to ?? -1,
  };
}

function netOf(...runs: NetRun[]): Net {
  const net = newNet();
  for (const r of runs) net.runs.set(r.id, r);
  net.tick = 0;
  return net;
}

/** Item places (front first) on a belt tile of the host: each at least a gap behind the one ahead. */
function queue(rand: () => number): number[] {
  const out: number[] = [];
  let at = T - Math.floor(rand() * 5);
  while (out.length < TUNING.beltCap && at >= 0 && rand() < 0.8) {
    out.push(at);
    at -= BELT_GAP + Math.floor(rand() * 5);
  }
  return out;
}

describe("an item on the wire", () => {
  it("is its place along the run times 256, plus its kind, a kind being 0 to 255", () => {
    for (const kind of [0, 1, ITEM_IDS.length - 1, 128, 255]) {
      for (const place of [0, 1, 16, 255, 4096]) {
        const packed = packItem(place, kind);
        expect(itemPlace(packed)).toBe(place);
        expect(itemKind(packed)).toBe(kind);
      }
    }
    expect(packItem(4096, 255)).toBe(4096 * 256 + 255);
  });

  it("takes the highest item id there is, and refuses a kind that is not one", () => {
    const last = ITEM_IDS.length - 1;
    expect(validNews([ADD, 3, packItem(20, last), 0])).toBe(true);
    expect(validNews([ADD, 3, packItem(20, ITEM_IDS.length), 0])).toBe(false);
    // 255 is inside the number; it is refused only while no item has that id.
    expect(ITEM_IDS.length).toBeLessThan(256);
    expect(validNews([ADD, 3, packItem(20, 255), 0])).toBe(false);
    const net = netOf(runOf(runId(3, 4, 3), 4, []));
    applyNews(net, 3, 4, [ADD, 3, packItem(20, last), 0], 0);
    applyNews(net, 3, 4, [ADD, 3, packItem(40, 255), 0], 0);
    expect((net.runs.get(runId(3, 4, 3)) as NetRun).items.map((i) => i.k)).toEqual([255, last]);
  });

  it("refuses what is not well formed: a page takes no other", () => {
    for (const bad of [
      [ANCHOR, 3, 2, -1, 0, packItem(33, 0)], // past the end of two belts
      [ANCHOR, 3, 2, -1, 0, packItem(5, 0), packItem(20, 0)], // not front first
      [ANCHOR, 3, 0, -1, 0], // a run of no belts
      [ANCHOR, 3, 2, -1, 2],
      [ANCHOR, 256, 2, -1, 0],
      [ADD, 3, packItem(5, 0)], // no rank
      [ADD, 3, -1, 0],
      [TAKE, 3, 1.5],
      [BLOCK, 3, 1, 2],
      [99, 3],
      [],
    ]) {
      expect(validNews(bad), JSON.stringify(bad)).toBe(false);
    }
    expect(validNews("anchor")).toBe(false);
    expect(validNews([ANCHOR, 3, 2, -1, 0, packItem(30, 1), packItem(12, 2)])).toBe(true);
  });

  it("names a run by its chunk and start tile, and gives the same back", () => {
    for (const [cx, cy, index] of [
      [0, 0, 0],
      [4095, 4095, 255],
      [3, 4, 112],
    ] as const) {
      expect(runAt(runId(cx, cy, index))).toEqual({ cx, cy, index });
    }
  });
});

describe("the net moves items as the host's belt rule does", () => {
  it("on a belt held at the end: the same places tick by tick, over many queues", () => {
    const rand = mulberry32(5);
    for (let n = 0; n < 200; n++) {
      const places = queue(rand);
      const host: BeltQueue = places.map((c) => ["iron-ore", c]);
      const net = netOf(runOf(1, 1, places, { blocked: true }));
      for (let tick = 0; tick < 24; tick++) {
        advanceQueue(host);
        stepNet(net);
        expect((net.runs.get(1) as NetRun).items.map((i) => i.c)).toEqual(host.map((e) => e[1]));
      }
    }
  });

  it("takes a new item at the start under the host's rule (`canEnter`)", () => {
    const rand = mulberry32(6);
    for (let n = 0; n < 500; n++) {
      const places = queue(rand);
      const host: BeltQueue = places.map((c) => ["iron-ore", c]);
      expect(accepts(runOf(1, 1, places)), places.join(",")).toBe(canEnter(host));
    }
  });

  it("hands the front item to the next run when it takes it, and holds it when it does not", () => {
    // A (one belt) hands over to B (one belt): B's last item is a gap in, so it takes the item.
    const a = runOf(1, 1, [T, 8], { to: 2 });
    const b = runOf(2, 1, [10, BELT_GAP]);
    const net = netOf(a, b);
    stepNet(net);
    expect(a.items.map((i) => i.c)).toEqual([9]);
    expect(b.items.map((i) => i.c)).toEqual([11, 5, 0]);
    // B full (four items): A's front waits at its end.
    const c = runOf(3, 1, [T, 12], { to: 4 });
    const d = runOf(4, 1, [16, 12, 8, 4], { blocked: true });
    const full = netOf(c, d);
    for (let i = 0; i < 6; i++) stepNet(full);
    expect(c.items.map((i) => i.c)).toEqual([T, 12]);
    expect(d.items.map((i) => i.c)).toEqual([16, 12, 8, 4]);
  });

  it("lets the front item go at a free end, and holds it at a blocked one", () => {
    const free = netOf(runOf(1, 1, [14, 10]));
    const held = netOf(runOf(1, 1, [14, 10], { blocked: true }));
    for (let i = 0; i < 5; i++) {
      stepNet(free);
      stepNet(held);
    }
    expect((free.runs.get(1) as NetRun).items.map((i) => i.c)).toEqual([15]);
    expect((held.runs.get(1) as NetRun).items.map((i) => i.c)).toEqual([16, 12]);
  });

  it("hands over only while the target run is in the net", () => {
    const a = runOf(1, 1, [T], { to: 2 });
    const alone = netOf(a);
    for (let i = 0; i < 3; i++) stepNet(alone);
    // Nothing there to take it, and not blocked: it went.
    expect(a.items).toHaveLength(0);
  });
});
