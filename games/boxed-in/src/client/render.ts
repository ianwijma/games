/**
 * Canvas renderer (plan C1). One canvas, edge to edge, DPR aware (capped at 2), camera following
 * the viewer. Plain canvas 2D, no React.
 *
 * Draw order: felt, board (cream die-cut edge + hard offset shadow, cached in lazy 32-unit tiles),
 * walls and buildings, loot (the shared card back), tokens with held weapon, name labels, bullets,
 * effects, fog of war (darkened, not black), heard-not-seen rings, the box lid closing.
 *
 * Performance: sprites are rasterised once to offscreen canvases at the on-screen size, the static
 * board is cached per tile (least recently used tiles are dropped), everything is culled by the
 * camera rectangle, sprites are placed with one `setTransform` and no save/restore, no shadowBlur.
 */
import { lidClosingEdge, MOTION, SCATTER_PELLET_ANGLES } from "../art/motion";
import { ARMOUR_RING, PLAYER_STYLES, SPRITE_META, type SpriteId, TOKEN_UNIT } from "../art/sprites";
import type { MapData, Rect } from "../rules/map";
import { type ItemId, idOf } from "../rules/types";
import { sample, WEAPON_BY_KIND } from "./anim";
import { CARD_BACK_SVG } from "./cardback";
import { CARD_H, CARD_W, lootRotation, REVEALED_SCALE } from "./hit";
import type { AnimEffect, Scene, SceneToken, TokenPose } from "./types";

/** Visible width of the world in token widths. */
export const VIEW_WIDTH_PORTRAIT = 17;
export const VIEW_WIDTH_LANDSCAPE_PHONE = 26;
export const VIEW_WIDTH_LANDSCAPE = 34;
export const MAX_DPR = 2;
/** Static board tile size in world units, and how many tiles stay cached. */
export const TILE_SIZE = 32;
const MAX_TILES = 12;
/** Largest device pixels per unit used inside a tile (keeps tile memory bounded). */
const TILE_MAX_K = 32;
const SHADOW_X = 0.08;
const SHADOW_Y = 0.1;
const BOARD_SHADOW = 0.45;
const FELT_PERIOD = 4;
const SURFACE_PERIOD = 3;

const CREAM = "#fffaf0";
const INK = "#2b211a";

export type SpriteSource = Partial<Record<SpriteId, CanvasImageSource>>;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface CameraView {
  /** World position at the camera centre. */
  x: number;
  y: number;
  /** CSS pixels per world unit. */
  scale: number;
  /** CSS pixel position of the camera centre. */
  cx: number;
  cy: number;
}

export interface Renderer {
  /** Re-reads the canvas size and device pixel ratio. Call from a ResizeObserver. */
  resize(): void;
  /** Draws one frame. `now` is the same clock the scene was built with. */
  draw(scene: Scene, now: number): void;
  /** Keeps the token out from under overlays: the camera centres in what is left. CSS pixels. */
  setInsets(insets: Insets): void;
  /** CSS pixel position (relative to the canvas) to world position. For aiming and tapping. */
  screenToWorld(px: number, py: number): { x: number; y: number };
  worldToScreen(x: number, y: number): { x: number; y: number };
  readonly camera: CameraView;
  destroy(): void;
}

interface Raster {
  c: HTMLCanvasElement;
  /** Top-left and size in world units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Tile {
  c: HTMLCanvasElement;
  used: number;
}

type RasterCache = Map<string, Raster>;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function ready(src: CanvasImageSource | undefined): src is CanvasImageSource {
  if (!src) return false;
  if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement) {
    return src.complete && src.naturalWidth > 0;
  }
  return true;
}

/** Is this wall a building (roof) rather than cover? A wall without a kind is a building. */
export function isBuilding(r: Rect): boolean {
  return (r.kind ?? "building") === "building";
}

/** Tint laid over the cover sprite of a kind, so a hedge and a low wall differ from a crate. */
const COVER_TINT: Partial<Record<NonNullable<Rect["kind"]>, string>> = {
  hedge: "rgba(62,140,70,0.6)",
  lowwall: "rgba(255,250,240,0.4)",
};

const DASH: number[] = [0.5, 0.4];
const NO_DASH: number[] = [];

export function createRenderer(
  canvas: HTMLCanvasElement,
  map: MapData,
  sprites: SpriteSource,
): Renderer {
  const maybeCtx = canvas.getContext("2d", { alpha: false });
  if (!maybeCtx) throw new Error("Canvas 2D is not available");
  const ctx: CanvasRenderingContext2D = maybeCtx;

  let cssW = 1;
  let cssH = 1;
  let dpr = 1;
  let W = 1;
  let H = 1;
  /** Device pixels per world unit. */
  let ppu = 20;
  let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let destroyed = false;
  let frameNo = 0;

  // camera
  let camX = map.width / 2;
  let camY = map.height / 2;
  let camInit = false;
  let lastNow = 0;
  // device-pixel translation of the world transform, set per frame
  let tx = 0;
  let ty = 0;

  const camera: CameraView = { x: camX, y: camY, scale: 20, cx: 0, cy: 0 };

  const rasters: RasterCache = new Map();
  const tileRasters: RasterCache = new Map();
  const tiles = new Map<number, Tile>();
  let tileK = 1;
  let felt: CanvasPattern | null = null;
  let feltPx = 0;
  let surface: CanvasPattern | null = null;
  let cardImg: HTMLImageElement | null = null;
  let cardRaster: Raster | null = null;

  // The shared CardBack, as one static SVG decoded once.
  if (typeof Image !== "undefined") {
    const img = new Image();
    img.onload = () => {
      cardImg = img;
      cardRaster = null;
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(CARD_BACK_SVG)}`;
  }

  // -- sizing ----------------------------------------------------------------

  function syncSize(): void {
    const w = canvas.clientWidth || canvas.width || 1;
    const h = canvas.clientHeight || canvas.height || 1;
    const d = Math.min(MAX_DPR, (typeof devicePixelRatio === "number" && devicePixelRatio) || 1);
    const pw = Math.max(1, Math.round(w * d));
    const ph = Math.max(1, Math.round(h * d));
    if (pw === W && ph === H && w === cssW && h === cssH && d === dpr) return;
    cssW = w;
    cssH = h;
    dpr = d;
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    W = pw;
    H = ph;
    // A phone shows fewer units so a token stays big enough to read; a desktop window shows more.
    const visible =
      cssW >= cssH
        ? cssW < 900
          ? VIEW_WIDTH_LANDSCAPE_PHONE
          : VIEW_WIDTH_LANDSCAPE
        : VIEW_WIDTH_PORTRAIT;
    const next = W / visible;
    if (Math.abs(next - ppu) / ppu > 0.005) {
      ppu = next;
      rasters.clear();
      cardRaster = null;
      felt = null;
    }
    camera.scale = ppu / dpr;
  }

  // -- sprites ---------------------------------------------------------------

  /** Pre-rasterises a sprite to `k` device pixels per world unit. */
  function raster(id: SpriteId, k: number, cache: RasterCache): Raster | null {
    const key = id;
    const hit = cache.get(key);
    if (hit) return hit;
    const src = sprites[id];
    if (!ready(src)) return null;
    const m = SPRITE_META[id];
    const w = m.width / TOKEN_UNIT;
    const h = m.height / TOKEN_UNIT;
    const c = makeCanvas(w * k, h * k);
    const g = c.getContext("2d");
    if (!g) return null;
    g.imageSmoothingQuality = "high";
    g.drawImage(src, 0, 0, c.width, c.height);
    const r: Raster = { c, x: -m.originX / TOKEN_UNIT, y: -m.originY / TOKEN_UNIT, w, h };
    cache.set(key, r);
    return r;
  }

  const spr = (id: SpriteId): Raster | null => raster(id, ppu, rasters);

  /** The card back with its hard shadow baked in, 1 x 1.4 units. */
  function card(): Raster | null {
    if (cardRaster) return cardRaster;
    if (!cardImg) return null;
    const padX = SHADOW_X;
    const padY = SHADOW_Y;
    const w = CARD_W + padX;
    const h = CARD_H + padY;
    const c = makeCanvas(w * ppu, h * ppu);
    const g = c.getContext("2d");
    if (!g) return null;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "rgba(43,33,26,0.35)";
    g.beginPath();
    g.roundRect(padX * ppu, padY * ppu, CARD_W * ppu, CARD_H * ppu, 0.1 * ppu);
    g.fill();
    g.drawImage(cardImg, 0, 0, CARD_W * ppu, CARD_H * ppu);
    cardRaster = { c, x: -CARD_W / 2, y: -CARD_H / 2, w, h };
    return cardRaster;
  }

  // -- transform helpers -------------------------------------------------------

  function base(): void {
    ctx.setTransform(ppu, 0, 0, ppu, tx, ty);
  }

  /** world * translate(x, y) * rotate(rot) * scale(sx, sy), without allocating. */
  /** A length in CSS pixels as world units at the current zoom. */
  const cssWorld = (css: number): number => (css * dpr) / ppu;
  const scatterDotCss = 6;

  function place(x: number, y: number, rot: number, sx: number, sy: number): void {
    const c = Math.cos(rot) * ppu;
    const s = Math.sin(rot) * ppu;
    ctx.setTransform(c * sx, s * sx, -s * sy, c * sy, tx + x * ppu, ty + y * ppu);
  }

  function blit(r: Raster): void {
    ctx.drawImage(r.c, r.x, r.y, r.w, r.h);
  }

  // -- the static board --------------------------------------------------------

  function outlinePath(g: CanvasRenderingContext2D): void {
    g.beginPath();
    const o = map.outline;
    for (let i = 0; i < o.length; i++) {
      const p = o[i] as [number, number];
      if (i === 0) g.moveTo(p[0], p[1]);
      else g.lineTo(p[0], p[1]);
    }
    g.closePath();
  }

  function paintWalls(
    g: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): void {
    for (const w of map.walls) {
      if (w.x > x1 + 1 || w.y > y1 + 1 || w.x + w.w < x0 - 1 || w.y + w.h < y0 - 1) continue;
      const building = isBuilding(w);
      const r = raster(building ? "roof-tile" : "wall-block", tileK, tileRasters);
      if (!r) {
        g.fillStyle = building ? "#c44a32" : "#b8763e";
        g.strokeStyle = CREAM;
        g.lineWidth = 0.18;
        g.fillRect(w.x, w.y, w.w, w.h);
        g.strokeRect(w.x, w.y, w.w, w.h);
        continue;
      }
      const cell = building ? 2 : 1;
      const nx = Math.max(1, Math.round(w.w / cell));
      const ny = Math.max(1, Math.round(w.h / cell));
      const cw = w.w / nx;
      const ch = w.h / ny;
      // A sprite is one cell plus a small margin that holds its baked shadow: scale it to the cell.
      const dw = (cw / cell) * r.w;
      const dh = (ch / cell) * r.h;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) g.drawImage(r.c, w.x + i * cw, w.y + j * ch, dw, dh);
      }
      const tint = w.kind ? COVER_TINT[w.kind] : undefined;
      if (tint) {
        g.fillStyle = tint;
        g.fillRect(w.x, w.y, w.w, w.h);
      }
    }
  }

  function paintTile(g: CanvasRenderingContext2D, ix: number, iy: number): void {
    const x0 = ix * TILE_SIZE;
    const y0 = iy * TILE_SIZE;
    const k = tileK;
    g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    // hard offset shadow of the board on the felt
    g.save();
    g.translate(BOARD_SHADOW, BOARD_SHADOW * 1.2);
    outlinePath(g);
    g.fillStyle = "rgba(8,24,18,0.38)";
    g.fill();
    g.restore();
    // die-cut cream edge, outer half
    outlinePath(g);
    g.lineJoin = "round";
    g.lineWidth = 0.9;
    g.strokeStyle = CREAM;
    g.fillStyle = CREAM;
    g.fill();
    g.stroke();
    // surface, then the inner half of the edge
    g.save();
    outlinePath(g);
    g.clip();
    if (surface) {
      g.fillStyle = surface;
      const n = Math.round(SURFACE_PERIOD * k);
      surface.setTransform(new DOMMatrix([SURFACE_PERIOD / n, 0, 0, SURFACE_PERIOD / n, 0, 0]));
    } else {
      g.fillStyle = "#8fd66f";
    }
    g.fillRect(x0 - 1, y0 - 1, TILE_SIZE + 2, TILE_SIZE + 2);
    g.lineWidth = 0.9;
    g.strokeStyle = CREAM;
    outlinePath(g);
    g.stroke();
    g.restore();
    paintWalls(g, x0, y0, x0 + TILE_SIZE, y0 + TILE_SIZE);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function ensureSurface(): void {
    if (surface) return;
    const src = sprites["board-surface"];
    if (!ready(src)) return;
    const n = Math.max(2, Math.round(SURFACE_PERIOD * tileK));
    const c = makeCanvas(n, n);
    const g = c.getContext("2d");
    if (!g) return;
    g.drawImage(src, 0, 0, n, n);
    surface = ctx.createPattern(c, "repeat");
  }

  function getTile(ix: number, iy: number, frame: number): Tile | null {
    const key = iy * 4096 + ix;
    const hit = tiles.get(key);
    if (hit) {
      hit.used = frame;
      return hit;
    }
    if (tiles.size >= MAX_TILES) {
      let oldest = Number.POSITIVE_INFINITY;
      let oldestKey = -1;
      for (const [k, t] of tiles) {
        if (t.used < oldest) {
          oldest = t.used;
          oldestKey = k;
        }
      }
      if (oldestKey < 0 || oldest === frame) return null;
      tiles.delete(oldestKey);
    }
    const c = makeCanvas(TILE_SIZE * tileK, TILE_SIZE * tileK);
    const g = c.getContext("2d");
    if (!g) return null;
    ensureSurface();
    paintTile(g, ix, iy);
    const t: Tile = { c, used: frame };
    tiles.set(key, t);
    return t;
  }

  // -- labels ------------------------------------------------------------------

  function label(text: string, wx: number, wy: number, bot = false): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sx = tx + wx * ppu;
    const sy = ty + wy * ppu;
    ctx.font = `800 ${Math.round(14 * dpr)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4.4 * dpr;
    ctx.strokeStyle = "#2b211a";
    let nameX = sx;
    if (bot) {
      // A small "BOT" pill before the name; the pair is centred over the token.
      const nameW = ctx.measureText(text).width;
      const pillFont = `900 ${Math.round(10 * dpr)}px system-ui, sans-serif`;
      const gap = 4 * dpr;
      const padX = 4 * dpr;
      const pillH = 14 * dpr;
      ctx.font = pillFont;
      const pillW = ctx.measureText("BOT").width + padX * 2;
      const left = sx - (pillW + gap + nameW) / 2;
      ctx.fillStyle = "#2b211a";
      ctx.beginPath();
      ctx.roundRect(left, sy - pillH / 2, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.lineWidth = 1.5 * dpr;
      ctx.strokeStyle = CREAM;
      ctx.stroke();
      ctx.fillStyle = CREAM;
      ctx.fillText("BOT", left + pillW / 2, sy + 0.5 * dpr);
      ctx.font = `800 ${Math.round(14 * dpr)}px system-ui, sans-serif`;
      ctx.lineWidth = 4.4 * dpr;
      ctx.strokeStyle = "#2b211a";
      nameX = left + pillW + gap + nameW / 2;
    }
    ctx.strokeText(text, nameX, sy);
    ctx.fillStyle = CREAM;
    ctx.fillText(text, nameX, sy);
  }

  // -- tokens ------------------------------------------------------------------

  function drawLoot(scene: Scene, l: number, t: number, r: number, b: number): void {
    const cr = card();
    const loot = scene.loot;
    const revealed = scene.revealedLoot;
    const faceUp: (readonly number[])[] = [];
    for (let i = 0; i < loot.length; i++) {
      const e = loot[i] as readonly number[];
      const x = e[2] as number;
      const y = e[3] as number;
      if (revealed.has(e[0] as number)) {
        faceUp.push(e);
        continue;
      }
      if (x < l || x > r || y < t || y > b) continue;
      const rot = lootRotation(e[0] as number);
      if (cr) {
        place(x, y, rot, 1, 1);
        blit(cr);
      } else {
        place(x, y, rot, 1, 1);
        ctx.fillStyle = CREAM;
        ctx.fillRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
        ctx.fillStyle = "#1c1715";
        ctx.fillRect(-CARD_W / 2 + 0.1, -CARD_H / 2 + 0.1, CARD_W - 0.2, CARD_H - 0.2);
      }
    }
    for (const e of faceUp) drawFlipped(scene, e, revealed.get(e[0] as number) as number);
  }

  /**
   * A card the player flipped (it stays face up while it lies there): flipped with the pick-up
   * motion (back squashes to a line, face opens), upright, at 1.15 times its size, on top of the
   * other cards.
   */
  function drawFlipped(scene: Scene, e: readonly number[], since: number): void {
    const x = e[2] as number;
    const y = e[3] as number;
    const reduced = scene.fx.reduced;
    const m = (reduced ? MOTION.pickupFlip.reduced : null) ?? MOTION.pickupFlip.full;
    const end = reduced ? 1 : 0.525;
    const u = Math.max(0, Math.min(end, (scene.now - since) / m.ms));
    const v = (keys: Parameters<typeof sample>[0], prop: "alpha" | "scaleX" | "scale", d: number) =>
      sample(keys, u, prop, m.easing) ?? d;
    const backAlpha = v(m.tracks.back, "alpha", 1);
    const backX = Math.max(0.001, v(m.tracks.back, "scaleX", 1));
    const faceAlpha = v(m.tracks.face, "alpha", 0);
    const faceX = Math.max(0.001, v(m.tracks.face, "scaleX", 1));
    // The back grows to 1.15 while it squashes; the face is 1.15 from then on.
    const size = reduced || u >= 0.225 ? REVEALED_SCALE : v(m.tracks.back, "scale", 1);
    const cr = card();
    const id = idOf(e[1] as number) as ItemId | null;
    const face = id ? spr(`face-${id}` as SpriteId) : null;
    if (cr && backAlpha > 0.01) {
      ctx.globalAlpha = backAlpha;
      place(x, y, 0, backX * size, size);
      blit(cr);
    }
    if (face && faceAlpha > 0.01) {
      ctx.globalAlpha = faceAlpha;
      place(x, y, 0, faceX * REVEALED_SCALE, REVEALED_SCALE);
      ctx.drawImage(face.c, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
    }
    ctx.globalAlpha = 1;
  }

  function tokenSprite(t: SceneToken): Raster | null {
    const style = PLAYER_STYLES[t.style % PLAYER_STYLES.length];
    return spr(`token-${style?.name ?? "red"}` as SpriteId);
  }

  function drawDeadToken(t: SceneToken, p: TokenPose): void {
    const body = tokenSprite(t);
    if (p.frontAlpha > 0.01 && body) {
      ctx.globalAlpha = p.frontAlpha;
      place(t.x, t.y, t.aim, Math.max(0.001, p.frontScaleX), 1);
      blit(body);
    }
    if (p.backAlpha > 0.01) {
      const ko = spr("knock-out");
      ctx.globalAlpha = p.backAlpha;
      place(t.x, t.y, t.aim, Math.max(0.001, p.backScaleX) * p.backScale, p.backScale);
      if (ko) blit(ko);
      else {
        ctx.fillStyle = "#1c1715";
        ctx.beginPath();
        ctx.arc(0, 0, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawToken(t: SceneToken, p: TokenPose): void {
    const ca = Math.cos(t.aim);
    const sa = Math.sin(t.aim);
    const px = t.x + p.shakeX - ca * p.push;
    const py = t.y + p.hop - sa * p.push;
    const lift = p.glide ? p.riderLift : 0;
    const scale = p.riderScale;
    // glider shadow and card under the rider
    if (p.glide) {
      const sh = spr("glider-shadow");
      if (sh) {
        ctx.globalAlpha = p.shadowAlpha / 0.3;
        place(
          px + p.shadowX,
          py + p.shadowY,
          t.aim + Math.PI / 2,
          p.shadowScale * 1.2,
          p.shadowScale * 1.2,
        );
        blit(sh);
        ctx.globalAlpha = 1;
      }
      const cr = card();
      place(px, py, t.aim + Math.PI / 2, 1.2, 1.2);
      if (cr) blit(cr);
    }
    // armour ring
    if (t.armour > 0 && t.armour <= ARMOUR_RING.length) {
      const ring = ARMOUR_RING[t.armour - 1];
      if (ring) {
        base();
        ctx.lineWidth = ring.width;
        ctx.strokeStyle = ring.colour;
        ctx.beginPath();
        ctx.arc(px, py + lift, 0.5 + ring.width / 2 - 0.02, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // healing glow: a soft green ring that pulses
    if (p.healGlow > 0.01) {
      const hg = MOTION.healGlow;
      base();
      // 0..1 within the pulse (the steady value, reduced motion, sits near the top: no swell).
      const k = Math.max(0, Math.min(1, (p.healGlow - hg.min) / (hg.max - hg.min)));
      const swell = p.healGlow === hg.steady ? 0 : (k - 0.5) * hg.swell;
      const r = hg.radius + swell;
      ctx.globalAlpha = p.healGlow;
      // green edge under a cream band: reads on light felt and on dark
      ctx.lineWidth = hg.width + hg.edgeWidth * 2;
      ctx.strokeStyle = hg.edge;
      ctx.beginPath();
      ctx.arc(px, py + lift, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = hg.width;
      ctx.strokeStyle = hg.colour;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const body = tokenSprite(t);
    place(px, py + lift, t.aim + p.rot, scale, scale);
    if (body) blit(body);
    else {
      ctx.fillStyle = PLAYER_STYLES[t.style % PLAYER_STYLES.length]?.colour ?? "#c44a32";
      ctx.beginPath();
      ctx.arc(0, 0, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 0.1;
      ctx.stroke();
    }
    // held weapon, or the swinging melee weapon
    const swinging = p.swing && p.swingAlpha > 0.01;
    const kind = swinging ? p.swingKind : t.gun >= 0 ? t.gun : t.melee;
    const wid = WEAPON_BY_KIND[kind];
    const ws = wid ? spr(wid) : null;
    if (ws) {
      ctx.globalAlpha = swinging ? p.swingAlpha : 1;
      const rot = t.aim + p.gunRot + p.gunShake + (swinging ? p.swingRot : 0) + p.rot;
      // The reload dip moves the gun sideways, across the aim.
      place(
        px - ca * p.gunKick - sa * p.gunDip,
        py + lift + p.gunBob - sa * p.gunKick + ca * p.gunDip,
        rot,
        scale,
        scale,
      );
      blit(ws);
      ctx.globalAlpha = 1;
    }
    // hit flash
    if (p.flash > 0.01) {
      base();
      ctx.globalAlpha = Math.min(1, p.flash);
      ctx.fillStyle = p.flashRed ? "#d83a2a" : "#ffffff";
      ctx.beginPath();
      ctx.arc(px, py + lift, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (t.self) {
      base();
      ctx.strokeStyle = "rgba(255,250,240,0.7)";
      ctx.lineWidth = 0.07;
      ctx.setLineDash(DASH);
      ctx.beginPath();
      ctx.arc(px, py + lift, 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash(NO_DASH);
    }
  }

  // -- bullets and effects -----------------------------------------------------

  function drawBullets(scene: Scene): void {
    const tracer = spr("tracer");
    const bullet = spr("bullet");
    const pellet = spr("pellet");
    const tracerLen = 24 / TOKEN_UNIT;
    // Sizes in screen pixels, so a shot reads at 360 px wide as well as on a desktop.
    const thick = Math.max(1.8, cssWorld(5.5) / ((2 * 3.8) / TOKEN_UNIT));
    const dot = Math.max(1.7, cssWorld(scatterDotCss) / (2 * (3.8 / TOKEN_UNIT)));
    for (let i = 0; i < scene.bullets.length; i++) {
      const b = scene.bullets[i];
      if (!b) continue;
      const scatter = b.gun === 2;
      if (tracer && !scatter) {
        const len = b.gun === 4 ? 1.8 : b.gun === 3 ? 0.8 : b.gun === 1 ? 0.35 : 0.5;
        const minLen = cssWorld(14);
        ctx.globalAlpha = 0.95;
        place(b.x, b.y, b.angle, Math.max(len, minLen) / tracerLen, thick);
        blit(tracer);
        ctx.globalAlpha = 1;
      }
      const r = scatter ? pellet : bullet;
      place(b.x, b.y, b.angle, dot, dot);
      if (r) blit(r);
      else {
        ctx.fillStyle = scatter ? "#8b5fbf" : "#e0ab45";
        ctx.beginPath();
        ctx.arc(0, 0, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawEffects(scene: Scene): void {
    const list = scene.fx.effects;
    for (let i = 0; i < list.length; i++) {
      const e = list[i] as AnimEffect;
      if (e.kind === "ring") continue;
      switch (e.kind) {
        case "dust": {
          const x = e.x - Math.cos(e.angle) * e.ox;
          const y = e.y - Math.sin(e.angle) * e.ox;
          base();
          ctx.globalAlpha = Math.max(0, e.alpha) * 0.7;
          ctx.fillStyle = CREAM;
          ctx.beginPath();
          ctx.arc(x, y, 0.13 * e.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case "flash": {
          const r = spr("muzzle-flash");
          const size = flashSize(e);
          if (!r) break;
          ctx.globalAlpha = Math.max(0, Math.min(1, e.alpha));
          // At least 22 CSS px across at full size, whatever the zoom.
          const f = (Math.max(size, cssWorld(22) / 1.15) * e.scale) / (20 / TOKEN_UNIT);
          const ahead = Math.max(0.1, cssWorld(8));
          place(
            e.x + Math.cos(e.angle) * ahead,
            e.y + Math.sin(e.angle) * ahead,
            e.angle + e.rot,
            f,
            f,
          );
          blit(r);
          ctx.globalAlpha = 1;
          break;
        }
        case "tracer": {
          const r = spr("tracer");
          if (!r) break;
          ctx.globalAlpha = Math.max(0, e.alpha);
          const tail = 24 / TOKEN_UNIT;
          const len = Math.max(e.len * 1.2, cssWorld(18));
          const thick = Math.max(1.8, cssWorld(5.5) / ((2 * 3.8) / TOKEN_UNIT));
          place(
            e.x + Math.cos(e.angle) * len,
            e.y + Math.sin(e.angle) * len,
            e.angle,
            len / tail,
            thick,
          );
          blit(r);
          ctx.globalAlpha = 1;
          break;
        }
        case "burst": {
          // The Scatter's eight pellets, fanned out of the muzzle (motion sheet).
          const r = spr("pellet");
          if (!r || e.alpha < 0.01) break;
          const d = Math.max(1.7, cssWorld(scatterDotCss) / (2 * (3.8 / TOKEN_UNIT))) * e.scale;
          ctx.globalAlpha = Math.min(1, e.alpha);
          // Fans out from 28 to 64 CSS px so the eight dots stay apart, a phone included.
          const dist = cssWorld(28 + 36 * Math.min(1, e.ox / 0.7));
          for (let k = 0; k < SCATTER_PELLET_ANGLES.length; k++) {
            const a = e.angle + ((SCATTER_PELLET_ANGLES[k] as number) * Math.PI) / 180;
            place(e.x + Math.cos(a) * dist, e.y + Math.sin(a) * dist, a, d, d);
            blit(r);
          }
          ctx.globalAlpha = 1;
          break;
        }
        case "spark": {
          const r = spr("hit-spark");
          if (!r) break;
          ctx.globalAlpha = Math.max(0, e.alpha);
          const f = e.scale * 1.4;
          place(e.x, e.y, 0, f, f);
          blit(r);
          ctx.globalAlpha = 1;
          break;
        }
        case "number":
          ctx.globalAlpha = Math.max(0, e.alpha);
          label(`-${e.n}`, e.x, e.y - 0.7 + e.oy);
          ctx.globalAlpha = 1;
          break;
        case "pickup": {
          const cr = card();
          const id = idOf(e.n) as ItemId | null;
          const face = id ? spr(`face-${id}` as SpriteId) : null;
          if (cr && e.alpha > 0.01) {
            ctx.globalAlpha = e.alpha;
            place(e.x, e.y, 0, Math.max(0.001, e.scaleX) * e.scale, e.scale);
            blit(cr);
          }
          if (face && e.alpha2 > 0.01) {
            ctx.globalAlpha = e.alpha2;
            place(e.x, e.y, 0, Math.max(0.001, e.scaleX2) * e.scale, e.scale);
            ctx.drawImage(face.c, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
          }
          ctx.globalAlpha = 1;
          break;
        }
        case "dropcard": {
          const cr = card();
          if (!cr || e.alpha < 0.01) break;
          // Beside the token in its own frame: +x along the aim, +y to its right.
          const ca = Math.cos(e.angle);
          const sa = Math.sin(e.angle);
          ctx.globalAlpha = e.alpha;
          place(
            e.x + ca * e.ox - sa * e.oy,
            e.y + sa * e.ox + ca * e.oy,
            e.angle + e.rot,
            0.8,
            0.8,
          );
          blit(cr);
          ctx.globalAlpha = 1;
          break;
        }
        case "hopcard": {
          const cr = card();
          if (!cr || e.alpha < 0.01) break;
          ctx.globalAlpha = e.alpha;
          place(
            e.x + Math.cos(e.angle) * e.ox,
            e.y + Math.sin(e.angle) * e.ox,
            e.angle + Math.PI / 2 + e.rot,
            1.2,
            1.2,
          );
          blit(cr);
          ctx.globalAlpha = 1;
          break;
        }
        default:
          break;
      }
    }
    base();
  }

  /** Flash diameter in world units by gun kind (motion sheet). */
  function flashSize(e: AnimEffect): number {
    switch (e.n) {
      case 1:
        return 0.25;
      case 2:
        return 0.9;
      case 3:
        return 0.3;
      case 4:
        return 0.6;
      default:
        return 0.33;
    }
  }

  // -- fog, rings, lid ---------------------------------------------------------

  function drawFog(scene: Scene, l: number, t: number, r: number, b: number): void {
    const v = scene.viewer;
    // Full view: no dark mask at all.
    if (!v || v.full) return;
    base();
    ctx.beginPath();
    ctx.rect(l - 1, t - 1, r - l + 2, b - t + 2);
    const poly = v.polygon;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(12,30,40,0.34)";
    ctx.fill("evenodd");
  }

  function drawRings(scene: Scene, l: number, t: number, r: number, b: number): void {
    const list = scene.fx.effects;
    const ring = spr("heard-ring");
    for (let i = 0; i < list.length; i++) {
      const e = list[i] as AnimEffect;
      if (e.kind !== "ring" || e.alpha < 0.01) continue;
      const radius = e.n * e.scale;
      ctx.globalAlpha = Math.min(1, e.alpha);
      if (ring) {
        const f = radius / 0.5;
        place(e.x, e.y, 0, f, f);
        blit(ring);
      } else {
        base();
        ctx.strokeStyle = CREAM;
        ctx.lineWidth = 0.12;
        ctx.beginPath();
        ctx.arc(e.x, e.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Off screen: a small arrow at the edge shows which way it came from.
      if (e.x < l || e.x > r || e.y < t || e.y > b) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const sx = tx + e.x * ppu;
        const sy = ty + e.y * ppu;
        const m = 26 * dpr;
        const cx = insets.left * dpr + (cssW - insets.left - insets.right) * dpr * 0.5;
        const cy = insets.top * dpr + (cssH - insets.top - insets.bottom) * dpr * 0.5;
        const dx = sx - cx;
        const dy = sy - cy;
        const k = Math.min(
          (W * 0.5 - m) / Math.max(1e-6, Math.abs(dx)),
          (H * 0.5 - m) / Math.max(1e-6, Math.abs(dy)),
        );
        const ax = W * 0.5 + dx * k;
        const ay = H * 0.5 + dy * k;
        const a = Math.atan2(dy, dx);
        ctx.translate(ax, ay);
        ctx.rotate(a);
        ctx.fillStyle = CREAM;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.moveTo(10 * dpr, 0);
        ctx.lineTo(-6 * dpr, 7 * dpr);
        ctx.lineTo(-6 * dpr, -7 * dpr);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        base();
      }
      ctx.globalAlpha = 1;
    }
    base();
  }

  function drawLid(scene: Scene, now: number, l: number, t: number, r: number, b: number): void {
    const lid = scene.lid;
    if (!lid) return;
    const reduced = scene.fx.reduced;
    const spec = lidClosingEdge.spec;
    const [x0, y0, x1, y1] = lid.rect;
    const full = x0 <= 0 && y0 <= 0 && x1 >= scene.map.width && y1 >= scene.map.height;
    base();
    if (!full) {
      // The lid: cardboard everywhere outside the opening.
      ctx.beginPath();
      ctx.rect(l - 1, t - 1, r - l + 2, b - t + 2);
      ctx.rect(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
      ctx.fillStyle = "rgba(122,78,42,0.94)";
      ctx.fill("evenodd");
      // Its edge, cream rim toward the open board.
      const edge = spr("lid-edge");
      const pulse = reduced || lid.kind === "closed" ? 1 : pulseAlpha(now, lid.kind === "warn");
      const tile = spec.tileTw;
      const march =
        !reduced && lid.kind === "shrink" ? ((now / 1000) * spec.scrollTilesPerSecond) % 1 : 0;
      ctx.globalAlpha = pulse;
      const sides: [number, number, number, number, number][] = [
        [x0, y1, 0, x1 - x0, 0],
        [x1, y1, -Math.PI / 2, y1 - y0, 1],
        [x1, y0, Math.PI, x1 - x0, 2],
        [x0, y0, Math.PI / 2, y1 - y0, 3],
      ];
      for (const [ox, oy, th, len, side] of sides) {
        if (len <= 0) continue;
        // Visible span along the edge, in the edge's own axis.
        const c = Math.cos(th);
        const s = Math.sin(th);
        const ts = [
          (l - ox) * c + (t - oy) * s,
          (r - ox) * c + (t - oy) * s,
          (l - ox) * c + (b - oy) * s,
          (r - ox) * c + (b - oy) * s,
        ];
        const lo = Math.max(0, Math.min(...ts));
        const hi = Math.min(len, Math.max(...ts));
        if (hi <= lo) continue;
        place(ox, oy, th, 1, 1);
        const first = Math.floor(lo / tile) - 1;
        for (let n = first; n * tile < hi; n++) {
          const px = (n + march) * tile;
          if (px + tile < lo) continue;
          if (edge) ctx.drawImage(edge.c, px, 0, tile + 0.01, spec.bandTw);
          else {
            ctx.fillStyle = side % 2 ? "#b8763e" : "#a8672f";
            ctx.fillRect(px, 0, tile + 0.01, spec.bandTw);
          }
        }
      }
      ctx.globalAlpha = 1;
      base();
    }
    // Warning outline of the opening the lid is heading for.
    if (lid.next) {
      const [nx0, ny0, nx1, ny1] = lid.next;
      const soon = lid.kind === "warn" && lid.warnLeftMs <= spec.warningMs;
      const a = reduced
        ? soon || lid.kind === "shrink"
          ? 1
          : 0.7
        : soon
          ? pulseAlpha(now, true)
          : 0.6;
      ctx.globalAlpha = a;
      ctx.strokeStyle = soon || lid.kind === "shrink" ? "#ffe9a8" : CREAM;
      ctx.lineWidth = soon ? 0.2 : 0.12;
      ctx.setLineDash(reduced && soon ? NO_DASH : DASH);
      ctx.strokeRect(nx0, ny0, nx1 - nx0, ny1 - ny0);
      ctx.setLineDash(NO_DASH);
      ctx.globalAlpha = 1;
    }
  }

  function pulseAlpha(now: number, strong: boolean): number {
    const u = (now % 1000) / 1000;
    const tri = u < 0.5 ? u * 2 : 2 - u * 2;
    return strong ? 0.6 + 0.4 * tri : 0.85 + 0.15 * tri;
  }

  // -- the frame ---------------------------------------------------------------

  function draw(scene: Scene, now: number): void {
    if (destroyed) return;
    if (frameNo++ % 30 === 0) syncSize();
    const dt = Math.min(100, Math.max(0, now - lastNow));
    lastNow = now;

    // camera
    const targetX = scene.cam.x;
    const targetY = scene.cam.y;
    if (!camInit || !scene.following || Math.hypot(targetX - camX, targetY - camY) > 8) {
      camX = targetX;
      camY = targetY;
      camInit = true;
    } else {
      const k = 1 - Math.exp(-dt / 70);
      camX += (targetX - camX) * k;
      camY += (targetY - camY) * k;
    }
    const cxCss = insets.left + (cssW - insets.left - insets.right) / 2;
    const cyCss = insets.top + (cssH - insets.top - insets.bottom) / 2;
    tx = Math.round(cxCss * dpr - camX * ppu);
    ty = Math.round(cyCss * dpr - camY * ppu);
    camera.x = camX;
    camera.y = camY;
    camera.cx = cxCss;
    camera.cy = cyCss;

    const l = -tx / ppu - 1;
    const t = -ty / ppu - 1;
    const r = (W - tx) / ppu + 1;
    const b = (H - ty) / ppu + 1;

    // 1. felt
    ctx.globalAlpha = 1;
    drawFelt();

    // 2. board tiles
    const k = Math.min(ppu, TILE_MAX_K);
    if (Math.abs(k - tileK) > 0.01) {
      tileK = k;
      tiles.clear();
      tileRasters.clear();
      surface = null;
    }
    const frame = frameNo;
    const ix0 = Math.max(0, Math.floor(l / TILE_SIZE));
    const iy0 = Math.max(0, Math.floor(t / TILE_SIZE));
    const ix1 = Math.floor(Math.min(r, scene.map?.width ?? map.width + 2) / TILE_SIZE);
    const iy1 = Math.floor(Math.min(b, scene.map?.height ?? map.height + 2) / TILE_SIZE);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const tile = getTile(ix, iy, frame);
        if (!tile) continue;
        ctx.setTransform(ppu, 0, 0, ppu, tx, ty);
        ctx.drawImage(tile.c, ix * TILE_SIZE, iy * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      }
    }
    base();

    // 3. loot, 4. tokens, 5. bullets, 6. effects
    drawLoot(scene, l, t, r, b);
    const tokens = scene.tokens;
    const poses = scene.fx.poses;
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i] as SceneToken;
      if (tk.x < l - 2 || tk.x > r + 2 || tk.y < t - 2 || tk.y > b + 2) continue;
      const p = poses[tk.seat];
      if (p && !tk.alive) drawDeadToken(tk, p);
    }
    base();
    drawEffects(scene);
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i] as SceneToken;
      if (!tk.alive || tk.x < l - 2 || tk.x > r + 2 || tk.y < t - 2 || tk.y > b + 2) continue;
      const p = poses[tk.seat];
      if (p) drawToken(tk, p);
    }
    base();
    drawBullets(scene);
    base();
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i] as SceneToken;
      if (!tk.alive || tk.self || tk.x < l - 2 || tk.x > r + 2 || tk.y < t - 2 || tk.y > b + 2)
        continue;
      drawLabel(tk, tk.maxHp);
    }

    // 7. fog, rings, lid
    drawFog(scene, l, t, r, b);
    drawRings(scene, l, t, r, b);
    drawLid(scene, now, l, t, r, b);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawLabel(tk: SceneToken, maxHp: number): void {
    label(tk.name, tk.x, tk.y - 0.95, tk.bot);
    // health bar under the token
    base();
    const w = 1.0;
    const h = 0.12;
    const x = tk.x - w / 2;
    const y = tk.y + 0.78;
    ctx.fillStyle = "rgba(28,23,21,0.7)";
    ctx.fillRect(x - 0.04, y - 0.04, w + 0.08, h + 0.08);
    const f = Math.max(0, Math.min(1, tk.hp / Math.max(1, maxHp)));
    ctx.fillStyle = f > 0.5 ? "#6fd16f" : f > 0.25 ? "#e0ab45" : "#d8483a";
    ctx.fillRect(x, y, w * f, h);
  }

  function drawFelt(): void {
    if (!felt) {
      const src = sprites["board-felt"];
      feltPx = Math.max(2, Math.round(FELT_PERIOD * ppu));
      if (ready(src)) {
        const c = makeCanvas(feltPx, feltPx);
        const g = c.getContext("2d");
        if (g) {
          g.drawImage(src, 0, 0, feltPx, feltPx);
          felt = ctx.createPattern(c, "repeat");
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!felt) {
      ctx.fillStyle = "#1f6b4a";
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const ox = ((tx % feltPx) + feltPx) % feltPx;
    const oy = ((ty % feltPx) + feltPx) % feltPx;
    ctx.setTransform(1, 0, 0, 1, ox, oy);
    ctx.fillStyle = felt;
    ctx.fillRect(-feltPx, -feltPx, W + feltPx * 2, H + feltPx * 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  syncSize();
  // Until the first frame arrives (a reload, a slow host) show felt, not a black box.
  ctx.fillStyle = "#1f6b4a";
  ctx.fillRect(0, 0, W, H);

  return {
    resize: syncSize,
    draw,
    setInsets(i) {
      insets = i;
    },
    screenToWorld(px, py) {
      return {
        x: camera.x + (px - camera.cx) / camera.scale,
        y: camera.y + (py - camera.cy) / camera.scale,
      };
    },
    worldToScreen(x, y) {
      return {
        x: camera.cx + (x - camera.x) * camera.scale,
        y: camera.cy + (y - camera.y) * camera.scale,
      };
    },
    camera,
    destroy() {
      destroyed = true;
      rasters.clear();
      tileRasters.clear();
      tiles.clear();
      felt = null;
      surface = null;
      cardRaster = null;
      cardImg = null;
    },
  };
}
