/**
 * Geometry and state helpers shared by the other rule modules: the map of a state, circle against
 * wall and outline, swept segment tests, finding a free spot.
 */
import { board } from "./board";
import type { MapData, Rect } from "./map";
import { testMap } from "./map";
import type { Player, State } from "./types";
import { RULES } from "./weapons";

const R = RULES.tokenRadius;

export function mapById(id: State["map"]): MapData {
  return id === "board" ? board : testMap;
}

export function mapOf(state: Pick<State, "map">): MapData {
  return mapById(state.map);
}

/** Seat to player; the seat is always valid inside the rules. */
export function pl(state: State, seat: number): Player {
  const p = state.players[seat];
  if (!p) throw new Error(`no seat ${seat}`);
  return p;
}

/** Round to 1/1000: short in JSON, and what the simulation continues from. */
export function q3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
/** Round to 1/10000. */
export function q4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

export function wrapAngle(a: number): number {
  const t = Math.PI * 2;
  let r = (a + Math.PI) % t;
  if (r < 0) r += t;
  return r - Math.PI;
}

// -- polygon -----------------------------------------------------------------

export function pointInPolygon(poly: readonly [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as [number, number];
    const b = poly[j] as [number, number];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function closestOnSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  x: number,
  y: number,
): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
  return [ax + dx * t, ay + dy * t];
}

// -- circle against walls and outline ----------------------------------------

/** Pushes a circle out of walls and back inside the outline. A few passes settle corners. */
export function resolveCircle(
  map: MapData,
  x0: number,
  y0: number,
  r: number = R,
): [number, number] {
  let x = x0;
  let y = y0;
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const w of map.walls) {
      const cx = Math.max(w.x, Math.min(x, w.x + w.w));
      const cy = Math.max(w.y, Math.min(y, w.y + w.h));
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      moved = true;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        x = cx + (dx / d) * r;
        y = cy + (dy / d) * r;
      } else {
        // Centre inside the rectangle: leave by the nearest side.
        const left = x - w.x;
        const right = w.x + w.w - x;
        const top = y - w.y;
        const bottom = w.y + w.h - y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) x = w.x - r;
        else if (m === right) x = w.x + w.w + r;
        else if (m === top) y = w.y - r;
        else y = w.y + w.h + r;
      }
    }
    const o = map.outline;
    const inside = pointInPolygon(o, x, y);
    let best = Number.POSITIVE_INFINITY;
    let bx = 0;
    let by = 0;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
      const a = o[j] as [number, number];
      const b = o[i] as [number, number];
      const [px, py] = closestOnSegment(a[0], a[1], b[0], b[1], x, y);
      const d = Math.hypot(x - px, y - py);
      if (d < best) {
        best = d;
        bx = px;
        by = py;
      }
    }
    if (!inside || best < r) {
      moved = true;
      if (best > 1e-9) {
        const ux = (bx - x) / best;
        const uy = (by - y) / best;
        if (inside) {
          // Too close to an edge: step back from it.
          x = bx - ux * r;
          y = by - uy * r;
        } else {
          x = bx + ux * r;
          y = by + uy * r;
        }
      } else {
        // On the edge: head for the middle of the board.
        const ux = map.width / 2 - x;
        const uy = map.height / 2 - y;
        const d = Math.hypot(ux, uy) || 1;
        x += (ux / d) * r;
        y += (uy / d) * r;
      }
    }
    if (!moved) break;
  }
  return [x, y];
}

export function isFree(map: MapData, x: number, y: number, r: number = R): boolean {
  if (!pointInPolygon(map.outline, x, y)) return false;
  const [rx, ry] = resolveCircle(map, x, y, r - 0.001);
  return Math.abs(rx - x) < 1e-6 && Math.abs(ry - y) < 1e-6;
}

/**
 * The nearest free spot to `(x, y)` (an expanding ring search), not on top of another landed token.
 * Deterministic. Falls back to the first loot spot.
 */
export function freeSpot(state: State, x: number, y: number, seat: number): [number, number] {
  const map = mapOf(state);
  const crowded = (px: number, py: number) =>
    state.players.some(
      (o, i) => i !== seat && o.alive && !o.gliding && Math.hypot(o.x - px, o.y - py) < 2 * R - 0.1,
    );
  const [sx, sy] = resolveCircle(map, x, y);
  if (isFree(map, sx, sy) && !crowded(sx, sy)) return [q3(sx), q3(sy)];
  for (let ring = 1; ring <= 80; ring++) {
    const rad = ring * 0.5;
    const steps = Math.max(8, Math.ceil(ring * 6));
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const px = sx + Math.cos(a) * rad;
      const py = sy + Math.sin(a) * rad;
      if (isFree(map, px, py) && !crowded(px, py)) return [q3(px), q3(py)];
    }
  }
  const spot = map.lootSpots[0] ?? { x: map.width / 2, y: map.height / 2 };
  return [spot.x, spot.y];
}

// -- swept tests -------------------------------------------------------------

/** Parameter t (0..1) where the segment first enters the rectangle, or null. */
export function segmentRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: Rect,
): number | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let tMin = 0;
  let tMax = 1;
  for (const [p, d, lo, hi] of [
    [x0, dx, w.x, w.x + w.w],
    [y0, dy, w.y, w.y + w.h],
  ] as const) {
    if (Math.abs(d) < 1e-12) {
      if (p < lo || p > hi) return null;
    } else {
      let t1 = (lo - p) / d;
      let t2 = (hi - p) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return tMin;
}

/** First wall the segment touches: its parameter, or null. */
export function segmentWallHit(
  map: MapData,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number | null {
  let best: number | null = null;
  for (const w of map.walls) {
    const t = segmentRect(x0, y0, x1, y1, w);
    if (t !== null && (best === null || t < best)) best = t;
  }
  return best;
}

/** Parameter t (0..1) where the segment first touches a circle, or null. A start inside gives 0. */
export function segmentCircleHit(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  r: number,
): number | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const fx = x0 - cx;
  const fy = y0 - cy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) return null;
  const b = fx * dx + fy * dy;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : null;
}
