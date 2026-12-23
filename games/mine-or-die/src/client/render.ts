/**
 * The frame: culled isometric tiles, then everything that stands up, back to front by `x + y`,
 * then outlines for players hidden behind something tall. All pictures are cached sprites
 * (`art/sprites.ts`); the loop paints no shapes except the work bar.
 *
 * Below `CACHE_ZOOM` the tiles are not drawn one by one: each chunk's ground and what stands on it are
 * two images (`chunkcache.ts`, `chunkframe.ts`), and only what moves is drawn per frame, with the
 * trees and rocks that can overlap it drawn again on top (`cache.near`).
 *
 * `draw` also works without a 2D context (tests): it still builds the list of what is on screen,
 * so name labels and tap picking see the same frame.
 */
import { ARM_FRAMES, armCycle, armFrame, armHand, armLoop } from "../art/arm";
import { beltPoint, CHEST_TOP } from "../art/factory";
import { POSE_FRAMES, POSE_IDLE, swingPose, walkPose } from "../art/figure";
import {
  beaconFoot,
  CRAFTER_HEIGHT,
  CRAFTER_TOP,
  type CrafterTier,
  chimneyTop,
  GANTRY_SWEEP,
  GANTRY_XS,
  gantryAt,
  SMELTER_HEIGHT,
  SMELTER_TOP,
  SMOKE_FRAMES,
} from "../art/machines";
import { ITEM_Z, insideItems, insideSpot, splitterLayout } from "../art/pieces";
import { BELT_FRAMES, type Sprite, type Sprites } from "../art/sprites";
import { GROUND_BACK } from "../art/terrain";
import { GROUND } from "../gen";
import type { ItemId } from "../items";
import { KINDS, lanesOf, tilesOf } from "../kinds";
import { labels as labelsOf } from "../labels";
import { machineStatus } from "../machine";
import { BELT_TICKS_PER_TILE, TUNING, WORLD } from "../tuning";
import type { Building, BuildingKind, MachineStatus, Rot } from "../types";
import { locate, type WorldView } from "../world";
import type { Caret } from "./carets";
import { CACHE_ZOOM, CHUNK, createChunkCache } from "./chunkcache";
import { createChunkFrame, type TileBox } from "./chunkframe";
import { cullOf, newCull, rowSpan, type Span } from "./cull";
import { HALF_H, HALF_W, toScreen, toTile, type View } from "./geometry";
import { drawArmArrow, drawCaret, drawLabelStack, type LabelStack, type ScreenBox } from "./marks";
import { perfStats } from "./perfstats";
import type { Pickable, PickKind } from "./pick";
import { beltFrom, buildingsIn, NO_PICTURES, type Pictures, pictureKey } from "./scene";
import {
  createTileEnv,
  flatSpriteAt,
  type Standing,
  type StandingSink,
  standingAt,
} from "./standing";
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
  /** The factory stands (a pause, a day's end): the belts' surface holds its pattern. Absent: it runs. */
  standing?: boolean;
  /**
   * Has chunk (cx, cy) arrived in the page's area cache? A chunk of the map that has not is dark
   * smog (d81): nothing of it is drawn, only the smog. Absent: every chunk counts as arrived.
   */
  installed?(cx: number, cy: number): boolean;
}

/** The dark smog over a chunk that has not arrived (d81). */
export const SMOG = "#0c0d10";
/** A chunk's number in the set of smog chunks: a map is at most 4,096 chunks a side. */
const SMOG_ROW = 8192;

export const NO_EXTRAS: Extras = { pictures: NO_PICTURES, ghosts: [], colourOf: () => null };
const NO_CLOCK = { tick: 0, rate: 1 };
/** How high an arm stands at most, px: its labels sit above this. */
const ARM_TOP = 58;

/** The tier (1 to 3) of a crafter kind. */
export const tierOf = (kind: BuildingKind): CrafterTier => Number(kind.slice(-1)) as CrafterTier;

/**
 * A machine's status for its picture and labels: what the chunk stream last said (`pictures.machines`,
 * filled once the page gets `mc`), else the world's own record, else "no recipe". The one place the
 * renderer reads it.
 */
export function machineLook(world: WorldView, b: Building, pictures: Pictures): MachineStatus {
  const { key, index } = locate(b.x, b.y);
  const said = pictures.machines?.get(pictureKey(key, index));
  if (said) return said;
  const rec = world.chunks[key]?.machine?.[index];
  return rec ? machineStatus(b, rec) : "norecipe";
}

/** Ticks of the smoke loop, and how many a gantry takes to slide there and back. */
const SMOKE_LOOP_TICKS = 48;
const GANTRY_LOOP_TICKS = 60;

/**
 * How far a machine's sprites reach from its north corner, px at zoom 1: to each side, up and down
 * (the shadow, the smoke and the gantries included). For culling; `render.test.ts` holds them to the art.
 */
export const SMELTER_REACH = { side: 115, up: SMELTER_HEIGHT, down: 100 };
export const CRAFTER_REACH = { side: 110, up: CRAFTER_HEIGHT + 4, down: 100 };
/** The most tiles a machine's origin can lie from a tile whose picture it still reaches: the box of buildings read grows by it. */
export const MACHINE_TILES = 6;

/** The height over the ground of a machine's lowest label: over its chimney and over its gantries. */
const SMELTER_LABEL = SMELTER_TOP + 40;
const CRAFTER_LABEL = CRAFTER_TOP + 36;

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
  /** The job runs with its tool (the row's `FLAG_TOOL`): the figure swings twice as fast. */
  tool?: boolean;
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
  /** Where the building label stacks drawn on the screen are, px: name tags keep clear of them. */
  boxes: readonly ScreenBox[];
}

/** No stack on the screen: one shared list, nothing made per frame. */
const NO_BOXES: ScreenBox[] = [];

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
  /** When the last frame was, ms. */
  at: number;
  /** The ms the swing's clock is ahead of the page's, in one swing cycle: it runs at double speed with a tool. */
  extra: number;
}

/** One whole swing: its four frames. */
export const SWING_CYCLE_MS = SWING_FRAME_MS * POSE_FRAMES;

/** The frame of the swing that is the strike: the one the sound follows. */
export const STRIKE_FRAME = 2;

/** A memory for a player seen for the first time. */
export const newMotion = (): Motion => ({
  x: 0,
  y: 0,
  phase: 0,
  movedAt: -1e9,
  seen: false,
  at: Number.NEGATIVE_INFINITY,
  extra: 0,
});

/**
 * Moves the memory to the new position: walking adds to the stride, a jump only resets it. With
 * `tool` (the row's `FLAG_TOOL`) the swing's clock runs twice as fast from here on. It is a clock that
 * gains time, so the pose does not jump when the tool turns on or off.
 */
export function stepMotion(m: Motion, x: number, y: number, now: number, tool = false): void {
  if (tool && m.at > Number.NEGATIVE_INFINITY) {
    m.extra = (m.extra + Math.max(0, now - m.at)) % SWING_CYCLE_MS;
  }
  m.at = now;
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
  if (p.working) return swingPose(p.job === 2, swingFrame(now + m.extra), p.tool === true);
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

/** Chunk images are let go this long (ms) after the last frame that drew them. */
const CACHE_IDLE_MS = 20_000;
/** Zoomed out this far, belt items are too small to read and are not drawn. */
const BELT_ITEMS_ZOOM = 0.4;
/** Zoomed out this far, the work tile's glow and the progress bar are not drawn. */
const WORK_ZOOM = 0.3;

/** A pickable with the keys it sorts by, to merge the cached chunks' things into the frame's. */
interface PickSlot extends Pickable {
  k: number;
  pri: number;
  ox: number;
}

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
            : g.kind === "smelter"
              ? [sprites.smelter(g.rot)]
              : g.kind === "arm"
                ? [sprites.arm(g.rot, 0)]
                : [sprites.crafter(tierOf(g.kind), g.rot)];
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
  const tile: TileView = { ground: GROUND, ore: 0, tree: false, stump: false, young: 0 };
  let dpr = 1;
  let w = 0;
  let h = 0;
  const picks: PickSlot[] = [];
  /** The chunks of the frame that are smog (`cy * SMOG_ROW + cx`), and the same as a flat list of pairs. */
  const smog = new Set<number>();
  const smogAt: number[] = [];
  const pool: PickSlot[] = [];
  // The tile pictures and the specs they read, reused for every tile of every frame.
  const env = createTileEnv(reader, sprites);
  // Zoomed far out the frame draws a picture per chunk (`chunkcache.ts`) instead of a sprite per tile.
  const cache = createChunkCache(reader);
  const chunks = createChunkFrame(reader, cache);
  const cull = newCull();
  const row: Span = { x0: 0, x1: 0 };
  /** The tiles whose buildings a cached frame reads. */
  const region: TileBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /** The last cached frame's view, for the tap picks of what the images hold. */
  const seen = { x: 0, y: 0, zoom: 1, w: 0, h: 0, cached: false };
  /** When a frame last drew chunk images: they are let go after a while without. */
  let cachedAt = 0;
  /** How long the belts' surface has moved (ms): page time less the time the factory stood. */
  let beltMs = 0;
  let beltSeen: number | null = null;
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

    // The tiles the view can touch: the diamond of tile space that projects on the screen, grown by
    // how far sprites reach. A row at a time, so no tile is visited that cannot show.
    env.sprites = sprites;
    cullOf(view, cull);
    perfStats.spritesDrawn = 0;
    perfStats.tilesDrawn = 0;
    perfStats.beltItems = 0;
    perfStats.tilesVisited = 0;
    perfStats.cached = 0;
    perfStats.chunksDrawn = 0;
    perfStats.chunksPainted = 0;
    perfStats.staticsRedrawn = 0;
    // Far out the frame is a picture per chunk and the things that move, not a sprite per tile.
    let cached = false;
    if (c && z < CACHE_ZOOM) {
      cache.begin(world, sprites, dpr);
      cached = chunks.plan(view, cull, world.settings.side, dpr, region);
    }
    // Images are let go after a while without a frame that drew them, whatever the zoom is (a view
    // too small for them, or too big for the budget, would otherwise keep up to 192 MB for nothing).
    if (cached) cachedAt = now;
    else if (cache.bytes > 0 && now - cachedAt > CACHE_IDLE_MS) cache.drop();

    // The chunks of the map in view that have not arrived: smog, drawn as such and nothing else.
    smog.clear();
    smogAt.length = 0;
    const installed = extras.installed;
    if (installed) {
      const last = Math.ceil(world.settings.side / CHUNK) - 1;
      const cx0 = Math.max(0, Math.floor(cull.fx0 / CHUNK));
      const cx1 = Math.min(last, Math.floor(cull.fx1 / CHUNK));
      const cy0 = Math.max(0, Math.floor(cull.fy0 / CHUNK));
      const cy1 = Math.min(last, Math.floor(cull.fy1 / CHUNK));
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          if (installed(cx, cy)) continue;
          smog.add(cy * SMOG_ROW + cx);
          smogAt.push(cx, cy);
        }
      }
    }
    perfStats.smogChunks = smogAt.length / 2;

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
    // Cached: every building of the chunks drawn (so what covers a chunk does not depend on where
    // the screen's edge cuts it); else those near the view.
    const buildings = cached
      ? buildingsIn(world, region.x0, region.y0, region.x1, region.y1)
      : buildingsIn(
          world,
          // A machine's picture reaches far from its corner (`MACHINE_TILES`): read buildings that far out.
          Math.floor(cull.fx0) - MACHINE_TILES,
          Math.floor(cull.fy0) - MACHINE_TILES,
          Math.ceil(cull.fx1) + 2,
          Math.ceil(cull.fy1) + 2,
        );
    const covered = new Set<number>();
    for (const b of buildings) {
      if (KINDS[b.kind].size === 1 && lanesOf(b.kind) < 2) {
        // The usual one tile: no list of tiles made for it.
        covered.add(b.y * side + b.x);
        if (cached) cache.cover(b.x, b.y);
        continue;
      }
      for (const t of tilesOf(b.kind, b.x, b.y, b.rot)) {
        covered.add(t.y * side + t.x);
        if (cached) cache.cover(t.x, t.y);
      }
    }

    // What stands on a tile, as the frame's sorted list takes it (the chunk images are made of the same).
    const sink: StandingSink = (kind, k, pri, x, sprite, wx, wy, wz, zr, tall, tx, ty) =>
      add(kind, k, pri, x, sprite, toScreen(view, wx, wy, wz), z * zr, tall, tx, ty);
    // What the chunk images drew near a sprite, to draw on top of it again (`cache.near`).
    const emit = (d: Standing): void => {
      const at = toScreen(view, d.wx, d.wy, d.wz);
      add(d.kind, d.k, d.pri, d.x, d.sprite, at, z * d.zr, d.tall, d.tx, d.ty);
    };
    const nearSprite = (
      sp: Sprite,
      sx: number,
      sy: number,
      zs: number,
      kd: number,
      all: boolean,
    ): void => {
      const left = sx - sp.ax * zs;
      const top = sy - sp.ay * zs;
      cache.near(view, left, top, left + sp.w * zs, top + sp.h * zs, kd, all, emit);
    };
    if (cached && c) {
      chunks.draw(c, view, dpr, env, put, covered, side, smog);
    } else {
      const hasSmog = smog.size > 0;
      for (let y = cull.y0; y <= cull.y1; y++) {
        if (!rowSpan(view, cull, y, row)) continue;
        const rowChunk = Math.floor(y / CHUNK) * SMOG_ROW;
        for (let x = row.x0; x <= row.x1; x++) {
          perfStats.tilesVisited++;
          // A tile of a chunk that has not arrived shows nothing of its own: the smog covers it.
          if (hasSmog && x >= 0 && y >= 0 && smog.has(rowChunk + Math.floor(x / CHUNK))) continue;
          perfStats.tilesDrawn++;
          const dx = x - view.x;
          const dy = y - view.y;
          reader.tile(x, y, tile);
          const s = flatSpriteAt(env, x, y, tile);
          if (c && s) {
            put(c, s, view.w / 2 + (dx - dy) * HALF_W * z, view.h / 2 + (dx + dy) * HALF_H * z, z);
          }
          // Nothing grows through a building: its own picture covers the tile.
          standingAt(env, x, y, tile, covered.has(y * side + x), sink);
        }
      }
    }

    // The smog lies over the ground (and over what a neighbour's image bled into the chunk).
    if (c && smogAt.length > 0) {
      const ex = CHUNK * HALF_W * z;
      const ey = CHUNK * HALF_H * z;
      c.fillStyle = SMOG;
      c.strokeStyle = SMOG;
      c.lineWidth = 1.5;
      for (let n = 0; n < smogAt.length; n += 2) {
        const dx = (smogAt[n] as number) * CHUNK - view.x;
        const dy = (smogAt[n + 1] as number) * CHUNK - view.y;
        const nx = view.w / 2 + (dx - dy) * HALF_W * z;
        const ny = view.h / 2 + (dx + dy) * HALF_H * z;
        c.beginPath();
        c.moveTo(nx, ny);
        c.lineTo(nx + ex, ny + ey);
        c.lineTo(nx, ny + 2 * ey);
        c.lineTo(nx - ex, ny + ey);
        c.closePath();
        c.fill();
        c.stroke();
      }
    }

    // Buildings. Mine shadows and every belt lie on the ground, all beds first and then all tops, so
    // neighbours join cleanly; mines and the items on belts stand up and are sorted with the rest.
    // The surface moves by page time while the factory runs, at the speed items ride at 1x; it
    // stands where it was while the factory stands (a pause, a day's end). A page-time jump
    // (a hidden tab) counts as a frame at most.
    if (beltSeen !== null && !extras.standing) beltMs += Math.min(100, Math.max(0, now - beltSeen));
    beltSeen = now;
    const frame = Math.floor(beltMs / (BELT_LOOP_MS / BELT_FRAMES)) % BELT_FRAMES;
    const belts: { x: number; y: number; k: string; i: number; rot: Rot; from: Rot | null }[] = [];
    const nodes: { x: number; y: number; k: string; i: number; rot: Rot }[] = [];
    const marks: { x: number; y: number; colour: string }[] = [];
    const stacks: LabelStack[] = [];
    const clock = extras.clock ?? NO_CLOCK;
    /** Tiles of tall buildings that can be walked on: where a player is drawn over the building. */
    const walkOn = new Map<number, number>();
    for (const b of buildings) {
      // The building's screen point as numbers: most of the buildings in the list are culled here.
      const bdx = b.x - view.x;
      const bdy = b.y - view.y;
      const ax = view.w / 2 + (bdx - bdy) * HALF_W * z;
      const ay = view.h / 2 + (bdx + bdy) * HALF_H * z;
      if (b.kind === "belt") {
        if (ax < -60 * z || ax > view.w + 60 * z || ay < -40 * z || ay > view.h + 60 * z) continue;
        const { key, index } = locate(b.x, b.y);
        belts.push({ x: b.x, y: b.y, k: key, i: index, rot: b.rot, from: beltFrom(world, b) });
        continue;
      }
      if (b.kind === "splitter") {
        // 1 x 2: its second lane reaches a tile further, so the margin is wider than a belt's.
        if (ax < -110 * z || ax > view.w + 110 * z || ay < -60 * z || ay > view.h + 80 * z) {
          continue;
        }
        const shadow = sprites.splitterShadow(b.rot);
        if (c && shadow) {
          put(c, shadow, ax, ay, z);
          // Whatever stands under the shadow is drawn over it, pebbles and stumps too.
          if (cached) nearSprite(shadow, ax, ay, z, Number.NEGATIVE_INFINITY, true);
        }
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
      // Belts and splitters are done; the rest (few) are put on the screen as a point.
      const at = { x: ax, y: ay };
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
        const s = pic?.loop
          ? armLoop(
              clock.tick,
              clock.rate,
              TUNING.armSwingTicks,
              (b.x * 7 + b.y * 3) % (2 * TUNING.armSwingTicks),
            )
          : armCycle(
              pic?.p ?? rec?.p ?? 0,
              pic?.at ?? clock.tick - (rec?.t ?? 0),
              clock.tick,
              clock.rate,
              TUNING.armSwingTicks,
            );
        const f = armFrame(s);
        const k = b.x + b.y + 1;
        add("arm", k, 1, b.x, sprites.arm(b.rot, f), at, z, true, b.x, b.y);
        // On the return half of a swing the hand is empty (develop's phase 3 shows no item).
        if (held && !(pic?.loop && f > ARM_FRAMES / 2)) {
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
      const works = KINDS[b.kind].works;
      if (works) {
        const crafter = works.makes === "crafter";
        const reach = crafter ? CRAFTER_REACH : SMELTER_REACH;
        if (
          ax < -reach.side * z ||
          ax > view.w + reach.side * z ||
          ay < -reach.down * z ||
          ay > view.h + reach.up * z
        ) {
          continue;
        }
        const status = machineLook(world, b, extras.pictures);
        const working = status === "working";
        // The loops run on the arms' clock (`armClock`), which stands while the factory does.
        const phase = clock.tick * clock.rate + ((b.x * 7 + b.y * 3) % 30);
        const ground = (s: Sprite | null): void => {
          if (!s) return;
          if (c) put(c, s, ax, ay, z);
          // Whatever stands under the shadow or the glow is drawn over it.
          if (cached) nearSprite(s, ax, ay, z, Number.NEGATIVE_INFINITY, true);
        };
        const here = (s: Sprite | null, kd: number, pri: number, x: number, y: number, h = 0) => {
          if (!s) return;
          const p = toScreen(view, b.x + x, b.y + y, h);
          add("item", kd, pri, b.x, s, p, z, false, b.x, b.y);
          if (cached) nearSprite(s, p.x, p.y, z, kd, false);
        };
        if (!crafter) {
          const k = b.x + b.y + 2;
          ground(sprites.smelterShadow(b.rot));
          if (working) ground(sprites.smelterGlow());
          add("machine", k, 1, b.x, sprites.smelter(b.rot), at, z, true, b.x, b.y);
          if (working) {
            add("item", k, 2, b.x, sprites.smelterFire(b.rot), at, z, false, b.x, b.y);
            const top = chimneyTop(b.rot);
            const frame = Math.floor(phase / (SMOKE_LOOP_TICKS / SMOKE_FRAMES)) % SMOKE_FRAMES;
            here(sprites.smoke(frame), k + 0.01, 3, top.dx, top.dy, top.z);
          }
        } else {
          const k = b.x + b.y + 3;
          const tier = tierOf(b.kind);
          ground(sprites.crafterShadow());
          add("machine", k, 1, b.x, sprites.crafter(tier, b.rot), at, z, true, b.x, b.y);
          if (working) {
            add("item", k, 2, b.x, sprites.crafterWindow(b.rot), at, z, false, b.x, b.y);
          }
          // The gantries slide together along the roof while it works; the far one is drawn first.
          const slide = working
            ? GANTRY_SWEEP * Math.sin((phase / GANTRY_LOOP_TICKS) * 2 * Math.PI)
            : 0;
          const gantries = GANTRY_XS[tier]
            .map((x) => gantryAt(b.rot, x + slide))
            .sort((p, q) => p.dx + p.dy - (q.dx + q.dy));
          for (let i = 0; i < gantries.length; i++) {
            const g = gantries[i] as (typeof gantries)[number];
            here(sprites.gantry(b.rot, working), k, 3 + i, g.dx, g.dy, g.z);
          }
          const lamp = beaconFoot(b.rot);
          here(sprites.beacon(working), k, 9, lamp.dx, lamp.dy, lamp.z);
        }
        const size = KINDS[b.kind].size;
        const text = labelsOf(world, b, { machine: status });
        if (text.length > 0) {
          stacks.push({
            x: b.x + size / 2,
            y: b.y + size / 2,
            lift: crafter ? CRAFTER_LABEL : SMELTER_LABEL,
            labels: text,
          });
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
    // Far out they are specks and too many: not drawn (and not counted).
    const beltItems = z >= BELT_ITEMS_ZOOM;
    for (const t of nodes) {
      const q = beltItems ? sim.tile(t.k, t.i) : undefined;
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
      const q = beltItems ? sim.tile(t.k, t.i) : undefined;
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
        m = newMotion();
        motions[p.seat] = m;
      }
      stepMotion(m, p.x, p.y, now, p.tool === true);
      poses[i] = poseOf(p, m, now);
      if (c && p.working && p.job > 0 && z >= WORK_ZOOM) {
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
          // The glow lies under what stands on the tile it lights (the pebble, the tree).
          if (cached) nearSprite(lit, at.x, at.y, z, Number.NEGATIVE_INFINITY, true);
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
      if (glow) {
        put(c, glow, centre.x, centre.y, z);
        if (cached) nearSprite(glow, centre.x, centre.y, z, Number.NEGATIVE_INFINITY, true);
      }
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

    // Cached: what the images drew under the things on the ground and the things that stand up or
    // move is drawn again on top of them, wherever it can overlap (`cache.near`), and sorts with them.
    if (cached) {
      const n = items.length;
      for (const t of belts) {
        // The belt's bed and top, and a little headroom for what rides on it.
        const dx = t.x - view.x;
        const dy = t.y - view.y;
        const sx = view.w / 2 + (dx - dy) * HALF_W * z;
        const sy = view.h / 2 + (dx + dy) * HALF_H * z;
        const left = sx - 30 * z;
        const top = sy - 32 * z;
        cache.near(view, left, top, left + 60 * z, top + 64 * z, -Infinity, true, emit);
      }
      for (let i = 0; i < n; i++) {
        const it = items[i] as Item;
        const sp = it.sprite;
        if (!sp) continue;
        const kind = it.kind;
        if (
          kind !== "player" &&
          kind !== "mine" &&
          kind !== "chest" &&
          kind !== "arm" &&
          kind !== "splitter" &&
          kind !== "machine" &&
          kind !== "pit"
        ) {
          continue;
        }
        nearSprite(sp, it.sx, it.sy, it.zs, it.k, kind === "player");
        const shadow =
          kind === "mine"
            ? sprites.mineShadow()
            : kind === "chest"
              ? sprites.chestShadow()
              : kind === "pit"
                ? sprites.pitShadow()
                : null;
        if (shadow) nearSprite(shadow, it.sx, it.sy, z, Number.NEGATIVE_INFINITY, true);
      }
      // What is drawn again covers what the images drew in front of it: that is drawn again too.
      cache.close(view, emit);
      perfStats.staticsRedrawn = items.length - n;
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
          p = {
            kind: it.kind,
            tx: 0,
            ty: 0,
            x: 0,
            y: 0,
            zs: 1,
            sprite: it.sprite,
            k: 0,
            pri: 0,
            ox: 0,
          };
          pool.push(p);
        }
        p.kind = it.kind;
        p.tx = it.tx;
        p.ty = it.ty;
        p.x = it.sx - it.sprite.ax * it.zs;
        p.y = it.sy - it.sprite.ay * it.zs;
        p.zs = it.zs;
        p.sprite = it.sprite;
        p.k = it.k;
        p.pri = it.pri;
        p.ox = it.x;
        picks.push(p);
      }
    }
    // What a tap can land on in the chunk images is listed when asked (`pickables`), not every frame.
    seen.cached = cached;
    seen.x = view.x;
    seen.y = view.y;
    seen.zoom = z;
    seen.w = view.w;
    seen.h = view.h;

    let boxes: ScreenBox[] = NO_BOXES;
    if (c) {
      for (const g of extras.ghosts) drawGhost(c, g, view, sprites, frame);
      for (const m of marks) drawMark(c, view, m);
      for (const s of stacks) {
        const b = drawLabelStack(c, view, s);
        if (b.right > 0 && b.left < view.w && b.bottom > 0 && b.top < view.h) {
          if (boxes === NO_BOXES) boxes = [];
          boxes.push(b);
        }
      }
      for (const caret of extras.carets ?? []) drawCaret(c, view, caret);
      if (extras.grid) drawChunkGrid(c, world, view);
    }

    const labels: Label[] = [];
    for (let i = 0; i < players.length; i++) {
      const p = players[i] as ScenePlayer;
      const at = toScreen(view, p.x, p.y);
      const hidden = (hiddenBy[i] as Item[]).length > 0;
      if (c && hidden) drawOutline(c, p, poses[i] as number, at, hiddenBy[i] as Item[], z);
      if (c && p.working && p.progress > 0 && z >= WORK_ZOOM) {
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
    perfStats.cached = cached ? 1 : 0;
    perfStats.chunksDrawn = cached ? chunks.drawn : 0;
    perfStats.chunksPainted = cached ? cache.painted : 0;
    perfStats.chunkMB = cache.bytes / 1048576;
    perfStats.chunksKept = cache.images;
    return { labels, boxes };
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

  /**
   * What the last frame drew that a tap can land on. Where it drew chunk images, the trees, rocks and
   * ore in them are not in the frame's list (it holds what moved and what was drawn again on top), so
   * they are added now, from the chunks' own lists, and the two are merged into draw order.
   */
  function pickables(): readonly Pickable[] {
    if (!seen.cached) return picks;
    const view: View = { x: seen.x, y: seen.y, zoom: seen.zoom, w: seen.w, h: seen.h };
    const all: PickSlot[] = [...picks];
    for (const e of chunks.stands) {
      for (const d of e.list) {
        // Drawn again this frame: already in the list.
        const i = (d.ty - e.cy * CHUNK) * CHUNK + (d.tx - e.cx * CHUNK);
        if (e.stamp[i] === cache.frame) continue;
        const at = toScreen(view, d.wx, d.wy, d.wz);
        const zs = view.zoom * d.zr;
        all.push({
          kind: d.kind,
          tx: d.tx,
          ty: d.ty,
          x: at.x - d.sprite.ax * zs,
          y: at.y - d.sprite.ay * zs,
          zs,
          sprite: d.sprite,
          k: d.k,
          pri: d.pri,
          ox: d.x,
        });
      }
    }
    return all.sort((a, b) => a.k - b.k || a.pri - b.pri || a.ox - b.ox);
  }

  return {
    resize,
    draw,
    pickables,
  };
}
