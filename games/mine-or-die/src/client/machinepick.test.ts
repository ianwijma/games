/**
 * Tapping a machine by its picture (spec 3A, "Screens"): the tall part of a smelter or a crafter,
 * above its ground tiles, is the machine, as a mine's is. The pictures are fakes with the real sizes
 * (`BOXES`), opaque all over, so the positions are the boxes' and are worked out by hand.
 *
 * The view is 800 x 600 at zoom 1 and centred on the machine's north corner (BX, BY), so that corner
 * is at screen (400, 300): a tile is 52 x 26 px, +x runs down to the right and +y down to the left. A
 * picture's top-left corner is the anchor minus (ax, ay): the smelter body (112 x 124, anchor 56, 68)
 * covers x 344 to 456 and y 232 to 356; the crafter body (164 x 116, anchor 82, 34) covers x 318 to
 * 482 and y 266 to 382. The ground under a point is the `floor` of its tile: u = (x - 400) / 26 and
 * t = (y - 300) / 13 give the tile (BX + (u + t) / 2, BY + (t - u) / 2).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOXES } from "../art/machines";
import type { Sprite, Sprites } from "../art/sprites";
import { GROUND, pitCentre } from "../gen";
import type { BuildingKind } from "../types";
import { locate, tileAt, type WorldView } from "../world";
import type { View } from "./geometry";
import { pickAt } from "./pick";
import { createRenderer, NO_EXTRAS, type Renderer } from "./render";

/** What each fake picture was asked for, by the picture itself. */
const asked = new WeakMap<object, string>();

function fakeSprites(): Sprites {
  const made = new Map<string, Sprite>();
  const box = (name: string): { w: number; h: number; ax: number; ay: number } => {
    if (name === "smelter") return BOXES.smelterBody;
    if (name === "crafter") return BOXES.crafterBody;
    if (name === "arm") return { w: 130, h: 130, ax: 65, ay: 90 };
    return { w: 40, h: 60, ax: 20, ay: 50 };
  };
  return new Proxy({} as Sprites, {
    get:
      (_t, name) =>
      (...args: unknown[]) => {
        const key = `${String(name)}:${args.join(":")}`;
        let s = made.get(key);
        if (!s) {
          s = {
            canvas: {} as HTMLCanvasElement,
            scale: 1,
            solid: () => true,
            ...box(String(name)),
          };
          asked.set(s, key);
          made.set(key, s);
        }
        return s;
      },
  });
}

const context = new Proxy(
  {},
  {
    get: (_t, name) => (name === "measureText" ? () => ({ width: 10 }) : () => undefined),
    set: () => true,
  },
) as unknown as CanvasRenderingContext2D;

function setup(): Renderer {
  vi.stubGlobal("document", {
    createElement: () => ({ width: 0, height: 0, getContext: () => context }),
  });
  const main = { getContext: () => context } as unknown as HTMLCanvasElement;
  return createRenderer(main, fakeSprites());
}

afterEach(() => vi.unstubAllGlobals());

const empty = (): WorldView => ({
  seed: 1,
  settings: { side: 128, orePlenty: "normal" },
  chunks: {},
});

/**
 * A tile with six tiles of bare ground all round it (no tree, ore, rock, water or pit), so a tap
 * that hits no picture says "ground" and the tile it names is plain geometry.
 */
function clearing(): { x: number; y: number } {
  const w = empty();
  const pit = pitCentre(w.settings.side);
  for (let y = 10; y < 110; y++) {
    for (let x = 10; x < 110; x++) {
      let bare = Math.abs(x - pit) > 10 || Math.abs(y - pit) > 10;
      for (let dy = -6; bare && dy <= 6; dy++) {
        for (let dx = -6; bare && dx <= 6; dx++) {
          const t = tileAt(w, x + dx, y + dy);
          bare = t.ground === GROUND && t.ore === null && !t.tree;
        }
      }
      if (bare) return { x, y };
    }
  }
  throw new Error("no clearing");
}

const { x: BX, y: BY } = clearing();
const VIEW: View = { x: BX, y: BY, zoom: 1, w: 800, h: 600 };

/** A world with `things` standing on it: buildings by kind and tile, a record for each machine. */
function worldWith(...things: { kind: BuildingKind; x: number; y: number; rot: number }[]) {
  const w = empty();
  things.forEach((t, i) => {
    const at = locate(t.x, t.y);
    const delta = w.chunks[at.key] ?? {};
    w.chunks[at.key] = {
      ...delta,
      b: { ...delta.b, [at.index]: { id: i + 1, ...t, by: "p" } },
      ...(t.kind.startsWith("crafter") || t.kind === "smelter"
        ? { machine: { ...delta.machine, [at.index]: { in: [], out: 0, t: 0 } } }
        : {}),
    };
  });
  return w;
}

function tap(renderer: Renderer, w: WorldView, x: number, y: number, view: View = VIEW) {
  // Far out the chunk images take a few frames to be made; the machine stands in front of them.
  for (let i = 0; i < 40; i++) renderer.draw(w, view, [], 1000, NO_EXTRAS);
  return pickAt(renderer.pickables(), view, x, y);
}

/**
 * Per kind: the picture it asks for, the picture's box, a point in its tall part above the ground
 * tiles, and the bare tile under that point (from the north corner).
 */
const KINDS_UNDER_TEST = [
  // (400, 270): u = 0, t = -30 / 13 = -2.31, tile (BX - 1.15, BY - 1.15), which floors to (-2, -2).
  {
    kind: "smelter" as BuildingKind,
    asks: (rot: number) => `smelter:${rot}`,
    box: BOXES.smelterBody,
    tall: [400, 270],
    ground: [-2, -2],
  },
  // The three crafters share a picture box. (400, 280): t = -20 / 13 = -1.54, tile (-0.77, -0.77).
  ...([1, 2, 3] as const).map((tier) => ({
    kind: `crafter-${tier}` as BuildingKind,
    asks: (rot: number) => `crafter:${tier}:${rot}`,
    box: BOXES.crafterBody,
    tall: [400, 280],
    ground: [-1, -1],
  })),
];

describe("a tap on a machine's tall part", () => {
  for (const m of KINDS_UNDER_TEST) {
    for (const rot of [0, 1, 2, 3]) {
      it(`hits the ${m.kind} turned ${rot}, not the ground tile under the tap`, () => {
        const renderer = setup();
        const w = worldWith({ kind: m.kind, x: BX, y: BY, rot });
        const [x, y] = m.tall as [number, number];
        const [gx, gy] = m.ground as [number, number];
        expect(tap(renderer, w, x, y)).toEqual({ tx: BX, ty: BY, what: "machine" });
        // Without the machine the same tap is the bare tile above its north corner.
        expect(tap(setup(), empty(), x, y)).toEqual({ tx: BX + gx, ty: BY + gy, what: "ground" });
        // The list holds the machine's own picture for this rotation, drawn at its box.
        const listed = renderer.pickables().find((p) => p.kind === "machine");
        expect(asked.get(listed?.sprite as object)).toBe(m.asks(rot));
        expect([listed?.x, listed?.y, listed?.zs]).toEqual([400 - m.box.ax, 300 - m.box.ay, 1]);
      });
    }
  }

  it("hits the machines far out too, where the ground is drawn as chunk images", () => {
    // At zoom 0.5 the pictures are half size about the same anchor: the smelter's box is x 372 to
    // 428 and y 266 to 328, the crafter's x 359 to 441 and y 283 to 341.
    const far: View = { ...VIEW, zoom: 0.5 };
    const smelter = worldWith({ kind: "smelter", x: BX, y: BY, rot: 1 });
    // (400, 285): 15 px above the corner is 30 px of the picture, as at zoom 1.
    expect(tap(setup(), smelter, 400, 285, far)).toEqual({ tx: BX, ty: BY, what: "machine" });
    const crafter = worldWith({ kind: "crafter-2", x: BX, y: BY, rot: 3 });
    expect(tap(setup(), crafter, 400, 290, far)).toEqual({ tx: BX, ty: BY, what: "machine" });
    // Above the smelter's box (y 266): (400, 260) is bare ground, t = -40 / 6.5 = -6.15.
    expect(tap(setup(), smelter, 400, 260, far)).toEqual({
      tx: BX - 4,
      ty: BY - 4,
      what: "ground",
    });
  });

  it("leaves the tiles behind a machine to the ground, just outside its picture", () => {
    const renderer = setup();
    const w = worldWith({ kind: "smelter", x: BX, y: BY, rot: 0 });
    // Above the box (y 232): (400, 220), t = -80 / 13 = -6.15, tile (BX - 3.08, BY - 3.08).
    expect(tap(renderer, w, 400, 220)).toEqual({ tx: BX - 4, ty: BY - 4, what: "ground" });
    // Left of the box (x 344): (340, 300), u = -60 / 26 = -2.31, t = 0, tile (BX - 1.15, BY + 1.15).
    expect(tap(renderer, w, 340, 300)).toEqual({ tx: BX - 2, ty: BY + 1, what: "ground" });
    // Right of the crafter's box (x 482): (490, 300), u = 90 / 26 = 3.46, t = 0, tile (+1.73, -1.73).
    const crafter = worldWith({ kind: "crafter-1", x: BX, y: BY, rot: 0 });
    expect(tap(renderer, crafter, 490, 300)).toEqual({ tx: BX + 1, ty: BY - 2, what: "ground" });
  });

  it("goes to an arm in front of the machine", () => {
    const renderer = setup();
    // The arm is at (BX + 2, BY + 1): screen (400 + 26, 300 + 39), its picture 130 x 130 anchored
    // 65, 90, so it covers x 361 to 491 and y 249 to 379. It stands nearer the camera than the
    // smelter: depth BX + BY + 1 + 3 against BX + BY + 2.
    const w = worldWith(
      { kind: "smelter", x: BX, y: BY, rot: 0 },
      { kind: "arm", x: BX + 2, y: BY + 1, rot: 0 },
    );
    // (426, 330) is inside both pictures.
    expect(tap(renderer, w, 426, 330)).toEqual({ tx: BX + 2, ty: BY + 1, what: "arm" });
    // (400, 240) is above the arm's picture (y 249) and inside the smelter's (y 232): the machine.
    expect(tap(renderer, w, 400, 240)).toEqual({ tx: BX, ty: BY, what: "machine" });
  });
});
