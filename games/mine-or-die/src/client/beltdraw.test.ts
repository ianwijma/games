/**
 * Every item of a belt run is drawn (2C, "Belts on guests"): on straight and turning belts and while
 * it glides, above the belt surfaces. The page has only what the area carries: a run's item and rate,
 * the same on the owner's page and on a guest's.
 */
import { describe, expect, it } from "vitest";
import { encodeContent, fullPart } from "../area/chunk";
import { type AreaCache, applyArea, cacheView, createAreaCache } from "../area/guest";
import type { Sprite, Sprites } from "../art/sprites";
import { pitCentre } from "../gen";
import type { ItemId } from "../items";
import { createRig, type Rig } from "../testing";
import { BeltRuns } from "./beltruns";
import { createRenderer, NO_EXTRAS } from "./render";

const C = pitCentre(128);
const Y = C + 6;
const X0 = C + 4;

type Tag = "item" | "belt" | "other";
const tags = new WeakMap<object, Tag>();

function fakeSprites(): Sprites {
  const made = new Map<string, Sprite>();
  const sprite = (key: string, tag: Tag): Sprite => {
    let s = made.get(key);
    if (!s) {
      const canvas = {} as HTMLCanvasElement;
      tags.set(canvas, tag);
      s = { canvas, w: 10, h: 10, ax: 0, ay: 0, scale: 1, solid: () => false } as Sprite;
      made.set(key, s);
    }
    return s;
  };
  return new Proxy({} as Sprites, {
    get: (_t, name) => {
      const n = String(name);
      const tag: Tag =
        n === "beltItem" ? "item" : n === "beltBase" || n === "beltTop" ? "belt" : "other";
      return (...args: unknown[]) => sprite(`${n}:${args.join(":")}`, tag);
    },
  });
}

/** A canvas that records the kind of every picture drawn, in order. */
function fakeCanvas(log: Tag[]): HTMLCanvasElement {
  const c = new Proxy(
    {},
    {
      get: (_t, name) =>
        name === "drawImage"
          ? (image: object) => log.push(tags.get(image) ?? "other")
          : name === "measureText"
            ? () => ({ width: 10 })
            : () => undefined,
      set: () => true,
    },
  );
  return { getContext: () => c } as unknown as HTMLCanvasElement;
}

/** A straight line of 4 belts east, then a turn south: 2 more tiles. One run of 6. */
function layout(rig: Rig): void {
  for (let i = 0; i < 4; i++) rig.put("belt", X0 + i, Y, 0);
  rig.put("belt", X0 + 4, Y, 1);
  rig.put("belt", X0 + 4, Y + 1, 1);
}

/** 15 items on the run: 2.5 a tile, which the host rounds to a level of 3. */
const MIX: ItemId[][] = [
  ["coal", "iron-ore", "coal", "coal"],
  ["coal", "coal"],
  ["coal", "iron-ore", "coal"],
  ["coal"],
  ["coal", "coal", "wood"],
  ["coal", "coal"],
];
const AT = [
  [X0, Y],
  [X0 + 1, Y],
  [X0 + 2, Y],
  [X0 + 3, Y],
  [X0 + 4, Y],
  [X0 + 4, Y + 1],
] as const;

function fillMixed(rig: Rig): void {
  MIX.forEach((items, j) => {
    const [x, y] = AT[j] as readonly [number, number];
    rig.fill(
      x,
      y,
      items.map((item) => [item, 1] as [ItemId, number]),
      12 + (j % 3) * 2,
    );
  });
}

/** The page's cache of the chunks the belts stand in, as the owner sends them. */
function pageOf(rig: Rig): AreaCache {
  const cache = createAreaCache();
  let ver = 0;
  for (const key of Object.keys(rig.world.chunks)) {
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    const content = encodeContent(rig.world, cx, cy, {});
    applyArea(cache, { k: "ch", key, ver: ++ver, i: 0, n: 1, p: fullPart(content) });
  }
  return cache;
}

const view = { x: X0 + 2, y: Y + 1, zoom: 1, w: 390, h: 700 };

function frameLog(cache: AreaCache, sim: BeltRuns, now: number): Tag[] {
  const log: Tag[] = [];
  const renderer = createRenderer(fakeCanvas(log), fakeSprites());
  const world = cacheView(cache, 12345, { side: 128, orePlenty: "normal" });
  sim.advance(now, cache, world);
  renderer.draw(world, view, [], now, {
    ...NO_EXTRAS,
    pictures: { belts: sim, mines: new Map(), ores: new Map(), chests: new Map(), arms: new Map() },
  });
  return log;
}

function check(log: Tag[], total: number): void {
  expect(log.filter((t) => t === "item").length).toBe(total);
  const lastBelt = log.lastIndexOf("belt");
  const firstItem = log.indexOf("item");
  expect(lastBelt).toBeGreaterThan(-1);
  expect(firstItem).toBeGreaterThan(lastBelt); // items above every belt bed and top
}

describe("belt items are all drawn", () => {
  it("every item of the run, on straight and turning belts, while gliding", () => {
    const rig = createRig(1);
    layout(rig);
    fillMixed(rig);
    const cache = pageOf(rig);
    const sim = new BeltRuns();
    // 3 to a tile on 6 tiles: 18, in every frame, wherever the pattern is.
    for (let f = 0; f < 90; f++) check(frameLog(cache, sim, 1000 + f * 17), 18);
  });

  it("a backed-up run shows four to a tile, packed", () => {
    const rig = createRig(1);
    layout(rig);
    for (const [x, y] of AT) {
      rig.fill(x, y, [["coal", 4]]);
    }
    // The run has stood full and still long enough for the host to call it backed up.
    const cache = createAreaCache();
    const streak: Record<string, number> = {};
    for (let n = 0; n < 4; n++) {
      for (const key of Object.keys(rig.world.chunks)) {
        const [cx, cy] = key.split(",").map(Number) as [number, number];
        const content = encodeContent(rig.world, cx, cy, streak);
        applyArea(cache, { k: "ch", key, ver: n + 1, i: 0, n: 1, p: fullPart(content) });
      }
    }
    const sim = new BeltRuns();
    for (let f = 0; f < 30; f++) check(frameLog(cache, sim, 1000 + f * 17), 24);
  });

  it("a page whose chunk has not arrived draws no items", () => {
    const rig = createRig(1);
    layout(rig);
    fillMixed(rig);
    const log = frameLog(createAreaCache(), new BeltRuns(), 1000);
    expect(log.filter((t) => t === "item")).toHaveLength(0);
  });
});
