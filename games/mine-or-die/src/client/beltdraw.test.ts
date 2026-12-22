/**
 * Every item of a belt run is drawn (2C, "Belts on guests"): on straight and turning belts and while
 * it glides, above the belt surfaces. The page has only what the area carries: the items of each
 * run, the same on the owner's page and on a guest's.
 */
import { describe, expect, it } from "vitest";
import { type AreaCache, cacheView, createAreaCache } from "../area/guest";
import { link } from "../area/link";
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
/** The animation frame of every belt surface asked for, in order. */
const surfaceFrames: number[] = [];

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
      return (...args: unknown[]) => {
        if (n === "beltTop") surfaceFrames.push(args[2] as number);
        return sprite(`${n}:${args.join(":")}`, tag);
      };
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

/** 15 items on the run: 2.5 a tile. */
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

/** The page's cache of what the owner sends a seat standing by the belts: the chunks and the items. */
function pageOf(rig: Rig): AreaCache {
  rig.place(0, X0 + 2, Y + 1);
  const l = link(rig, 0);
  l.step();
  l.step();
  return l.cache;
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

/** One frame at page time `now`: the belt surfaces' animation frame it drew (all the same). */
function surfaceAt(
  renderer: ReturnType<typeof createRenderer>,
  cache: AreaCache,
  sim: BeltRuns,
  now: number,
  standing: boolean,
): number {
  surfaceFrames.length = 0;
  const world = cacheView(cache, 12345, { side: 128, orePlenty: "normal" });
  sim.advance(now, cache, world, standing ? 0 : 1);
  renderer.draw(world, view, [], now, {
    ...NO_EXTRAS,
    standing,
    pictures: { belts: sim, mines: new Map(), ores: new Map(), chests: new Map(), arms: new Map() },
  });
  expect(new Set(surfaceFrames).size).toBe(1);
  return surfaceFrames[0] as number;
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
    // The 15 items the run holds, in every frame, wherever the pattern is.
    for (let f = 0; f < 90; f++) check(frameLog(cache, sim, 1000 + f * 17), 15);
  });

  it("a backed-up run shows four to a tile, packed", () => {
    const rig = createRig(1);
    layout(rig);
    for (const [x, y] of AT) {
      rig.fill(x, y, [["coal", 4]]);
    }
    const cache = pageOf(rig);
    const sim = new BeltRuns();
    for (let f = 0; f < 30; f++) check(frameLog(cache, sim, 1000 + f * 17), 24);
  });

  it("the surface moves with page time while the factory runs, stands while it stands, and runs on from there", () => {
    const rig = createRig(1);
    layout(rig);
    const cache = pageOf(rig);
    const sim = new BeltRuns();
    const renderer = createRenderer(fakeCanvas([]), fakeSprites());
    // One tile in 1000 / 1.875 ms = 533.33 ms over 8 frames: a frame every 66.67 ms.
    const running = [0, 40, 80, 120, 160].map((t) =>
      surfaceAt(renderer, cache, sim, 1000 + t, false),
    );
    expect(running).toEqual([0, 0, 1, 1, 2]);
    // The factory stands for 120 ms of page time: the pattern stays at 2.
    for (const t of [200, 240, 280]) {
      expect(surfaceAt(renderer, cache, sim, 1000 + t, true)).toBe(2);
    }
    // It runs on from there: 60 ms more is 220 ms of movement in all, 3.3 frames.
    expect(surfaceAt(renderer, cache, sim, 1000 + 340, false)).toBe(3);
  });

  it("a page whose chunk has not arrived draws no items", () => {
    const rig = createRig(1);
    layout(rig);
    fillMixed(rig);
    const log = frameLog(createAreaCache(), new BeltRuns(), 1000);
    expect(log.filter((t) => t === "item")).toHaveLength(0);
  });
});
