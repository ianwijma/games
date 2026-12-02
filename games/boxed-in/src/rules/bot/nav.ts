/**
 * Bot navigation: walking around walls. Pure and deterministic; the only state is a cache of derived
 * data per map id (walkability grid, wall buckets, recent routes).
 *
 * - Straight line free for a token-wide body: steer straight (the common case, no search).
 * - Otherwise A* on a 1-unit grid (8-connected, no corner cutting), then steer at the farthest of the
 *   next few path cells that is directly reachable ("string pulling" over a short window).
 * - Routes are cached per goal cell and shared: a bot that stands on a cached route's cell for the
 *   same goal just continues along it, so many bots re-asking every few ticks do not re-run A*.
 */
import type { MapData } from "../map";
import { RULES } from "../weapons";
import { isFree, resolveCircle } from "../world";

/** Grid cell size in units. */
const CELL = 1;
/** A cell is walkable when its centre is this far from every wall face and the outline. */
const CELL_CLEAR = 0.45;
/** Segments are tested against walls grown by this: just under the token radius (sliding is fine). */
const BODY = RULES.tokenRadius - 0.01;
/** Cells whose centre is nearer than this to the outline (or outside) never allow shortcuts. */
const EDGE_ZONE = 1.5;
/** Distance between samples along a straight check. */
const SAMPLE = 0.5;
/** Wall bucket size, and how far walls reach into neighbouring buckets (>= BODY + SAMPLE + slack). */
const BUCKET = 8;
const BUCKET_REACH = 1.0;
/** How many path cells ahead a bot may cut across to. */
const WINDOW = 16;
/** Goals remembered, and routes remembered per goal. */
const MAX_GOALS = 64;
const MAX_ROUTES = 4;
const SQRT2 = Math.SQRT2;

interface Route {
  cells: Int32Array;
  /** Walking distance from the first cell to each cell. */
  cum: Float32Array;
}

interface Grid {
  nx: number;
  ny: number;
  /** 1 when a token can stand at the cell centre. */
  walk: Uint8Array;
  /** 1 when the centre is outside or close to the outline. */
  edge: Uint8Array;
  /** Connected component of walkable cells, 0 for blocked. */
  comp: Int32Array;
  /** Walls grown by BODY: flat x0, y0, x1, y1. */
  box: Float64Array;
  bnx: number;
  bny: number;
  buckets: Int32Array[];
  wallStamp: Uint32Array;
  wallGen: number;
  // A* scratch, reused between calls.
  gs: Float32Array;
  parent: Int32Array;
  open: Uint32Array;
  closed: Uint32Array;
  gen: number;
  heapK: number[];
  heapN: number[];
  routes: Map<number, Route[]>;
}

const grids = new Map<string, { map: MapData; grid: Grid }>();

function gridFor(map: MapData): Grid {
  const hit = grids.get(map.id);
  if (hit && hit.map === map) return hit.grid;
  const grid = buildGrid(map);
  grids.set(map.id, { map, grid });
  return grid;
}

function pointInPoly(poly: readonly [number, number][], x: number, y: number): boolean {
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

function outlineDistance(poly: readonly [number, number][], x: number, y: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j] as [number, number];
    const b = poly[i] as [number, number];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const l2 = ex * ex + ey * ey;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / l2));
    const d = Math.hypot(x - (a[0] + ex * t), y - (a[1] + ey * t));
    if (d < best) best = d;
  }
  return best;
}

function buildGrid(map: MapData): Grid {
  const nx = Math.ceil(map.width / CELL);
  const ny = Math.ceil(map.height / CELL);
  const total = nx * ny;
  const walk = new Uint8Array(total);
  const edge = new Uint8Array(total);
  const poly = map.outline;
  // Outline: only cells near the bounding box edge of the outline need the distance computed, but
  // the outline is odd, so do it for every cell once. Cheap enough (once per map).
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const cx = (i + 0.5) * CELL;
      const cy = (j + 0.5) * CELL;
      const c = j * nx + i;
      if (!pointInPoly(poly, cx, cy)) {
        edge[c] = 1;
        continue;
      }
      const d = outlineDistance(poly, cx, cy);
      if (d < EDGE_ZONE) edge[c] = 1;
      if (d >= CELL_CLEAR) walk[c] = 1;
    }
  }
  for (const w of map.walls) {
    const i0 = Math.max(0, Math.floor(w.x - CELL_CLEAR));
    const i1 = Math.min(nx - 1, Math.floor(w.x + w.w + CELL_CLEAR));
    const j0 = Math.max(0, Math.floor(w.y - CELL_CLEAR));
    const j1 = Math.min(ny - 1, Math.floor(w.y + w.h + CELL_CLEAR));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const cx = (i + 0.5) * CELL;
        const cy = (j + 0.5) * CELL;
        const dx = Math.max(w.x - cx, 0, cx - (w.x + w.w));
        const dy = Math.max(w.y - cy, 0, cy - (w.y + w.h));
        if (dx * dx + dy * dy < CELL_CLEAR * CELL_CLEAR) walk[j * nx + i] = 0;
      }
    }
  }

  const box = new Float64Array(map.walls.length * 4);
  const bnx = Math.ceil(map.width / BUCKET);
  const bny = Math.ceil(map.height / BUCKET);
  const lists: number[][] = Array.from({ length: bnx * bny }, () => []);
  map.walls.forEach((w, k) => {
    box[k * 4] = w.x - BODY;
    box[k * 4 + 1] = w.y - BODY;
    box[k * 4 + 2] = w.x + w.w + BODY;
    box[k * 4 + 3] = w.y + w.h + BODY;
    const b0 = Math.max(0, Math.floor((w.x - BUCKET_REACH) / BUCKET));
    const b1 = Math.min(bnx - 1, Math.floor((w.x + w.w + BUCKET_REACH) / BUCKET));
    const c0 = Math.max(0, Math.floor((w.y - BUCKET_REACH) / BUCKET));
    const c1 = Math.min(bny - 1, Math.floor((w.y + w.h + BUCKET_REACH) / BUCKET));
    for (let cj = c0; cj <= c1; cj++) {
      for (let bi = b0; bi <= b1; bi++) (lists[cj * bnx + bi] as number[]).push(k);
    }
  });

  const comp = new Int32Array(total);
  const grid: Grid = {
    nx,
    ny,
    walk,
    edge,
    comp,
    box,
    bnx,
    bny,
    buckets: lists.map((l) => Int32Array.from(l)),
    wallStamp: new Uint32Array(map.walls.length),
    wallGen: 0,
    gs: new Float32Array(total),
    parent: new Int32Array(total),
    open: new Uint32Array(total),
    closed: new Uint32Array(total),
    gen: 0,
    heapK: [],
    heapN: [],
    routes: new Map(),
  };
  labelComponents(grid);
  return grid;
}

/** Labels connected walkable cells (8-connected, no corner cutting) so unreachable goals are cheap. */
function labelComponents(g: Grid): void {
  const { nx, ny, walk, comp } = g;
  const stack: number[] = [];
  let label = 0;
  for (let s = 0; s < walk.length; s++) {
    if (!walk[s] || comp[s]) continue;
    label++;
    comp[s] = label;
    stack.push(s);
    while (stack.length > 0) {
      const c = stack.pop() as number;
      const i = c % nx;
      const j = (c - i) / nx;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          const a = i + di;
          const b = j + dj;
          if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
          const n = b * nx + a;
          if (!walk[n] || comp[n]) continue;
          if (di !== 0 && dj !== 0 && (!walk[j * nx + a] || !walk[b * nx + i])) continue;
          comp[n] = label;
          stack.push(n);
        }
      }
    }
  }
}

function cellAt(g: Grid, x: number, y: number): number {
  const i = Math.floor(x / CELL);
  const j = Math.floor(y / CELL);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return -1;
  return j * g.nx + i;
}

/** Nearest walkable cell to (x, y) by centre distance, or -1. */
function nearestCell(g: Grid, x: number, y: number): number {
  const ci = Math.min(g.nx - 1, Math.max(0, Math.floor(x / CELL)));
  const cj = Math.min(g.ny - 1, Math.max(0, Math.floor(y / CELL)));
  let best = -1;
  let bestD = Number.POSITIVE_INFINITY;
  const maxR = 60;
  for (let r = 0; r <= maxR; r++) {
    if (best >= 0 && (r - 1) * CELL > bestD) break;
    for (let j = cj - r; j <= cj + r; j++) {
      if (j < 0 || j >= g.ny) continue;
      const full = j === cj - r || j === cj + r;
      for (let i = ci - r; i <= ci + r; i += full ? 1 : 2 * r || 1) {
        if (i < 0 || i >= g.nx) continue;
        const c = j * g.nx + i;
        if (!g.walk[c]) continue;
        const d = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
    }
  }
  return best;
}

/** True when a body at the point overlaps no wall. */
function pointClear(g: Grid, x: number, y: number): boolean {
  const bi = Math.floor(x / BUCKET);
  const bj = Math.floor(y / BUCKET);
  if (bi < 0 || bj < 0 || bi >= g.bnx || bj >= g.bny) return false;
  const list = g.buckets[bj * g.bnx + bi] as Int32Array;
  for (let k = 0; k < list.length; k++) {
    const o = (list[k] as number) * 4;
    if (
      x > (g.box[o] as number) &&
      x < (g.box[o + 2] as number) &&
      y > (g.box[o + 1] as number) &&
      y < (g.box[o + 3] as number)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Whether a token-wide body can walk the segment: no wall within the body radius and no cell near
 * the outline on the way. Conservative: a `false` may still be walkable, a `true` is safe.
 */
function clear(g: Grid, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / SAMPLE));
  const gen = ++g.wallGen;
  for (let s = 0; s <= n; s++) {
    const px = x0 + (dx * s) / n;
    const py = y0 + (dy * s) / n;
    const i = Math.floor(px / CELL);
    const j = Math.floor(py / CELL);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return false;
    if (g.edge[j * g.nx + i]) return false;
    const list = g.buckets[Math.floor(py / BUCKET) * g.bnx + Math.floor(px / BUCKET)] as Int32Array;
    for (let k = 0; k < list.length; k++) {
      const w = list[k] as number;
      if (g.wallStamp[w] === gen) continue;
      g.wallStamp[w] = gen;
      const o = w * 4;
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (let axis = 0; axis < 2; axis++) {
        const p = axis === 0 ? x0 : y0;
        const d = axis === 0 ? dx : dy;
        const lo = g.box[o + axis] as number;
        const hi = g.box[o + 2 + axis] as number;
        if (Math.abs(d) < 1e-12) {
          if (p <= lo || p >= hi) {
            hit = false;
            break;
          }
        } else {
          let ta = (lo - p) / d;
          let tb = (hi - p) / d;
          if (ta > tb) {
            const sw = ta;
            ta = tb;
            tb = sw;
          }
          if (ta > t0) t0 = ta;
          if (tb < t1) t1 = tb;
          if (t0 >= t1) {
            hit = false;
            break;
          }
        }
      }
      if (hit) return false;
    }
  }
  return true;
}

// -- A* ------------------------------------------------------------------------

function push(g: Grid, k: number, n: number): void {
  const hk = g.heapK;
  const hn = g.heapN;
  let i = hk.length;
  hk.push(k);
  hn.push(n);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if ((hk[p] as number) <= k) break;
    hk[i] = hk[p] as number;
    hn[i] = hn[p] as number;
    i = p;
  }
  hk[i] = k;
  hn[i] = n;
}

function pop(g: Grid): number {
  const hk = g.heapK;
  const hn = g.heapN;
  const top = hn[0] as number;
  const lk = hk.pop() as number;
  const ln = hn.pop() as number;
  const size = hk.length;
  if (size > 0) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= size) break;
      if (c + 1 < size && (hk[c + 1] as number) < (hk[c] as number)) c++;
      if ((hk[c] as number) >= lk) break;
      hk[i] = hk[c] as number;
      hn[i] = hn[c] as number;
      i = c;
    }
    hk[i] = lk;
    hn[i] = ln;
  }
  return top;
}

function astar(g: Grid, start: number, goal: number): Route | null {
  const { nx, ny, walk, gs, parent, open, closed } = g;
  const gen = ++g.gen;
  g.heapK.length = 0;
  g.heapN.length = 0;
  const gi = goal % nx;
  const gj = (goal - gi) / nx;
  const h = (i: number, j: number) => {
    const dx = Math.abs(i - gi);
    const dy = Math.abs(j - gj);
    return (dx + dy + (SQRT2 - 2) * Math.min(dx, dy)) * 1.001;
  };
  gs[start] = 0;
  parent[start] = -1;
  open[start] = gen;
  push(g, 0, start);
  let found = false;
  while (g.heapN.length > 0) {
    const c = pop(g);
    if (closed[c] === gen) continue;
    closed[c] = gen;
    if (c === goal) {
      found = true;
      break;
    }
    const i = c % nx;
    const j = (c - i) / nx;
    const base = gs[c] as number;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (di === 0 && dj === 0) continue;
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const nb = b * nx + a;
        if (!walk[nb] || closed[nb] === gen) continue;
        const diag = di !== 0 && dj !== 0;
        if (diag && (!walk[j * nx + a] || !walk[b * nx + i])) continue;
        const ng = base + (diag ? SQRT2 : 1);
        if (open[nb] !== gen || ng < (gs[nb] as number)) {
          open[nb] = gen;
          gs[nb] = ng;
          parent[nb] = c;
          push(g, ng + h(a, b), nb);
        }
      }
    }
  }
  if (!found) return null;
  let count = 0;
  for (let c = goal; c !== -1; c = parent[c] as number) count++;
  const cells = new Int32Array(count);
  const cum = new Float32Array(count);
  let k = count - 1;
  for (let c = goal; c !== -1; c = parent[c] as number) cells[k--] = c;
  for (let q = 1; q < count; q++) {
    const a = cells[q - 1] as number;
    const b = cells[q] as number;
    const diag = a % nx !== b % nx && Math.floor(a / nx) !== Math.floor(b / nx);
    cum[q] = (cum[q - 1] as number) + (diag ? SQRT2 : 1);
  }
  return { cells, cum };
}

/** A route from `start` to `goal` (cached) and where `start` lies on it. */
function routeFor(g: Grid, start: number, goal: number): { route: Route; idx: number } | null {
  const list = g.routes.get(goal);
  if (list) {
    for (const route of list) {
      const idx = route.cells.indexOf(start);
      if (idx >= 0) {
        // Most recently used goal moves to the end.
        g.routes.delete(goal);
        g.routes.set(goal, list);
        return { route, idx };
      }
    }
  }
  const route = astar(g, start, goal);
  if (!route) return null;
  const fresh = list ?? [];
  fresh.push(route);
  if (fresh.length > MAX_ROUTES) fresh.shift();
  g.routes.delete(goal);
  g.routes.set(goal, fresh);
  if (g.routes.size > MAX_GOALS) g.routes.delete(g.routes.keys().next().value as number);
  return { route, idx: 0 };
}

function centre(g: Grid, c: number, out: [number, number]): void {
  const i = c % g.nx;
  out[0] = (i + 0.5) * CELL;
  out[1] = ((c - i) / g.nx + 0.5) * CELL;
}

// -- public API ------------------------------------------------------------------

/**
 * Forgets the shared routes (the grids stay). Steering reuses a route another bot asked for, so a
 * warm cache can steer a hair differently from a cold one: tests that compare two runs start cold.
 */
export function clearRoutes(): void {
  for (const { grid } of grids.values()) grid.routes.clear();
}

/**
 * Nearest walkable point to (x, y), for goals that land inside a wall. A point that is already
 * walkable is returned unchanged.
 */
export function nearestWalkable(map: MapData, x: number, y: number): [number, number] {
  const [rx, ry] = resolveCircle(map, x, y);
  if (isFree(map, rx, ry)) return [rx, ry];
  const g = gridFor(map);
  const c = nearestCell(g, x, y);
  if (c < 0) return [x, y];
  const p: [number, number] = [0, 0];
  centre(g, c, p);
  return p;
}

/** Resolves a goal to a walkable cell and the point to walk to. */
function resolveGoal(g: Grid, map: MapData, gx: number, gy: number) {
  const c = cellAt(g, gx, gy);
  if (c >= 0 && g.walk[c] && pointClear(g, gx, gy)) return { cell: c, x: gx, y: gy };
  const [ex, ey] = nearestWalkable(map, gx, gy);
  const cell = nearestCell(g, ex, ey);
  if (cell < 0) return null;
  return { cell, x: ex, y: ey };
}

/**
 * Unit-length (or zero) move vector to walk from (x, y) towards (gx, gy) around walls. `[0, 0]` when
 * arrived (within `arrive`) or when no route exists. A goal inside a wall is moved to the nearest
 * walkable point first.
 */
export function steer(
  map: MapData,
  x: number,
  y: number,
  gx: number,
  gy: number,
  arrive = 0.6,
): [number, number] {
  const d = Math.hypot(gx - x, gy - y);
  if (d <= arrive) return [0, 0];
  const g = gridFor(map);
  if (clear(g, x, y, gx, gy)) return [(gx - x) / d, (gy - y) / d];

  const goal = resolveGoal(g, map, gx, gy);
  if (!goal) return [0, 0];
  const ed = Math.hypot(goal.x - x, goal.y - y);
  if (ed <= arrive) return [0, 0];
  if (goal.x !== gx || goal.y !== gy) {
    if (clear(g, x, y, goal.x, goal.y)) return [(goal.x - x) / ed, (goal.y - y) / ed];
  }
  const start = startCell(g, x, y);
  if (start < 0 || g.comp[start] !== g.comp[goal.cell]) return [0, 0];
  const found = routeFor(g, start, goal.cell);
  if (!found) return [0, 0];
  const { cells } = found.route;
  const n = cells.length;
  const p: [number, number] = [0, 0];
  let i = Math.min(n, found.idx + WINDOW);
  for (; i > found.idx + 1; i--) {
    if (i === n) {
      p[0] = goal.x;
      p[1] = goal.y;
    } else centre(g, cells[i] as number, p);
    if (clear(g, x, y, p[0], p[1])) break;
  }
  for (;;) {
    if (i >= n) {
      p[0] = goal.x;
      p[1] = goal.y;
    } else centre(g, cells[i] as number, p);
    const td = Math.hypot(p[0] - x, p[1] - y);
    // Standing on the chosen cell centre: aim at the next one.
    if (td < 0.05 && i < n) {
      i++;
      continue;
    }
    if (td < 1e-6) return [0, 0];
    return [(p[0] - x) / td, (p[1] - y) / td];
  }
}

function startCell(g: Grid, x: number, y: number): number {
  const c = cellAt(g, x, y);
  if (c >= 0 && g.walk[c]) return c;
  return nearestCell(g, x, y);
}

/**
 * Walking distance in units along the route, `Infinity` when unreachable. An estimate: the straight
 * distance when the way is clear, else the length of the grid route plus the offsets to its ends.
 */
export function routeLength(map: MapData, x: number, y: number, gx: number, gy: number): number {
  const g = gridFor(map);
  const d = Math.hypot(gx - x, gy - y);
  if (clear(g, x, y, gx, gy)) return d;
  const goal = resolveGoal(g, map, gx, gy);
  if (!goal) return Number.POSITIVE_INFINITY;
  const start = startCell(g, x, y);
  if (start < 0 || g.comp[start] !== g.comp[goal.cell]) return Number.POSITIVE_INFINITY;
  const found = routeFor(g, start, goal.cell);
  if (!found) return Number.POSITIVE_INFINITY;
  const { cells, cum } = found.route;
  const last = cells.length - 1;
  const p: [number, number] = [0, 0];
  centre(g, cells[found.idx] as number, p);
  const head = Math.hypot(p[0] - x, p[1] - y);
  centre(g, cells[last] as number, p);
  const tail = Math.hypot(p[0] - gx, p[1] - gy);
  return head + ((cum[last] as number) - (cum[found.idx] as number)) + tail;
}
