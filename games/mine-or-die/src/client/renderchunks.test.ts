/**
 * The frame far out, end to end with fake pictures: a few chunk images and no tiles, what stands up
 * still sorting with the people, and a tap still finding the trees in the images.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Sprite, Sprites } from "../art/sprites";
import { OVERLAY_TREE } from "../gen";
import { locate, terrainOf, type WorldView } from "../world";
import type { View } from "./geometry";
import { perfStats } from "./perfstats";
import { createRenderer, NO_EXTRAS, type Renderer, type ScenePlayer } from "./render";

type Tag = "chunk" | "tree" | "player" | "rock" | "ground" | "crafter" | "other";
const tags = new WeakMap<object, Tag>();

function fakeSprites(): Sprites {
  const made = new Map<string, Sprite>();
  const tagOf = (n: string): Tag => {
    if (n === "tree") return "tree";
    if (n === "crafter") return "crafter";
    if (n === "figure") return "player";
    if (n === "rockFace" || n === "rockCap") return "rock";
    if (n === "ground" || n === "water") return "ground";
    return "other";
  };
  const sprite = (n: string, args: unknown[]): Sprite => {
    // Called for every tile of every frame: no `JSON.stringify` for the numbers.
    let key = n;
    for (const a of args) key += `:${typeof a === "number" ? a : JSON.stringify(a)}`;
    let s = made.get(key);
    if (!s) {
      const canvas = {} as HTMLCanvasElement;
      tags.set(canvas, tagOf(n));
      // a crafter's body is 164 x 116 px, anchored 82 across and 34 down
      s =
        n === "crafter"
          ? { canvas, w: 164, h: 116, ax: 82, ay: 34, scale: 1, solid: () => true }
          : { canvas, w: 40, h: 60, ax: 20, ay: 50, scale: 1, solid: () => true };
      made.set(key, s);
    }
    return s;
  };
  // What goes on a crafter's body has no picture here, so only the body can make the cache draw a tree again.
  const bare = new Set(["gantry", "beacon", "crafterShadow", "crafterWindow"]);
  const getters = new Map<string, (...args: unknown[]) => Sprite | null>();
  return new Proxy({} as Sprites, {
    get: (_t, name) => {
      const n = String(name);
      let fn = getters.get(n);
      if (!fn) {
        fn = (...args: unknown[]) => (bare.has(n) ? null : sprite(n, args));
        getters.set(n, fn);
      }
      return fn;
    },
  });
}

/** A 2D context that logs the kind of every picture put on it. */
function fakeContext(log: Tag[]): CanvasRenderingContext2D {
  return new Proxy(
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
  ) as unknown as CanvasRenderingContext2D;
}

const world = (): WorldView => ({
  seed: 1,
  settings: { side: 128, orePlenty: "normal" },
  chunks: {},
});

function setup() {
  const log: Tag[] = [];
  const main = { getContext: () => fakeContext(log) } as unknown as HTMLCanvasElement;
  let chunkCanvases = 0;
  vi.stubGlobal("document", {
    createElement: () => {
      chunkCanvases++;
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => fakeContext([]),
      } as unknown as HTMLCanvasElement;
      tags.set(canvas, "chunk");
      return canvas;
    },
  });
  const renderer = createRenderer(main, fakeSprites());
  return { renderer, log, chunkCanvases: () => chunkCanvases };
}

/** Frames until nothing is painted any more: the images are all there. */
function settle(r: Renderer, w: WorldView, view: View, players: ScenePlayer[], log: Tag[]): void {
  for (let i = 0; i < 600; i++) {
    log.length = 0;
    r.draw(w, view, players, 1000, NO_EXTRAS);
    if (perfStats.cached === 1 && perfStats.chunksPainted === 0) return;
  }
  throw new Error("the images never settled");
}

/** A tree of the map, and a tile of chunk coordinates to centre the view on. */
function aTree(w: WorldView): { x: number; y: number } {
  for (let cy = 0; cy < 8; cy++) {
    for (let cx = 0; cx < 8; cx++) {
      const t = terrainOf(w, cx, cy);
      for (let i = 0; i < 256; i++) {
        if (t.overlay[i] === OVERLAY_TREE) {
          return { x: cx * 16 + (i % 16), y: cy * 16 + Math.floor(i / 16) };
        }
      }
    }
  }
  throw new Error("no tree");
}

/** Cuts every other tree around, so the only tree on the screen is `tree`. */
function alone(w: WorldView, tree: { x: number; y: number }): void {
  const cx0 = Math.floor(tree.x / 16);
  const cy0 = Math.floor(tree.y / 16);
  for (let cy = cy0 - 2; cy <= cy0 + 2; cy++) {
    for (let cx = cx0 - 2; cx <= cx0 + 2; cx++) {
      if (cx < 0 || cy < 0 || cx > 7 || cy > 7) continue;
      const t = terrainOf(w, cx, cy);
      const trees: Record<string, 0 | 1> = {};
      for (let i = 0; i < 256; i++) {
        const x = cx * 16 + (i % 16);
        const y = cy * 16 + Math.floor(i / 16);
        if (t.overlay[i] === OVERLAY_TREE && !(x === tree.x && y === tree.y)) trees[i] = 0;
      }
      w.chunks[`${cx},${cy}`] = { trees };
    }
  }
}

const player = (x: number, y: number): ScenePlayer => ({
  seat: 0,
  x,
  y,
  face: 0,
  working: false,
  job: 0,
  progress: 0,
  colour: "#e04040",
});

afterEach(() => vi.unstubAllGlobals());

describe("the frame far out", () => {
  it("draws pictures of chunks and walks no tile once they are painted", () => {
    const { renderer, log } = setup();
    const w = world();
    // The owner's measurement: zoom 0.24 on a 1680 x 973 screen.
    const view: View = { x: 64, y: 64, zoom: 0.24, w: 1680, h: 973 };
    settle(renderer, w, view, [], log);
    expect(perfStats.cached).toBe(1);
    expect(perfStats.tilesVisited).toBe(0);
    expect(perfStats.tilesDrawn).toBe(0);
    // Only the pit is drawn by sprite: its glow, its shadow and itself.
    expect(perfStats.spritesDrawn).toBe(3);
    expect(perfStats.chunksDrawn).toBeGreaterThan(100);
    // Each image is a few copies, one per band that holds something: hundreds, not 44,000 tiles.
    expect(log.length).toBeLessThan(1500);
    expect(log.filter((t) => t === "chunk").length).toBeGreaterThanOrEqual(perfStats.chunksDrawn);
    expect(perfStats.chunkMB).toBeGreaterThan(0);
    expect(perfStats.chunkMB).toBeLessThan(48);
  });

  it("is cached at the lowest zoom of normal play on a 1680 x 973 screen, inside the budget", () => {
    for (const zoom of [0.7, 0.5, 0.3]) {
      const { renderer, log } = setup();
      const view: View = { x: 64, y: 64, zoom, w: 1680, h: 973 };
      settle(renderer, world(), view, [], log);
      expect(perfStats.cached).toBe(1);
      expect(perfStats.tilesVisited).toBe(0);
      expect(perfStats.chunkMB).toBeLessThan(96);
      expect(perfStats.chunksKept).toBeGreaterThan(perfStats.chunksDrawn / 2);
    }
  });

  it("lets the images go after a while of frames that do not use them, below the cache zoom too", () => {
    const { renderer, log } = setup();
    const w = world();
    settle(renderer, w, { x: 64, y: 64, zoom: 0.3, w: 1680, h: 973 }, [], log);
    expect(perfStats.chunkMB).toBeGreaterThan(0);
    // A view too small for them (a phone at 0.7): drawn tile by tile, images kept for now.
    const small: View = { x: 64, y: 64, zoom: 0.7, w: 390, h: 844 };
    renderer.draw(w, small, [], 5000, NO_EXTRAS);
    expect(perfStats.cached).toBe(0);
    expect(perfStats.chunkMB).toBeGreaterThan(0);
    // Twenty seconds on: gone.
    renderer.draw(w, small, [], 30000, NO_EXTRAS);
    expect(perfStats.chunkMB).toBe(0);
  });

  it("is the old tile by tile frame from the zoom the cache starts at, and makes no images", () => {
    const { renderer, log, chunkCanvases } = setup();
    const w = world();
    const view: View = { x: 64, y: 64, zoom: 1, w: 390, h: 700 };
    renderer.draw(w, view, [], 1000, NO_EXTRAS);
    expect(perfStats.cached).toBe(0);
    expect(perfStats.tilesVisited).toBe(perfStats.tilesDrawn);
    expect(perfStats.tilesVisited).toBeGreaterThan(300);
    expect(chunkCanvases()).toBe(0);
    expect(log.length).toBeGreaterThan(300);
  });

  it("walks as many tiles at the cache's own edge: the view's diamond, not its square", () => {
    const { renderer } = setup();
    const w = world();
    const view: View = { x: 64, y: 64, zoom: 0.76, w: 1680, h: 973 };
    renderer.draw(w, view, [], 1000, NO_EXTRAS);
    expect(perfStats.cached).toBe(0);
    expect(perfStats.tilesVisited).toBe(perfStats.tilesDrawn);
  });

  it("draws a tree again on top of a player behind it, and under a player in front of it", () => {
    const { renderer, log } = setup();
    const w = world();
    const tree = aTree(w);
    alone(w, tree);
    const view: View = { x: tree.x + 0.5, y: tree.y + 0.5, zoom: 0.5, w: 800, h: 600 };

    const behind = [player(tree.x - 0.2, tree.y - 0.2)];
    settle(renderer, w, view, behind, log);
    expect(perfStats.staticsRedrawn).toBeGreaterThan(0);
    // The tree is in the picture and again after the player.
    const p = log.indexOf("player");
    expect(p).toBeGreaterThan(-1);
    expect(log.slice(p + 1)).toContain("tree");

    const front = [player(tree.x + 2.2, tree.y + 2.2)];
    log.length = 0;
    renderer.draw(w, view, front, 1000, NO_EXTRAS);
    const q = log.indexOf("player");
    expect(q).toBeGreaterThan(-1);
    // Whatever tree is drawn again here is drawn before the player: the player stands over it.
    expect(log.slice(q + 1)).not.toContain("tree");
  });

  it("draws a tree again on top of a crafter it stands in front of, and not one it stands behind", () => {
    const { renderer, log } = setup();
    const w = world();
    const tree = aTree(w);
    alone(w, tree);
    const put = (x: number, y: number): void => {
      const at = locate(x, y);
      const delta = w.chunks[at.key] ?? {};
      w.chunks[at.key] = {
        ...delta,
        b: { [at.index]: { id: 1, kind: "crafter-1", x, y, rot: 0, by: "p" } },
        machine: { [at.index]: { in: [], out: 0, t: 0 } },
      };
    };
    const view: View = { x: tree.x + 0.5, y: tree.y + 0.5, zoom: 0.5, w: 800, h: 600 };
    // Four tiles up and one across from the tree: its body, depth x + y + 3, is behind the tree.
    put(tree.x - 4, tree.y - 1);
    settle(renderer, w, view, [], log);
    const c = log.indexOf("crafter");
    expect(c).toBeGreaterThan(-1);
    expect(perfStats.staticsRedrawn).toBeGreaterThan(0);
    expect(log.slice(c + 1)).toContain("tree");

    // One tile on and across the other way: the crafter is in front of the tree, drawn last.
    const front = setup();
    const w2 = world();
    alone(w2, tree);
    const at = locate(tree.x + 1, tree.y);
    w2.chunks[at.key] = {
      ...(w2.chunks[at.key] ?? {}),
      b: { [at.index]: { id: 1, kind: "crafter-1", x: tree.x + 1, y: tree.y, rot: 0, by: "p" } },
      machine: { [at.index]: { in: [], out: 0, t: 0 } },
    };
    settle(front.renderer, w2, view, [], front.log);
    expect(front.log.indexOf("crafter")).toBeGreaterThan(-1);
    expect(front.log.slice(front.log.indexOf("crafter") + 1)).not.toContain("tree");
  });

  it("redraws nothing when nothing moves near anything tall", () => {
    const { renderer, log } = setup();
    const w = world();
    const view: View = { x: 64, y: 64, zoom: 0.4, w: 800, h: 600 };
    settle(renderer, w, view, [], log);
    expect(perfStats.staticsRedrawn).toBe(0);
  });

  it("lets a tap land on a tree that only the image holds", () => {
    const { renderer, log } = setup();
    const w = world();
    const tree = aTree(w);
    const view: View = { x: tree.x + 0.5, y: tree.y + 0.5, zoom: 0.5, w: 800, h: 600 };
    settle(renderer, w, view, [], log);
    expect(perfStats.staticsRedrawn).toBe(0);
    const trees = renderer.pickables().filter((p) => p.kind === "tree");
    expect(trees.some((p) => p.tx === tree.x && p.ty === tree.y)).toBe(true);
    // Where the picture of the tree was put: the middle of the screen.
    const hit = trees.find((p) => p.tx === tree.x && p.ty === tree.y);
    expect(hit && Math.abs(hit.x + 20 * hit.zs - 400)).toBeLessThan(40);
  });

  it("lists the same things in draw order: back to front", () => {
    const { renderer, log } = setup();
    const w = world();
    const tree = aTree(w);
    const view: View = { x: tree.x + 0.5, y: tree.y + 0.5, zoom: 0.5, w: 800, h: 600 };
    settle(renderer, w, view, [player(tree.x, tree.y)], log);
    const picks = renderer.pickables();
    expect(picks.length).toBeGreaterThan(5);
    // Rock and trees at greater depth come later in the list.
    const depth = (p: { tx: number; ty: number }) => p.tx + p.ty;
    for (let i = 1; i < picks.length; i++) {
      const a = picks[i - 1] as (typeof picks)[number];
      const b = picks[i] as (typeof picks)[number];
      expect(depth(a) - depth(b)).toBeLessThanOrEqual(3);
    }
  });
});
