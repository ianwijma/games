/**
 * The sprite cache. Every picture of the world is painted once onto its own off-screen canvas, on
 * first use, and drawn with `drawImage` after that: the frame loop paints no shapes. A sprite has
 * a logical size in px at zoom 1 and an anchor, the point of the picture that sits on the thing's
 * place in the world (a tile's top corner, a tree's foot). The canvas itself is `scale` times
 * larger, so a phone's pixels stay sharp.
 *
 * Without a 2D canvas (tests, very old browsers) every getter answers null and nothing is drawn.
 */
import type { ItemId } from "../items";
import type { Tool } from "../upgrades";
import { ARM_FRAMES, drawArm } from "./arm";
import { type Ctx, lighten } from "./draw";
import {
  drawBeltBase,
  drawBeltItemBody,
  drawBeltTop,
  drawChest,
  drawChestShadow,
  drawMine,
  drawMineShadow,
} from "./factory";
import { drawFigure, POSE_COUNT } from "./figure";
import { drawItem } from "./icons";
import {
  BOXES,
  type CrafterTier,
  crafterWindowBox,
  drawBeacon,
  drawCrafterBody,
  drawCrafterShadow,
  drawCrafterWindow,
  drawGantry,
  drawSmelterBody,
  drawSmelterFire,
  drawSmelterGlow,
  drawSmelterShadow,
  drawSmoke,
  SMOKE_FRAMES,
} from "./machines";
import { drawSplitterBay, drawSplitterInner, drawSplitterShadow } from "./pieces";
import {
  drawGround,
  drawRockCap,
  drawRockFace,
  drawWater,
  type GroundSpec,
  type RockCapSpec,
  type WaterSpec,
} from "./terrain";
import {
  drawConifer,
  drawLeafy,
  drawOre,
  drawPit,
  drawPitGlow,
  drawPitShadow,
  drawStump,
  drawWorkTile,
  type OreKind,
} from "./things";
import { drawStarterAxe, drawStarterPickaxe } from "./tools";
import { drawYoungTree, type YoungKind, type YoungStage } from "./youngtree";

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Logical size and anchor, px at zoom 1. */
  w: number;
  h: number;
  ax: number;
  ay: number;
  /** Canvas pixels per logical px. */
  scale: number;
  /** Is the picture opaque at (u, v), logical px from its top-left corner? */
  solid(u: number, v: number): boolean;
}

/** The part of the picture a pick test needs: its size and where it is opaque. */
export type SpriteShape = Pick<Sprite, "w" | "h" | "solid">;

export type TreeKind = "pine" | "pine-small" | "leaf0" | "leaf1" | "leaf2" | "leaf3";

export interface Sprites {
  readonly scale: number;
  ground(spec: GroundSpec): Sprite | null;
  water(spec: WaterSpec): Sprite | null;
  rockFace(side: "S" | "E", dz: number, shade: number): Sprite | null;
  rockCap(spec: RockCapSpec): Sprite | null;
  ore(kind: OreKind): Sprite | null;
  tree(kind: TreeKind): Sprite | null;
  stump(): Sprite | null;
  /** A planted young tree: a mound in a fence, `stage` 1 a sprout, 2 nearly grown. Anchored on its foot, like `tree`. */
  youngTree(kind: YoungKind, stage: YoungStage): Sprite | null;
  pit(): Sprite | null;
  pitShadow(): Sprite | null;
  pitGlow(): Sprite | null;
  /** The lit outline of the tile being worked, in the worker's colour; anchored on the tile's top corner. */
  workTile(colour: string): Sprite | null;
  /** `pose` is `POSE_IDLE`, `walkPose(frame)` or `swingPose(chop, frame)` from `figure.ts`. */
  figure(colour: string, face: 0 | 1 | 2 | 3, pose: number): Sprite | null;
  /** The figure as a ring and a tinted fill, for when it stands behind something tall. */
  outline(colour: string, face: 0 | 1 | 2 | 3, pose: number): Sprite | null;
  /** A data URL of the item's icon, for an `<img>`; null where there is no canvas. */
  iconUrl(item: ItemId): string | null;
  /** The icon of the poor tool a character starts with (not an item). */
  starterUrl(tool: Tool): string | null;
  /** The mine for a `rot` 0..3, anchored on its north corner (the building's x, y). */
  mine(rot: number): Sprite | null;
  /** The mine's shadow, anchored like the mine. Draw it on the ground, before the objects. */
  mineShadow(): Sprite | null;
  /** The chest (one look), anchored on its tile's north corner. */
  chest(): Sprite | null;
  /** The chest's shadow, anchored like the chest. Draw it on the ground, before the objects. */
  chestShadow(): Sprite | null;
  /** A belt's dark bed, anchored on its tile's north corner. `from` is null for a straight belt. */
  beltBase(dir: number, from: number | null): Sprite | null;
  /** A belt's surface; `frame` 0..BELT_FRAMES-1 is the chevron animation, anchored like the bed. */
  beltTop(dir: number, from: number | null, frame: number): Sprite | null;
  /** An item riding a belt, anchored on the spot of the belt where it lies. */
  beltItem(item: ItemId): Sprite | null;
  /** An item in an arm's hand (no plate under it), anchored on its foot. */
  heldItem(item: ItemId): Sprite | null;
  /**
   * One bay of a splitter for a `rot` 0..3: `lane` 0 is the anchor's tile, 1 the second. A bay stands
   * on one tile and is anchored on that tile's north corner, so it sorts like a 1 x 1 building; the
   * openings are cut out of it.
   */
  splitter(rot: number, lane: number): Sprite | null;
  /** The dark inside seen through a bay's openings, anchored like the bay; drawn under the items inside. */
  splitterInner(rot: number): Sprite | null;
  /** The splitter's shadow over both tiles, anchored on the anchor tile's north corner. */
  splitterShadow(rot: number): Sprite | null;
  /**
   * An arm for a `rot` 0..3 at `frame` 0..`ARM_FRAMES` of its swing (0 idle at the back, half way
   * waiting at the front), anchored on its tile's north corner. The item in its hand is not in it.
   */
  arm(rot: number, frame: number): Sprite | null;
  /** The smelter at rest for a `rot` 0..3, anchored on its north corner. Its fire and smoke are not in it. */
  smelter(rot: number): Sprite | null;
  /** What a burning smelter adds over its body (peeps, flames), anchored like it. */
  smelterFire(rot: number): Sprite | null;
  /** The smelter's shadow, anchored like it. Draw it on the ground, before the objects. */
  smelterShadow(rot: number): Sprite | null;
  /** A burning smelter's firelight on the ground: over the shadow, under the body. */
  smelterGlow(): Sprite | null;
  /** The smelter's smoke, `frame` 0..`SMOKE_FRAMES`-1 of its loop, anchored on the chimney's top. */
  smoke(frame: number): Sprite | null;
  /** The crafter of a tier at rest for a `rot` 0..3, anchored on its north corner. No gantries, lamp or lit window. */
  crafter(tier: CrafterTier, rot: number): Sprite | null;
  /** The crafter's shadow (the same for every tier and turn), anchored on its north corner. */
  crafterShadow(): Sprite | null;
  /** The lit work window of a working crafter, over its body; null where the front turns away. */
  crafterWindow(rot: number): Sprite | null;
  /** One gantry, anchored on the roof over the middle of its span: put one at each of the tier's `gantryAt`. */
  gantry(rot: number, working: boolean): Sprite | null;
  /** The crafter's lamp, anchored on its foot. */
  beacon(working: boolean): Sprite | null;
}

/** Frames of the belt surface animation. */
export const BELT_FRAMES = 8;

const canvasOk = (): boolean => typeof document !== "undefined";

/** How many sprite bitmaps this page has made and their size (4 bytes a pixel); read by the perf recorder. */
export const spriteStats = { made: 0, bytes: 0 };

function makeSprite(
  w: number,
  h: number,
  ax: number,
  ay: number,
  scale: number,
  draw: (c: Ctx) => void,
): Sprite | null {
  if (!canvasOk()) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const c = canvas.getContext("2d");
  if (!c) return null;
  spriteStats.made++;
  spriteStats.bytes += canvas.width * canvas.height * 4;
  c.setTransform(scale, 0, 0, scale, ax * scale, ay * scale);
  c.miterLimit = 4;
  draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  return {
    canvas,
    w,
    h,
    ax,
    ay,
    scale,
    solid(u, v) {
      const px = Math.floor(u * scale);
      const py = Math.floor(v * scale);
      if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return false;
      return (c.getImageData(px, py, 1, 1).data[3] as number) > 16;
    },
  };
}

/** Rock sprites come in many sizes; the cache keeps the newest few. */
class Lru<K, V> {
  private readonly map = new Map<K, V>();
  constructor(private readonly max: number) {}
  get(key: K, make: () => V): V {
    const hit = this.map.get(key);
    if (hit !== undefined) {
      this.map.delete(key);
      this.map.set(key, hit);
      return hit;
    }
    const made = make();
    this.map.set(key, made);
    if (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    return made;
  }
}

/** The closest the camera gets (`ZOOM_MAX` in `client/geometry.ts`; art does not import the client). */
const SPRITE_ZOOM_MAX = 2;
/** Most bitmap px per sprite unit: a 3x phone at full zoom would want 6, which is not worth the memory. */
export const SPRITE_SCALE_MAX = 4;
/** Big mountain sprites are capped lower, so a sharp phone does not hold hundreds of megabytes. */
export const ROCK_SCALE_MAX = 3;

/**
 * Bitmap px per sprite unit: what the closest zoom needs on this screen (`devicePixelRatio` x zoom,
 * rounded up so it is never upscaled), capped. Fixed per screen, so zooming never rebuilds a cache;
 * the wanted size is always at or below it and is drawn by downscaling.
 */
export function spriteScale(devicePixelRatio: number, zoomMax: number = SPRITE_ZOOM_MAX): number {
  const want = (Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1) * zoomMax;
  // The small epsilon keeps 1.5 x 2 = 3.0000000000000004 style float noise from costing a level.
  return Math.min(SPRITE_SCALE_MAX, Math.max(1, Math.ceil(want - 1e-6)));
}

/** The icon's bitmap scale: it is drawn at most 36 CSS px for a 48 unit box, so `dpr` is plenty. */
export function iconScale(devicePixelRatio: number): number {
  const dpr = Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1;
  return Math.min(SPRITE_SCALE_MAX, Math.max(2, Math.ceil(dpr - 1e-6)));
}

export function createSprites(devicePixelRatio = 1): Sprites {
  const scale = spriteScale(devicePixelRatio);
  const rockScale = Math.min(ROCK_SCALE_MAX, scale);
  const once = new Map<string, Sprite | null>();
  const cached = (key: string, make: () => Sprite | null): Sprite | null => {
    if (!once.has(key)) once.set(key, make());
    return once.get(key) ?? null;
  };
  // Per-tile getters run for every tile of every frame: their keys are integers, not strings.
  const tiles = new Map<number, Sprite | null>();
  const tileOnce = (key: number, make: () => Sprite | null): Sprite | null => {
    const hit = tiles.get(key);
    if (hit !== undefined) return hit;
    const made = make();
    tiles.set(key, made);
    return made;
  };
  const ores = new Map<string, Sprite | null>();
  const trees = new Map<string, Sprite | null>();
  const byKind = (m: Map<string, Sprite | null>, kind: string, make: () => Sprite | null) => {
    const hit = m.get(kind);
    if (hit !== undefined) return hit;
    const made = make();
    m.set(kind, made);
    return made;
  };
  /** A hash bucket value (a sixth step) as a small integer. */
  const step = (v: number): number => Math.round(v * 6);
  const GROUND_KINDS = ["l", "i", "c", "k", "s"];
  const faces = new Lru<number, Sprite | null>(400);
  const caps = new Lru<number, Sprite | null>(200);
  const figureSprites = new Map<string, (Sprite | null | undefined)[]>();
  const outlineSprites = new Map<string, (Sprite | null | undefined)[]>();
  const icons = new Map<ItemId | `starter-${Tool}`, string | null>();
  const icon = (key: ItemId | `starter-${Tool}`, draw: (c: Ctx) => void): string | null => {
    if (icons.has(key)) return icons.get(key) ?? null;
    let url: string | null = null;
    const s = makeSprite(48, 48, 24, 40, iconScale(devicePixelRatio), draw);
    if (s) {
      try {
        url = centred(s.canvas).toDataURL("image/png");
      } catch {
        url = null;
      }
    }
    icons.set(key, url);
    return url;
  };

  // Figures are looked up every frame for every player: a table per colour, indexed by facing and
  // pose, so the lookup builds nothing. A game has a handful of colours, so it is never evicted.
  const figureTable = (m: Map<string, (Sprite | null | undefined)[]>, colour: string) => {
    let t = m.get(colour);
    if (!t) {
      t = new Array<Sprite | null | undefined>(4 * POSE_COUNT).fill(undefined);
      m.set(colour, t);
    }
    return t;
  };
  const figure = (colour: string, face: 0 | 1 | 2 | 3, pose: number): Sprite | null => {
    const t = figureTable(figureSprites, colour);
    const i = face * POSE_COUNT + pose;
    let s = t[i];
    if (s === undefined) {
      s = makeSprite(96, 76, 48, 64, scale, (c) => drawFigure(c, colour, { face, pose }));
      t[i] = s;
    }
    return s;
  };

  return {
    scale,
    ground: (s) =>
      tileOnce(
        GROUND_KINDS.indexOf(s.kind) +
          8 * s.shade +
          32 * (s.blot ? 1 : 0) +
          64 * (s.bankS ? 1 : 0) +
          128 * (s.bankE ? 1 : 0) +
          256 * s.speck,
        // The spec is reused by the caller: keep a copy for drawing.
        () => {
          const spec = { ...s };
          return makeSprite(56, 40, 28, 3, scale, (c) => drawGround(c, spec));
        },
      ),
    water: (s) =>
      tileOnce(-1 - ((s.shallow ? 4 : 0) + s.variant), () => {
        const spec = { ...s };
        return makeSprite(56, 40, 28, 3, scale, (c) => drawWater(c, spec));
      }),
    rockFace: (side, dz, shade) =>
      faces.get((side === "S" ? 0 : 1) + 2 * dz + 8192 * step(shade), () =>
        makeSprite(56, dz + 40, 28, dz + 6, rockScale, (c) => drawRockFace(c, side, dz, shade)),
      ),
    rockCap: (s) => {
      const key =
        s.level + 4 * step(s.peak) + 32 * step(s.ax) + 256 * step(s.ay) + 2048 * step(s.shade);
      return caps.get(key, () => {
        const spec = { ...s };
        return makeSprite(56, 72, 28, 44, rockScale, (c) => drawRockCap(c, spec));
      });
    },
    ore: (kind) =>
      byKind(ores, kind, () => makeSprite(32, 28, 16, 22, scale, (c) => drawOre(c, kind, 1.05))),
    tree: (kind) =>
      byKind(trees, kind, () =>
        makeSprite(52, 66, 24, 54, scale, (c) => {
          if (kind === "pine") drawConifer(c, true);
          else if (kind === "pine-small") drawConifer(c, false);
          else drawLeafy(c, Number(kind.slice(4)));
        }),
      ),
    stump: () => cached("stump", () => makeSprite(44, 28, 20, 18, scale, drawStump)),
    // The box is a tree's (52 x 66, foot at 24, 54); the fence, mound shadow and the tallest leafy
    // crown (33 above the foot) all lie inside it.
    youngTree: (kind, stage) =>
      cached(`young-tree:${kind}:${stage}`, () =>
        makeSprite(52, 66, 24, 54, scale, (c) => drawYoungTree(c, kind, stage)),
      ),
    workTile: (colour) =>
      cached(`work-tile:${colour}`, () =>
        makeSprite(72, 44, 36, 9, scale, (c) => drawWorkTile(c, colour)),
      ),
    pit: () => cached("pit", () => makeSprite(168, 108, 84, 14, scale, drawPit)),
    pitShadow: () => cached("pit-shadow", () => makeSprite(176, 96, 84, 4, scale, drawPitShadow)),
    pitGlow: () =>
      cached("pit-glow", () => makeSprite(260, 260, 130, 130, Math.min(scale, 2), drawPitGlow)),
    mine: (rot) => {
      const k = ((rot % 4) + 4) % 4;
      return cached(`mine:${k}`, () => makeSprite(120, 130, 60, 76, scale, (c) => drawMine(c, k)));
    },
    mineShadow: () =>
      cached("mine-shadow", () => makeSprite(176, 96, 84, 4, scale, drawMineShadow)),
    chest: () => cached("chest", () => makeSprite(64, 70, 32, 44, scale, drawChest)),
    chestShadow: () =>
      cached("chest-shadow", () => makeSprite(96, 56, 36, 6, scale, drawChestShadow)),
    beltBase: (dir, from) =>
      cached(`belt-base:${dir}:${from ?? "s"}`, () =>
        makeSprite(60, 44, 30, 12, scale, (c) => drawBeltBase(c, dir, from)),
      ),
    beltTop: (dir, from, frame) =>
      cached(`belt-top:${dir}:${from ?? "s"}:${frame}`, () =>
        makeSprite(60, 44, 30, 12, scale, (c) => drawBeltTop(c, dir, from, frame / BELT_FRAMES)),
      ),
    beltItem: (item) =>
      cached(`belt-item:${item}`, () =>
        makeSprite(32, 32, 16, 26, scale, (c) => drawBeltItemBody(c, item)),
      ),
    heldItem: (item) =>
      cached(`held-item:${item}`, () =>
        makeSprite(32, 32, 16, 26, scale, (c) => {
          c.scale(0.72, 0.72);
          drawItem(c, item);
        }),
      ),
    splitter: (rot, lane) => {
      const k = ((rot % 4) + 4) % 4;
      const l = lane === 0 ? 0 : 1;
      return cached(`splitter:${k}:${l}`, () =>
        makeSprite(64, 72, 32, 42, scale, (c) => drawSplitterBay(c, k, l)),
      );
    },
    splitterInner: (rot) => {
      const k = ((rot % 4) + 4) % 4;
      return cached(`splitter-inner:${k}`, () =>
        makeSprite(64, 72, 32, 42, scale, (c) => drawSplitterInner(c, k)),
      );
    },
    splitterShadow: (rot) => {
      const k = ((rot % 4) + 4) % 4;
      return cached(`splitter-shadow:${k}`, () =>
        makeSprite(150, 74, 60, 18, scale, (c) => drawSplitterShadow(c, k)),
      );
    },
    arm: (rot, frame) => {
      const k = ((rot % 4) + 4) % 4;
      return cached(`arm:${k}:${frame}`, () =>
        makeSprite(130, 130, 65, 90, scale, (c) => drawArm(c, k, frame / ARM_FRAMES)),
      );
    },
    smelter: (rot) => {
      const k = ((rot % 4) + 4) % 4;
      const b = BOXES.smelterBody;
      return cached(`smelter:${k}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, scale, (c) => drawSmelterBody(c, k)),
      );
    },
    smelterFire: (rot) => {
      const k = ((rot % 4) + 4) % 4;
      const b = BOXES.smelterBody;
      return cached(`smelter-fire:${k}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, scale, (c) => drawSmelterFire(c, k)),
      );
    },
    smelterShadow: (rot) => {
      const k = ((rot % 4) + 4) % 4;
      const b = BOXES.smelterShadow;
      // A soft dark patch on the ground: half the pixels do (a 3 x 3's is 1.2 MB at 4x).
      return cached(`smelter-shadow:${k}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, Math.min(scale, 2), (c) => drawSmelterShadow(c, k)),
      );
    },
    smelterGlow: () => {
      const b = BOXES.smelterGlow;
      return cached("smelter-glow", () =>
        makeSprite(b.w, b.h, b.ax, b.ay, Math.min(scale, 2), drawSmelterGlow),
      );
    },
    smoke: (frame) => {
      const n = ((frame % SMOKE_FRAMES) + SMOKE_FRAMES) % SMOKE_FRAMES;
      const b = BOXES.smoke;
      return cached(`smoke:${n}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, Math.min(scale, 2), (c) => drawSmoke(c, n)),
      );
    },
    crafter: (tier, rot) => {
      const k = ((rot % 4) + 4) % 4;
      const b = BOXES.crafterBody;
      return cached(`crafter:${tier}:${k}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, scale, (c) => drawCrafterBody(c, k, tier)),
      );
    },
    crafterShadow: () => {
      const b = BOXES.crafterShadow;
      return cached("crafter-shadow", () =>
        makeSprite(b.w, b.h, b.ax, b.ay, Math.min(scale, 2), drawCrafterShadow),
      );
    },
    crafterWindow: (rot) => {
      const k = ((rot % 4) + 4) % 4;
      if (k > 1) return null;
      const b = crafterWindowBox(k);
      return cached(`crafter-window:${k}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, scale, (c) => drawCrafterWindow(c, k)),
      );
    },
    gantry: (rot, working) => {
      const k = ((rot % 4) + 4) % 4;
      const b = BOXES.gantry;
      return cached(`gantry:${k}:${working ? 1 : 0}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, scale, (c) => drawGantry(c, k, working)),
      );
    },
    beacon: (working) => {
      const b = BOXES.beacon;
      return cached(`beacon:${working ? 1 : 0}`, () =>
        makeSprite(b.w, b.h, b.ax, b.ay, scale, (c) => drawBeacon(c, working)),
      );
    },
    figure,
    outline: (colour, face, pose) => {
      const t = figureTable(outlineSprites, colour);
      const i = face * POSE_COUNT + pose;
      let s = t[i];
      if (s === undefined) {
        const src = figure(colour, face, pose);
        s = src ? silhouette(src, colour) : null;
        t[i] = s;
      }
      return s;
    },
    iconUrl: (item) => icon(item, (c) => drawItem(c, item)),
    starterUrl: (tool) =>
      icon(`starter-${tool}`, tool === "axe" ? drawStarterAxe : drawStarterPickaxe),
  };
}

/**
 * An icon centred on what is drawn: items are drawn standing on the ground (low in their box), so
 * next to text they sat low. Moves the visible pixels to the middle of the same box.
 */
function centred(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = src.getContext("2d");
  if (!c) return src;
  const { width: w, height: h } = src;
  const px = c.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((px[(y * w + x) * 4 + 3] ?? 0) > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return src;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  // Same size box, so items keep their sizes against each other; only the position moves.
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const o = out.getContext("2d");
  if (!o) return src;
  o.drawImage(src, x0, y0, bw, bh, Math.floor((w - bw) / 2), Math.floor((h - bh) / 2), bw, bh);
  return out;
}

/**
 * A figure's silhouette: a bright ring one step outside its shape and a half-clear fill of its
 * colour inside, so a player behind a tree or the pit still shows (the mockup's "after").
 */
function silhouette(src: Sprite, colour: string): Sprite | null {
  const m = 4;
  const w = src.w + 2 * m;
  const h = src.h + 2 * m;
  const out = makeSprite(w, h, src.ax + m, src.ay + m, src.scale, () => {});
  if (!out) return null;
  const c = out.canvas.getContext("2d");
  const ring = document.createElement("canvas");
  ring.width = out.canvas.width;
  ring.height = out.canvas.height;
  const r = ring.getContext("2d");
  if (!c || !r) return null;
  const s = src.scale;
  const put = (to: CanvasRenderingContext2D, dx: number, dy: number) =>
    to.drawImage(src.canvas, (m + dx) * s, (m + dy) * s, src.w * s, src.h * s);
  // The ring: the shape stamped around, tinted, with the shape itself cut out.
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    put(r, Math.cos(a) * 2.4, Math.sin(a) * 2.4);
  }
  r.globalCompositeOperation = "source-in";
  r.fillStyle = lighten(colour, 0.25);
  r.fillRect(0, 0, ring.width, ring.height);
  r.globalCompositeOperation = "destination-out";
  put(r, 0, 0);
  // The fill: the shape in the colour, half clear.
  c.globalAlpha = 0.5;
  put(c, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-in";
  c.fillStyle = colour;
  c.fillRect(0, 0, ring.width, ring.height);
  c.globalCompositeOperation = "source-over";
  c.drawImage(ring, 0, 0);
  return out;
}
