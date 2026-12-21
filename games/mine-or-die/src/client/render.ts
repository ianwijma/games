/**
 * The frame: culled isometric tiles, then everything that stands up, back to front by `x + y`,
 * then outlines for players hidden behind something tall. All pictures are cached sprites
 * (`art/sprites.ts`); the loop paints no shapes except the work bar.
 *
 * `draw` also works without a 2D context (tests): it still builds the list of what is on screen,
 * so name labels and tap picking see the same frame.
 */
import { ARM_FRAMES, armCycle, armFrame, armHand } from "../art/arm";
import { H } from "../art/draw";
import { beltPoint, CHEST_TOP } from "../art/factory";
import { POSE_FRAMES, POSE_IDLE, swingPose, walkPose } from "../art/figure";
import { ITEM_Z, insideItems, insideSpot, splitterLayout } from "../art/pieces";
import { BELT_FRAMES, type Sprite, type Sprites, type TreeKind } from "../art/sprites";
import {
  GROUND_BACK,
  type GroundSpec,
  type RockCapSpec,
  shadeOf,
  type WaterSpec,
} from "../art/terrain";
import type { OreKind } from "../art/things";
import { GROUND, MOUNTAIN, WATER } from "../gen";
import type { ItemId } from "../items";
import { tilesOf } from "../kinds";
import { labels as labelsOf } from "../labels";
import { BELT_TICKS_PER_TILE, TUNING, WORLD } from "../tuning";
import type { BuildingKind, Rot } from "../types";
import { locate, type WorldView } from "../world";
import type { Caret } from "./carets";
import { toScreen, toTile, type View } from "./geometry";
import { drawArmArrow, drawCaret, drawLabelStack, type LabelStack } from "./marks";
import { perfStats } from "./perfstats";
import type { Pickable, PickKind } from "./pick";
import { beltFrom, buildingsIn, NO_PICTURES, type Pictures, pictureKey } from "./scene";
import { createTileReader, type TileView } from "./terrain";

/** One tile of a ghost or of a belt not yet accepted, as the renderer draws it. */
export interface GhostDraw {
  kind: BuildingKind;
  x: number;
  y: number;
  rot: Rot;
  from: Rot | null;
  /** Green when it can be built, red when not; null for a pending ghost (neutral). */
  ok: boolean | null;
  /** A belt over a belt: "turn" points it the new way (marked with an arrow), "same" changes nothing. */
  over?: "turn" | "same" | null;
  /** A mine's ore as it will be built: the ghost wears its icon and name. */
  ore?: { item: ItemId; name: string };
}

/** What the board adds to a frame beyond the world itself. */
export interface Extras {
  /** The belt and mine pictures the host's events keep. */
  pictures: Pictures;
  /** Ghosts on top of everything: the one being placed, then the belts waiting for a verdict. */
  ghosts: readonly GhostDraw[];
  /** Seat colours by player id, for the mark on each mine. */
  colourOf(id: string): string | null;
  /** Test tools: draw the chunk grid (lines every chunk, "cx,cy" labels, changed chunks tinted). */
  grid?: boolean;
  /** In and out carets to draw on top of everything: the ghost's, and an open options menu's building's. */
  carets?: readonly Caret[];
  /** The host tick now (a fraction is fine) and the cheat time rate, to run the arms' swings. */
  clock?: { tick: number; rate: number };
}

export const NO_EXTRAS: Extras = { pictures: NO_PICTURES, ghosts: [], colourOf: () => null };
const NO_CLOCK = { tick: 0, rate: 1 };
/** How high an arm stands at most, px: its labels sit above this. */
const ARM_TOP = 58;

/** A belt's surface moves one tile in this many ms: as fast as it carries items and players (d159). */
const BELT_LOOP_MS = 1000 / TUNING.beltTilesPerSec;
/** Where the item being drawn is on its tile; reused so a frame allocates nothing for it. */
const itemAt: [number, number] = [0, 0];

/** A player as the renderer needs them. */
export interface ScenePlayer {
  seat: number;
  x: number;
  y: number;
  face: 0 | 1 | 2 | 3;
  working: boolean;
  /** What the work is: 0 none, 1 mine, 2 chop (the snapshot row's job). */
  job: 0 | 1 | 2;
  /** The tile the player tapped to start the work, known only for yourself; others are guessed. */
  target?: { x: number; y: number } | null;
  /** Job progress 0 to 1, drawn as a thin bar under the feet while working. */
  progress: number;
  colour: string;
}

/** Where a player's name goes: the point over the head, in the world view's px. */
export interface Label {
  seat: number;
  x: number;
  y: number;
  /** On screen at all. */
  visible: boolean;
  /** Hidden behind something tall (their outline is drawn). */
  hidden: boolean;
}

export interface Frame {
  labels: Label[];
}

/** Walk cycles per tile walked (one cycle is two steps). Owner, D1 play test: 0.5 looked too quick. */
export const STRIDE_CYCLES_PER_TILE = 1 / 3;
/** A walk pose is held this long after the last movement, so the gaps between snapshots do not flicker. */
export const WALK_HOLD_MS = 140;
/** One frame of the tool swing. */
export const SWING_FRAME_MS = 110;
/** A step bigger than this (tiles in one frame) is a jump, not a walk. */
const JUMP_TILES = 2;
/** The work tile pulses between these alphas, one pulse every `PULSE_MS`. */
const PULSE_MS = 900;

/** What the renderer remembers of one player between frames, to tell walking from standing. */
export interface Motion {
  x: number;
  y: number;
  /** Walk cycles done, growing with the distance walked. */
  phase: number;
  /** When the position last changed, ms. */
  movedAt: number;
  seen: boolean;
}

/** Moves the memory to the new position: walking adds to the stride, a jump only resets it. */
export function stepMotion(m: Motion, x: number, y: number, now: number): void {
  if (m.seen) {
    const dx = x - m.x;
    const dy = y - m.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 1e-6 && d2 < JUMP_TILES * JUMP_TILES) {
      m.phase += Math.sqrt(d2) * STRIDE_CYCLES_PER_TILE;
      m.movedAt = now;
    }
  }
  m.seen = true;
  m.x = x;
  m.y = y;
}

/** Which of the walk's four frames a stride is in. */
export const strideFrame = (phase: number): number =>
  Math.floor((phase - Math.floor(phase)) * POSE_FRAMES) % POSE_FRAMES;

/** Which of the swing's four frames the clock is in. */
export const swingFrame = (now: number): number => Math.floor(now / SWING_FRAME_MS) % POSE_FRAMES;

/** The figure's pose now: swinging while working, walking while it moved lately, else standing. */
export function poseOf(p: ScenePlayer, m: Motion, now: number): number {
  if (p.working) return swingPose(p.job === 2, swingFrame(now));
  if (now - m.movedAt < WALK_HOLD_MS) return walkPose(strideFrame(m.phase));
  return POSE_IDLE;
}

/**
 * The tile a working player works on. The snapshot carries the job and the facing but not the tile,
 * so it is the nearest tile in reach, on the side they face (`act.ts` turns a player toward a tile
 * along the stronger axis), where `has` says there is something to work. False when none.
 */
export function workTile(
  x: number,
  y: number,
  face: number,
  has: (tx: number, ty: number) => boolean,
  out: { x: number; y: number },
): boolean {
  const reach = TUNING.reachTiles;
  const span = Math.ceil(reach) + 1;
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  let best = reach * reach + 1e-9;
  let found = false;
  for (let ty = fy - span; ty <= fy + span; ty++) {
    for (let tx = fx - span; tx <= fx + span; tx++) {
      const dx = tx + 0.5 - x;
      const dy = ty + 0.5 - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > best) continue;
      const f = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3;
      if (f !== face || !has(tx, ty)) continue;
      best = d2;
      found = true;
      out.x = tx;
      out.y = ty;
    }
  }
  return found;
}

/**
 * The tile the player tapped, when it is still a valid job: in reach and something to work.
 * Otherwise (a refused tap, a tile since emptied) the caller falls back to the guess.
 */
export function knownTarget(
  p: ScenePlayer,
  has: (tx: number, ty: number) => boolean,
  out: { x: number; y: number },
): boolean {
  const t = p.target;
  if (!t) return false;
  const dx = t.x + 0.5 - p.x;
  const dy = t.y + 0.5 - p.y;
  const reach = TUNING.reachTiles;
  if (dx * dx + dy * dy > reach * reach + 1e-9 || !has(t.x, t.y)) return false;
  out.x = t.x;
  out.y = t.y;
  return true;
}

export interface Renderer {
  /** Fits the canvas to its box; returns the size in CSS px. */
  resize(): { w: number; h: number };
  /** `now` is the animation clock in ms; it defaults to the page's clock. */
  draw(
    world: WorldView,
    view: View,
    players: readonly ScenePlayer[],
    now?: number,
    extras?: Extras,
  ): Frame;
  /** What the last frame drew that a tap can land on, back to front. */
  pickables(): readonly Pickable[];
}

const ORE_KINDS: readonly OreKind[] = ["i", "c", "k", "s"];
/** How far a sprite reaches above and below its tile's corner, px at zoom 1, for culling. */
const REACH_UP = 120;
const REACH_DOWN = 44;
const REACH_SIDE = 40;
/** The hash buckets rock sprites are cached by: the mockup's smooth values, in three or two steps. */
const bucket3 = (h: number): number => (h < 1 / 3 ? 1 / 6 : h < 2 / 3 ? 0.5 : 5 / 6);
const bucket2 = (h: number): number => (h < 0.5 ? 0.25 : 0.75);

interface Item {
  /** Depth: `x + y` of where the thing stands. */
  k: number;
  /** Ties: the mountain first, then what stands near it. */
  pri: number;
  x: number;
  sprite: Sprite | null;
  /** The screen point the sprite's anchor sits on, and the draw scale (zoom x its own size). */
  sx: number;
  sy: number;
  zs: number;
  tall: boolean;
  kind: PickKind | "player" | "item";
  tx: number;
  ty: number;
  /** Index into the players, for "player". */
  who: number;
}

/**
 * How much of the building a ghost shows: half (d213 says about 45%; 50% read better on a phone),
 * so the ground and the carets show through. The tile tint under it stays, and so does the red one
 * for a refused spot.
 */
export const GHOST_ALPHA = 0.5;

const GHOST_GREEN = "rgba(90, 220, 130, 0.55)";
const GHOST_RED = "rgba(255, 72, 60, 0.6)";
const GHOST_NEUTRAL = "rgba(242, 239, 230, 0.22)";

/** A ghost: its tiles tinted green or red (neutral when waiting for a verdict), the building half clear over them. */
function drawGhost(
  c: CanvasRenderingContext2D,
  g: GhostDraw,
  view: View,
  sprites: Sprites,
  frame: number,
): void {
  // The box around every tile it covers (a mine 2 x 2, a splitter 1 x 2 turned `rot`).
  const covers = tilesOf(g.kind, g.x, g.y, g.rot);
  const left = Math.min(...covers.map((t) => t.x));
  const top = Math.min(...covers.map((t) => t.y));
  const right = Math.max(...covers.map((t) => t.x)) + 1;
  const bottom = Math.max(...covers.map((t) => t.y)) + 1;
  const a = toScreen(view, g.x, g.y);
  const b = toScreen(view, right, top);
  const d = toScreen(view, right, bottom);
  const e = toScreen(view, left, bottom);
  const o = toScreen(view, left, top);
  c.beginPath();
  c.moveTo(o.x, o.y);
  c.lineTo(b.x, b.y);
  c.lineTo(d.x, d.y);
  c.lineTo(e.x, e.y);
  c.closePath();
  c.fillStyle = g.ok === null ? GHOST_NEUTRAL : g.ok ? GHOST_GREEN : GHOST_RED;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = g.ok === null ? "rgba(242,239,230,0.6)" : g.ok ? "#7ce8a0" : "#ff6a5c";
  c.stroke();
  c.globalAlpha = GHOST_ALPHA;
  const parts =
    g.kind === "mine"
      ? [sprites.mine(g.rot)]
      : g.kind === "chest"
        ? [sprites.chest()]
        : g.kind === "belt"
          ? [sprites.beltBase(g.rot, g.from), sprites.beltTop(g.rot, g.from, frame)]
          : g.kind === "splitter"
            ? []
            : [sprites.arm(g.rot, 0)];
  for (const s of parts) if (s) putSprite(c, s, a.x, a.y, view.zoom);
  if (g.kind === "splitter") {
    // Both bays, each on its own tile, the one behind first.
    const bays = splitterLayout(g.rot).lanes.map((lane, i) => ({
      x: g.x + lane.tile.dx,
      y: g.y + lane.tile.dy,
      i,
    }));
    bays.sort((p, q) => p.x + p.y - (q.x + q.y));
    for (const bay of bays) {
      const s = sprites.splitter(g.rot, bay.i);
      const at = toScreen(view, bay.x, bay.y);
      if (s) putSprite(c, s, at.x, at.y, view.zoom);
    }
  }
  c.globalAlpha = 1;
  if (g.kind === "arm" && g.ok !== null) drawArmArrow(c, view, g);
  // A belt over a belt it will turn (d219): the new way as an arrow on top of the old belt.
  if (g.kind === "belt" && g.over === "turn" && g.ok !== null) drawArmArrow(c, view, g);
  if (g.kind === "mine" && g.ore) drawOreTag(c, view, sprites, g.x + 1, g.y + 1, g.ore);
}

/**
 * The depth a player is drawn at. A player stands over the tile they are on: when that tile is part
 * of a tall building that can be walked on (a chest, a splitter, `blocks: false`), they are drawn
 * after every part of it (`floor` is the depth of its last part), so they are on top of it and not
 * a silhouette behind it. Anywhere else it is `x + y`.
 */
export function playerDepth(x: number, y: number, floor: number | undefined): number {
  const k = x + y;
  return floor === undefined ? k : Math.max(k, floor + 0.001);
}

/** The ore a mine ghost will take: a dark pill over it with the ore's icon and name. */
function drawOreTag(
  c: CanvasRenderingContext2D,
  view: View,
  sprites: Sprites,
  x: number,
  y: number,
  ore: { item: ItemId; name: string },
): void {
  const z = view.zoom;
  const at = toScreen(view, x, y, 92);
  c.font = `800 ${Math.round(13 * z)}px system-ui, sans-serif`;
  const textW = c.measureText(ore.name).width;
  const w = textW + 40 * z;
  const h = 26 * z;
  c.fillStyle = "rgba(12,11,10,0.92)";
  c.beginPath();
  c.roundRect(at.x - w / 2, at.y - h / 2, w, h, h / 2);
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = "#ffd36a";
  c.stroke();
  const icon = sprites.beltItem(ore.item);
  if (icon) putSprite(c, icon, at.x - w / 2 + 15 * z, at.y + 9 * z, z * 0.95);
  c.fillStyle = "#ffd36a";
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.fillText(ore.name, at.x - w / 2 + 29 * z, at.y + 1);
}

/**
 * The chunk grid (test tools): each visible chunk's outline, its "cx,cy" at the top corner, and a
 * tint on the chunks the round has changed (they are the ones in `world.chunks`).
 */
function drawChunkGrid(c: CanvasRenderingContext2D, world: WorldView, view: View): void {
  const size = WORLD.chunk;
  const side = world.settings.side;
  const corners = [
    toTile(view, 0, 0),
    toTile(view, view.w, 0),
    toTile(view, 0, view.h),
    toTile(view, view.w, view.h),
  ];
  const last = Math.ceil(side / size) - 1;
  const cx0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x)) / size));
  const cx1 = Math.min(last, Math.floor(Math.max(...corners.map((p) => p.x)) / size));
  const cy0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y)) / size));
  const cy1 = Math.min(last, Math.floor(Math.max(...corners.map((p) => p.y)) / size));
  c.save();
  c.lineWidth = 1;
  c.font = "600 11px ui-monospace, monospace";
  c.textAlign = "left";
  c.textBaseline = "top";
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const a = toScreen(view, cx * size, cy * size);
      const b = toScreen(view, (cx + 1) * size, cy * size);
      const d = toScreen(view, (cx + 1) * size, (cy + 1) * size);
      const e = toScreen(view, cx * size, (cy + 1) * size);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(d.x, d.y);
      c.lineTo(e.x, e.y);
      c.closePath();
      if (world.chunks[`${cx},${cy}`]) {
        c.fillStyle = "rgba(255, 211, 106, 0.16)";
        c.fill();
      }
      c.strokeStyle = "rgba(242, 239, 230, 0.55)";
      c.stroke();
      c.fillStyle = "rgba(12, 11, 10, 0.75)";
      const label = `${cx},${cy}`;
      const w = c.measureText(label).width + 6;
      c.fillRect(a.x - w / 2, a.y + 2, w, 15);
      c.fillStyle = "#f2efe6";
      c.fillText(label, a.x - w / 2 + 3, a.y + 4);
    }
  }
  c.restore();
}

/** The canvas's device pixels per CSS px, set by the renderer: sprites are placed on whole device pixels. */
let pixelRatio = 1;

/**
 * Draws a sprite with its edges on whole device pixels, so a sprite is never resampled across a
 * half pixel and neighbours (rounded by the same rule) still meet.
 */
export function putSprite(
  c: CanvasRenderingContext2D,
  s: Sprite,
  sx: number,
  sy: number,
  zs: number,
): void {
  const r = pixelRatio;
  const x0 = Math.round((sx - s.ax * zs) * r) / r;
  const y0 = Math.round((sy - s.ay * zs) * r) / r;
  const x1 = Math.round((sx - s.ax * zs + s.w * zs) * r) / r;
  const y1 = Math.round((sy - s.ay * zs + s.h * zs) * r) / r;
  c.drawImage(s.canvas, x0, y0, x1 - x0, y1 - y0);
}

/** A dot in a player's colour on a tile corner: whose mine it is. */
function drawMark(
  c: CanvasRenderingContext2D,
  view: View,
  b: { x: number; y: number; colour: string },
): void {
  const at = toScreen(view, b.x, b.y);
  c.beginPath();
  c.arc(at.x, at.y, 5 * view.zoom, 0, Math.PI * 2);
  c.fillStyle = b.colour;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = "rgba(12,11,10,0.9)";
  c.stroke();
}

/**
 * `source` is the sprite cache, or a function that returns the current one (it changes when the
 * screen's pixel ratio does).
 */
export function createRenderer(
  canvas: HTMLCanvasElement,
  source: Sprites | (() => Sprites),
): Renderer {
  let sprites = typeof source === "function" ? source() : source;
  const ctx = canvas.getContext("2d");
  const reader = createTileReader();
  const tile: TileView = { ground: GROUND, ore: 0, tree: false, stump: false };
  let dpr = 1;
  let w = 0;
  let h = 0;
  const picks: Pickable[] = [];
  const pool: Pickable[] = [];
  // Reused for every tile of every frame: the sprite cache reads them and keeps its own copy.
  const groundSpec: GroundSpec = {
    kind: "l",
    shade: 0,
    blot: false,
    bankS: false,
    bankE: false,
    speck: 0,
  };
  const waterSpec: WaterSpec = { shallow: false, variant: 0 };
  const capSpec: RockCapSpec = { level: 1, peak: 0, ax: 0, ay: 0, shade: 0 };
  let scratch: HTMLCanvasElement | null = null;
  // Per seat, kept between frames: how it moves, and the pose chosen this frame.
  const motions: Motion[] = [];
  const poses: number[] = [];
  const target = { x: 0, y: 0 };
  let wantJob = 1;
  const hasWork = (tx: number, ty: number): boolean => {
    reader.tile(tx, ty, tile);
    return wantJob === 1 ? tile.ore > 0 : tile.ore === 0 && tile.tree;
  };

  const resize = (): { w: number; h: number } => {
    const box = canvas.getBoundingClientRect();
    dpr = typeof window !== "undefined" ? Math.max(1, window.devicePixelRatio || 1) : 1;
    w = Math.max(1, Math.round(box.width));
    h = Math.max(1, Math.round(box.height));
    pixelRatio = dpr;
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    // A resized canvas starts with default state: sprites are shrunk, so ask for the good filter.
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
    }
    return { w, h };
  };

  // Every sprite of the frame goes through here: one integer added for the performance recorder.
  const put = (
    c: CanvasRenderingContext2D,
    s: Sprite,
    sx: number,
    sy: number,
    zs: number,
  ): void => {
    perfStats.spritesDrawn++;
    putSprite(c, s, sx, sy, zs);
  };

  function draw(
    world: WorldView,
    view: View,
    players: readonly ScenePlayer[],
    now: number = typeof performance !== "undefined" ? performance.now() : 0,
    extras: Extras = NO_EXTRAS,
  ): Frame {
    reader.begin(world);
    if (typeof source === "function") sprites = source();
    // The window moved to another screen, or the browser zoom changed: the backing store follows.
    if (typeof window !== "undefined" && Math.max(1, window.devicePixelRatio || 1) !== dpr)
      resize();
    const z = view.zoom;
    const c = ctx;
    if (c) {
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = "high";
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = GROUND_BACK;
      c.fillRect(0, 0, view.w, view.h);
    }

    // The tiles the view can touch: the screen's corners, grown by how far sprites reach.
    const corners = [
      toTile(view, -REACH_SIDE * z, -REACH_DOWN * z),
      toTile(view, view.w + REACH_SIDE * z, -REACH_DOWN * z),
      toTile(view, -REACH_SIDE * z, view.h + REACH_UP * z),
      toTile(view, view.w + REACH_SIDE * z, view.h + REACH_UP * z),
    ];
    const x0 = Math.floor(Math.min(...corners.map((p) => p.x)));
    const x1 = Math.ceil(Math.max(...corners.map((p) => p.x)));
    const y0 = Math.floor(Math.min(...corners.map((p) => p.y)));
    const y1 = Math.ceil(Math.max(...corners.map((p) => p.y)));
    perfStats.spritesDrawn = 0;
    perfStats.tilesDrawn = 0;
    perfStats.beltItems = 0;
    perfStats.tilesVisited = (x1 - x0 + 1) * (y1 - y0 + 1);

    const items: Item[] = [];
    const add = (
      kind: Item["kind"],
      k: number,
      pri: number,
      x: number,
      sprite: Sprite | null,
      at: { x: number; y: number },
      zs: number,
      tall: boolean,
      tx: number,
      ty: number,
      who = -1,
    ) => {
      items.push({ k, pri, x, sprite, sx: at.x, sy: at.y, zs, tall, kind, tx, ty, who });
    };

    const pitSide = 3;
    const pitCorner = reader.pit;

    // The buildings that can touch the screen, and the tiles they cover.
    const side = world.settings.side;
    const buildings = buildingsIn(world, x0 - 2, y0 - 2, x1 + 1, y1 + 1);
    const covered = new Set<number>();
    for (const b of buildings) {
      for (const t of tilesOf(b.kind, b.x, b.y, b.rot)) covered.add(t.y * side + t.x);
    }

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = toScreen(view, x, y);
        if (
          o.x < -REACH_SIDE * z ||
          o.x > view.w + REACH_SIDE * z ||
          o.y < -REACH_DOWN * z ||
          o.y > view.h + REACH_UP * z
        ) {
          continue;
        }
        perfStats.tilesDrawn++;
        reader.tile(x, y, tile);
        const g = tile.ground;
        if (g === MOUNTAIN) {
          const top = reader.top(x, y);
          const level = reader.level(x, y);
          const shade = bucket3(H(x, y, 3));
          const faceS = top - reader.top(x, y + 1);
          const faceE = top - reader.top(x + 1, y);
          if (faceS > 0) {
            const at = toScreen(view, x, y, top - faceS);
            add("rock", x + y, 0, x, sprites.rockFace("S", faceS, shade), at, z, true, x, y);
          }
          if (faceE > 0) {
            const at = toScreen(view, x, y, top - faceE);
            add("rock", x + y, 0, x, sprites.rockFace("E", faceE, shade), at, z, true, x, y);
          }
          capSpec.level = level;
          capSpec.peak = bucket3(H(x, y, 42));
          capSpec.ax = bucket2(H(x, y, 43));
          capSpec.ay = bucket2(H(x, y, 44));
          capSpec.shade = shade;
          const cap = sprites.rockCap(capSpec);
          add("rock", x + y, 0, x, cap, toScreen(view, x, y, top), z, true, x, y);
          continue;
        }
        const hh = H(x, y, 3);
        if (g === WATER) {
          const shallow =
            reader.ground(x - 1, y) === GROUND ||
            reader.ground(x + 1, y) === GROUND ||
            reader.ground(x, y - 1) === GROUND ||
            reader.ground(x, y + 1) === GROUND;
          waterSpec.shallow = shallow;
          waterSpec.variant = hh <= 0.5 ? 0 : hh < 0.6 ? 1 : 2;
          const s = sprites.water(waterSpec);
          if (c && s) put(c, s, o.x, o.y, z);
          continue;
        }
        const kind = tile.ore > 0 ? (ORE_KINDS[tile.ore - 1] as OreKind) : "l";
        groundSpec.kind = kind;
        groundSpec.shade = shadeOf(hh);
        groundSpec.blot = hh > 0.82;
        groundSpec.bankS = reader.ground(x, y + 1) === WATER;
        groundSpec.bankE = reader.ground(x + 1, y) === WATER;
        groundSpec.speck = Math.floor(H(x, y, 19) * 4);
        const s = sprites.ground(groundSpec);
        if (c && s) put(c, s, o.x, o.y, z);
        // Nothing grows through a building: its own picture covers the tile.
        if (covered.has(y * side + x)) continue;
        if (tile.ore > 0 && H(x, y, 11) < 0.5) {
          const jx = (H(x, y, 12) - 0.5) * 0.5;
          const jy = (H(x, y, 13) - 0.5) * 0.5;
          const at = toScreen(view, x + 0.5 + jx, y + 0.5 + jy);
          at.y += 4 * z;
          add("ore", x + y + 0.5 + jx + jy, 1, x, sprites.ore(kind as OreKind), at, z, false, x, y);
        } else if (tile.tree || tile.stump) {
          const jx = (H(x, y, 6) - 0.5) * 0.6;
          const jy = (H(x, y, 7) - 0.5) * 0.6;
          const at = toScreen(view, x + 0.5 + jx, y + 0.5 + jy);
          const k = x + y + 1 + jx + jy;
          if (tile.stump) {
            add("stump", k, 1, x, sprites.stump(), at, z, false, x, y);
          } else {
            const th = H(x, y, 10);
            const leaf = `leaf${Math.min(3, Math.floor(th * 11))}` as TreeKind;
            const kindOf: TreeKind = th > 0.7 ? "pine" : th > 0.35 ? "pine-small" : leaf;
            const size = 0.85 + H(x, y, 9) * 0.35;
            add("tree", k, 1, x, sprites.tree(kindOf), at, z * size, true, x, y);
          }
        }
      }
    }

    // Buildings. Mine shadows and every belt lie on the ground, all beds first and then all tops, so
    // neighbours join cleanly; mines and the items on belts stand up and are sorted with the rest.
    const frame = Math.floor(now / (BELT_LOOP_MS / BELT_FRAMES)) % BELT_FRAMES;
    const belts: { x: number; y: number; k: string; i: number; rot: Rot; from: Rot | null }[] = [];
    const nodes: { x: number; y: number; k: string; i: number; rot: Rot }[] = [];
    const marks: { x: number; y: number; colour: string }[] = [];
    const stacks: LabelStack[] = [];
    const clock = extras.clock ?? NO_CLOCK;
    /** Tiles of tall buildings that can be walked on: where a player is drawn over the building. */
    const walkOn = new Map<number, number>();
    for (const b of buildings) {
      const at = toScreen(view, b.x, b.y);
      if (b.kind === "belt") {
        if (at.x < -60 * z || at.x > view.w + 60 * z || at.y < -40 * z || at.y > view.h + 60 * z) {
          continue;
        }
        const { key, index } = locate(b.x, b.y);
        belts.push({ x: b.x, y: b.y, k: key, i: index, rot: b.rot, from: beltFrom(world, b) });
        continue;
      }
      if (b.kind === "splitter") {
        // 1 x 2: its second lane reaches a tile further, so the margin is wider than a belt's.
        if (
          at.x < -110 * z ||
          at.x > view.w + 110 * z ||
          at.y < -60 * z ||
          at.y > view.h + 80 * z
        ) {
          continue;
        }
        const shadow = sprites.splitterShadow(b.rot);
        if (c && shadow) put(c, shadow, at.x, at.y, z);
        const { key, index } = locate(b.x, b.y);
        nodes.push({ x: b.x, y: b.y, k: key, i: index, rot: b.rot });
        // One bay per lane tile, each sorted like a 1 x 1 building on its own tile; what the
        // openings show (the dark inside, then the items) is drawn under the bays.
        const layout = splitterLayout(b.rot);
        const depth = layout.lanes.map((lane) => b.x + lane.tile.dx + b.y + lane.tile.dy + 1);
        const under = Math.min(...depth);
        for (const lane of layout.lanes) {
          walkOn.set((b.y + lane.tile.dy) * side + b.x + lane.tile.dx, Math.max(...depth));
        }
        layout.lanes.forEach((lane, n) => {
          const bx = b.x + lane.tile.dx;
          const by = b.y + lane.tile.dy;
          add(
            "item",
            under - 0.02,
            0,
            bx,
            sprites.splitterInner(b.rot),
            toScreen(view, bx, by),
            z,
            false,
            bx,
            by,
          );
          add(
            "splitter",
            depth[n] as number,
            1,
            bx,
            sprites.splitter(b.rot, n),
            toScreen(view, bx, by),
            z,
            true,
            bx,
            by,
          );
        });
        continue;
      }
      if (b.kind === "chest") {
        if (at.x < -60 * z || at.x > view.w + 60 * z || at.y < -70 * z || at.y > view.h + 60 * z) {
          continue;
        }
        const shadow = sprites.chestShadow();
        if (c && shadow) put(c, shadow, at.x, at.y, z);
        const { key, index } = locate(b.x, b.y);
        add("chest", b.x + b.y + 1, 1, b.x, sprites.chest(), at, z, true, b.x, b.y);
        walkOn.set(b.y * side + b.x, b.x + b.y + 1);
        const text = labelsOf(world, b, {
          chestFull: extras.pictures.chests.get(pictureKey(key, index)),
        });
        if (text.length > 0) {
          stacks.push({ x: b.x + 0.5, y: b.y + 0.5, lift: CHEST_TOP + 14, labels: text });
        }
        continue;
      }
      if (b.kind === "arm") {
        if (at.x < -90 * z || at.x > view.w + 90 * z || at.y < -50 * z || at.y > view.h + 140 * z) {
          continue;
        }
        const { key, index } = locate(b.x, b.y);
        // The host's last picture says where the swing is; a host's own page may have no event yet.
        const pic = extras.pictures.arms.get(pictureKey(key, index));
        const rec = world.chunks[key]?.arm?.[index];
        const held = pic ? pic.item : (rec?.i ?? null);
        const s = armCycle(
          pic?.p ?? rec?.p ?? 0,
          pic?.at ?? clock.tick - (rec?.t ?? 0),
          clock.tick,
          clock.rate,
          TUNING.armSwingTicks,
        );
        const f = armFrame(s);
        const k = b.x + b.y + 1;
        add("arm", k, 1, b.x, sprites.arm(b.rot, f), at, z, true, b.x, b.y);
        if (held) {
          const hand = armHand(b.rot, f / ARM_FRAMES);
          add(
            "item",
            k,
            2,
            b.x,
            sprites.heldItem(held),
            toScreen(view, b.x + hand[0], b.y + hand[1], hand[2]),
            z,
            false,
            b.x,
            b.y,
          );
        }
        const text = labelsOf(world, b);
        if (text.length > 0) {
          stacks.push({ x: b.x + 0.5, y: b.y + 0.5, lift: ARM_TOP + 12, labels: text });
        }
        continue;
      }
      if (at.x < -90 * z || at.x > view.w + 90 * z || at.y < -90 * z || at.y > view.h + 140 * z) {
        continue;
      }
      const shadow = sprites.mineShadow();
      if (c && shadow) put(c, shadow, at.x, at.y, z);
      const { key, index } = locate(b.x, b.y);
      const status = extras.pictures.mines.get(pictureKey(key, index));
      add("mine", b.x + b.y + 2, 1, b.x, sprites.mine(b.rot), at, z, true, b.x, b.y);
      const mark = extras.colourOf(b.by);
      if (mark) marks.push({ x: b.x + 2, y: b.y + 2, colour: mark });
      const text = labelsOf(world, b, { mine: status });
      if (text.length > 0) stacks.push({ x: b.x + 1, y: b.y + 1, lift: 74, labels: text });
    }
    if (c) {
      for (const t of belts) {
        const s = sprites.beltBase(t.rot, t.from);
        if (s) {
          const at = toScreen(view, t.x, t.y);
          put(c, s, at.x, at.y, z);
        }
      }
      for (const t of belts) {
        const s = sprites.beltTop(t.rot, t.from, frame);
        if (s) {
          const at = toScreen(view, t.x, t.y);
          put(c, s, at.x, at.y, z);
        }
      }
    }
    // Every item of every belt, where the simulation has it between two steps (it glides at the
    // belt's speed); on a turn it follows the belt's arc.
    const sim = extras.pictures.belts;
    // A splitter holds up to two items, each in the lane it really is in and how far along the
    // splitter it is. They ride under the bays, so the housing hides them except in its openings.
    for (const t of nodes) {
      const q = sim.tile(t.k, t.i);
      if (!q) continue;
      const layout = splitterLayout(t.rot);
      const under =
        Math.min(...layout.lanes.map((l) => t.x + l.tile.dx + t.y + l.tile.dy + 1)) - 0.01;
      const inside = insideItems(
        q.map((x) => [x[0], sim.drawPos(x)] as const),
        sim.lanes(t.k, t.i),
      );
      perfStats.beltItems += inside.length;
      for (const e of inside) {
        const spot = insideSpot(t.rot, e);
        const px = t.x + spot.x;
        const py = t.y + spot.y;
        add(
          "item",
          under,
          0,
          px,
          sprites.beltItem(e.item),
          toScreen(view, px, py, ITEM_Z),
          z,
          false,
          t.x,
          t.y,
        );
      }
    }
    for (const t of belts) {
      const q = sim.tile(t.k, t.i);
      if (!q) continue;
      perfStats.beltItems += q.length;
      for (let n = 0; n < q.length; n++) {
        const e = q[n] as (typeof q)[number];
        const s = sprites.beltItem(e[0]);
        beltPoint(t.rot, t.from, sim.drawPos(e) / BELT_TICKS_PER_TILE, itemAt);
        const px = t.x + itemAt[0];
        const py = t.y + itemAt[1];
        add("item", px + py, 1, px, s, toScreen(view, px, py, 5), z, false, t.x, t.y);
      }
    }

    // Each player's pose, and the lit outline on the tile they are working, which lies on the ground
    // under everything that stands up.
    // Strong to stronger, never faint.
    const pulse = 0.82 + 0.18 * Math.sin((now / PULSE_MS) * Math.PI * 2);
    for (let i = 0; i < players.length; i++) {
      const p = players[i] as ScenePlayer;
      let m = motions[p.seat];
      if (!m) {
        m = { x: 0, y: 0, phase: 0, movedAt: -1e9, seen: false };
        motions[p.seat] = m;
      }
      stepMotion(m, p.x, p.y, now);
      poses[i] = poseOf(p, m, now);
      if (c && p.working && p.job > 0) {
        wantJob = p.job;
        const lit = sprites.workTile(p.colour);
        if (
          lit &&
          (knownTarget(p, hasWork, target) || workTile(p.x, p.y, p.face, hasWork, target))
        ) {
          const at = toScreen(view, target.x, target.y);
          c.globalAlpha = pulse;
          put(c, lit, at.x, at.y, z);
          c.globalAlpha = 1;
        }
      }
    }

    // The pit: one sprite over nine tiles, with its glow and the shadow of its rim on the ground.
    const pitAt = toScreen(view, pitCorner.x, pitCorner.y);
    const centre = toScreen(view, pitCorner.x + pitSide / 2, pitCorner.y + pitSide / 2);
    // Each part is culled by its own extent: the glow reaches 130 px, the rim's sprite 84 to the side.
    if (
      c &&
      centre.x > -130 * z &&
      centre.x < view.w + 130 * z &&
      centre.y > -130 * z &&
      centre.y < view.h + 130 * z
    ) {
      const glow = sprites.pitGlow();
      if (glow) put(c, glow, centre.x, centre.y, z);
    }
    const onScreen =
      pitAt.x > -90 * z &&
      pitAt.x < view.w + 90 * z &&
      pitAt.y > -96 * z &&
      pitAt.y < view.h + 14 * z;
    if (onScreen) {
      const shadow = sprites.pitShadow();
      if (c && shadow) put(c, shadow, pitAt.x, pitAt.y, z);
      add(
        "pit",
        pitCorner.x + pitCorner.y + pitSide,
        1,
        pitCorner.x,
        sprites.pit(),
        pitAt,
        z,
        true,
        pitCorner.x + 1,
        pitCorner.y + 1,
      );
    }

    for (let i = 0; i < players.length; i++) {
      const p = players[i] as ScenePlayer;
      add(
        "player",
        playerDepth(p.x, p.y, walkOn.get(Math.floor(p.y) * side + Math.floor(p.x))),
        1,
        p.x,
        sprites.figure(p.colour, p.face, poses[i] as number),
        toScreen(view, p.x, p.y),
        z,
        false,
        Math.floor(p.x),
        Math.floor(p.y),
        i,
      );
    }

    items.sort((a, b) => a.k - b.k || a.pri - b.pri || a.x - b.x);

    // Who stands behind something tall that is drawn after them.
    const hiddenBy: Item[][] = players.map(() => []);
    const boxOf = (it: Item) =>
      it.sprite
        ? {
            x0: it.sx - it.sprite.ax * it.zs,
            y0: it.sy - it.sprite.ay * it.zs,
            x1: it.sx - it.sprite.ax * it.zs + it.sprite.w * it.zs,
            y1: it.sy - it.sprite.ay * it.zs + it.sprite.h * it.zs,
          }
        : null;
    for (let i = 0; i < items.length; i++) {
      const a = items[i] as Item;
      if (a.kind !== "player") continue;
      const ab = boxOf(a);
      if (!ab) continue;
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j] as Item;
        if (!b.tall) continue;
        const bb = boxOf(b);
        if (bb && bb.x0 < ab.x1 && bb.x1 > ab.x0 && bb.y0 < ab.y1 && bb.y1 > ab.y0) {
          (hiddenBy[a.who] as Item[]).push(b);
        }
      }
    }

    // The pickable list reuses its objects from frame to frame.
    picks.length = 0;
    let used = 0;
    for (const it of items) {
      if (!it.sprite) continue;
      if (c) put(c, it.sprite, it.sx, it.sy, it.zs);
      if (it.kind !== "player" && it.kind !== "item") {
        let p = pool[used++];
        if (!p) {
          p = { kind: it.kind, tx: 0, ty: 0, x: 0, y: 0, zs: 1, sprite: it.sprite };
          pool.push(p);
        }
        p.kind = it.kind;
        p.tx = it.tx;
        p.ty = it.ty;
        p.x = it.sx - it.sprite.ax * it.zs;
        p.y = it.sy - it.sprite.ay * it.zs;
        p.zs = it.zs;
        p.sprite = it.sprite;
        picks.push(p);
      }
    }

    if (c) {
      for (const g of extras.ghosts) drawGhost(c, g, view, sprites, frame);
      for (const m of marks) drawMark(c, view, m);
      for (const s of stacks) drawLabelStack(c, view, s);
      for (const caret of extras.carets ?? []) drawCaret(c, view, caret);
      if (extras.grid) drawChunkGrid(c, world, view);
    }

    const labels: Label[] = [];
    for (let i = 0; i < players.length; i++) {
      const p = players[i] as ScenePlayer;
      const at = toScreen(view, p.x, p.y);
      const hidden = (hiddenBy[i] as Item[]).length > 0;
      if (c && hidden) drawOutline(c, p, poses[i] as number, at, hiddenBy[i] as Item[], z);
      if (c && p.working && p.progress > 0) {
        const bw = 30;
        const bx = at.x - bw / 2;
        const by = at.y + 7 * z;
        c.fillStyle = "rgba(12,11,10,0.85)";
        c.fillRect(bx - 1, by - 1, bw + 2, 6);
        c.fillStyle = "#ffd36a";
        c.fillRect(bx, by, bw * Math.min(1, p.progress), 4);
      }
      labels.push({
        seat: p.seat,
        x: at.x,
        y: at.y - 52 * z,
        visible: at.x > -60 && at.x < view.w + 60 && at.y > -20 && at.y < view.h + 160,
        hidden,
      });
    }
    perfStats.buildings = buildings.length;
    perfStats.labels = stacks.length + labels.length;
    return { labels };
  }

  /** The player's outline, only where a tall thing is drawn over them. */
  function drawOutline(
    c: CanvasRenderingContext2D,
    p: ScenePlayer,
    pose: number,
    at: { x: number; y: number },
    over: readonly Item[],
    z: number,
  ): void {
    const sil = sprites.outline(p.colour, p.face, pose);
    if (!sil) return;
    const bx = Math.floor(at.x - sil.ax * z);
    const by = Math.floor(at.y - sil.ay * z);
    const bw = Math.ceil(sil.w * z) + 2;
    const bh = Math.ceil(sil.h * z) + 2;
    const pw = Math.ceil(bw * dpr);
    const ph = Math.ceil(bh * dpr);
    scratch ??= document.createElement("canvas");
    // Resizing a canvas reallocates it: grow only when too small, otherwise clear.
    if (scratch.width < pw) scratch.width = pw;
    if (scratch.height < ph) scratch.height = ph;
    const s = scratch.getContext("2d");
    if (!s) return;
    s.imageSmoothingQuality = "high";
    s.globalCompositeOperation = "source-over";
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.clearRect(0, 0, scratch.width, scratch.height);
    s.setTransform(dpr, 0, 0, dpr, -bx * dpr, -by * dpr);
    // What covers the player, then the outline only where that is.
    for (const it of over) if (it.sprite) put(s, it.sprite, it.sx, it.sy, it.zs);
    s.globalCompositeOperation = "source-in";
    put(s, sil, at.x, at.y, z);
    s.globalCompositeOperation = "source-over";
    c.drawImage(scratch, 0, 0, pw, ph, bx, by, bw, bh);
  }

  return {
    resize,
    draw,
    pickables: () => picks,
  };
}
