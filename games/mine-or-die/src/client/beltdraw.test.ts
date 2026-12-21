/**
 * Every item on a belt is drawn, of every kind, on straight and turning belts and while it glides,
 * above the belt surfaces; a guest gets all of them from the `belt` events (owner report: coal and
 * iron ore were on the belts but only copper showed).
 */
import { describe, expect, it } from "vitest";
import type { Sprite, Sprites } from "../art/sprites";
import { pitCentre } from "../gen";
import type { ItemId } from "../items";
import { createRig, type Rig } from "../testing";
import type { Event, State } from "../types";
import { locate } from "../world";
import { BeltSim } from "./beltsim";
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

/** A straight line of 4 belts east, then a turn south: 2 more tiles. */
function layout(rig: Rig): void {
  for (let i = 0; i < 4; i++) rig.put("belt", X0 + i, Y, 0);
  rig.put("belt", X0 + 4, Y, 1);
  rig.put("belt", X0 + 4, Y + 1, 1);
}

const MIX: ItemId[][] = [
  ["coal", "iron-ore", "copper-ore", "coal"],
  ["iron-ore", "coal"],
  ["copper-ore", "iron-ore", "coal"],
  ["plank"],
  ["gear", "iron-plate", "wood"],
  ["coal", "iron-ore"],
];
const AT = [
  [X0, Y],
  [X0 + 1, Y],
  [X0 + 2, Y],
  [X0 + 3, Y],
  [X0 + 4, Y],
  [X0 + 4, Y + 1],
] as const;

function fillMixed(rig: Rig): number {
  let n = 0;
  MIX.forEach((items, j) => {
    const [x, y] = AT[j] as readonly [number, number];
    rig.fill(
      x,
      y,
      items.map((item) => [item, 1] as [ItemId, number]),
      12 + (j % 3) * 2,
    );
    n += items.length;
  });
  return n;
}

const view = { x: X0 + 2, y: Y + 1, zoom: 1, w: 390, h: 700 };

function frameLog(world: State, sim: BeltSim, now: number): Tag[] {
  const log: Tag[] = [];
  const renderer = createRenderer(fakeCanvas(log), fakeSprites());
  sim.advance(now, world);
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
  it("the host draws every item of every kind, on straight and turning belts, while gliding", () => {
    const rig = createRig(1);
    layout(rig);
    const total = fillMixed(rig);
    const sim = new BeltSim();
    for (let f = 0; f < 90; f++) {
      const log = frameLog(rig.state, sim, 1000 + f * 17);
      check(log, total);
    }
  });

  it("a guest draws every item the belt events carry, with no belt contents of its own", () => {
    const rig = createRig(1);
    layout(rig);
    const total = fillMixed(rig);
    const events: Event[] = [];
    // The host's own events: the first tick announces every tile once, with its whole queue.
    for (const e of rig.step()) if (e.t === "belt") events.push(e);
    expect(events.length).toBe(AT.length);
    const guest: State = structuredClone(rig.state);
    for (const d of Object.values(guest.chunks)) {
      delete d.belt;
      delete d.mine;
    }
    const sim = new BeltSim();
    for (const e of events) if (e.t === "belt") sim.apply(e.k, e.i, e.q);
    // Everything the host holds is known to the guest, kind for kind, tile for tile.
    let known = 0;
    MIX.forEach((_items, j) => {
      const [x, y] = AT[j] as readonly [number, number];
      const at = locate(x, y);
      const host = rig.beltAt(x, y)?.q.map((e) => e[0]) ?? [];
      const copy = sim.tile(at.key, at.index)?.map((e) => e[0]) ?? [];
      known += copy.length;
      expect(copy.slice().sort()).toEqual(host.slice().sort());
    });
    expect(known).toBe(total);
    for (let f = 0; f < 60; f++) {
      const log = frameLog(guest, sim, 5000 + f * 17);
      check(log, total);
    }
  });
});
