/**
 * Step 4b: hills. Every island has none, one hill, a wedge of hills at one edge, or hills over a big
 * part of it. They rise gently and stay away from downtown, the port, rivers, bridges and airports,
 * so all of that lies on flat ground. The heights are kept in one grid for the whole map.
 */
import type { Plan, Warp } from "./islands";
import { edgeOf } from "./mainroads";
import { atan2, clamp, cos, noise, Rng, sin, TAU, turn } from "./num";
import { numberOf, type Settings } from "./settings";
import type { Terrain } from "./types";

/** The hills of one island, on the map before it is bent. */
export interface Hill {
  level: string;
  x: number;
  y: number;
  /** How far they reach along the coast and inland, and how high the top is. */
  along: number;
  deep: number;
  high: number;
  /** The direction from the centre of the island. */
  angle: number;
  /** The highest spot on the finished map, filled in with the grid. */
  peak: [x: number, y: number, high: number];
}

/** Per level: how far the hills reach, as a part of the island, and how high they are. */
const LEVELS: Record<string, { along: number; deep: number; high: number }> = {
  "one-hill": { along: 0.36, deep: 0.34, high: 1 },
  wedge: { along: 0.72, deep: 0.46, high: 1.25 },
  hilly: { along: 1.15, deep: 0.62, high: 1.6 },
};
/** How often each level comes up in a hundred: on the main island, and on the others. */
const OFTEN: [level: string, hub: number, other: number][] = [
  ["none", 15, 15],
  ["one-hill", 45, 35],
  ["wedge", 40, 30],
  ["hilly", 0, 20],
];

/** 0 below `lo`, 1 above `hi`, and a smooth step in between. */
const rise = (v: number, lo: number, hi: number): number => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

function levelOf(settings: Settings, plan: Plan, rng: Rng): string {
  const chosen = String(settings.hilliness);
  if (chosen !== "mixed") return chosen;
  let roll = rng.next() * 100;
  for (const [level, hub, other] of OFTEN) {
    roll -= plan.index === 0 ? hub : other;
    if (roll < 0) return level;
  }
  return "none";
}

/** How much room there is for a hill at a spot: 1 is all of it, 0 where the ground must be flat. */
function roomOn(settings: Settings, plan: Plan): (x: number, y: number) => number {
  const edge = edgeOf(plan);
  // Downtown reaches as far as its share of the way to the coast, plus a part of a big block.
  const cbd = Math.sqrt(numberOf(settings, "downtown-share") / 100);
  const more = Math.min(numberOf(settings, "big-block-size") * 0.4, plan.mean * 0.16);
  const fade = clamp(plan.mean * 0.17, 90, 400);
  const { airport, far } = plan;
  // The ferry quarter of the rich island: the casino, the hotel and the shops there need a floor.
  const inwards = far ? edge(far.dock) - 90 : 0;
  const quarter: [number, number] | null = far?.parts.includes("mansions")
    ? [plan.x + cos(far.dock) * inwards, plan.y + sin(far.dock) * inwards]
    : null;
  return (x, y) => {
    const [dx, dy] = [x - plan.x, y - plan.y];
    const r = Math.sqrt(dx * dx + dy * dy);
    const angle = atan2(dy, dx);
    const coast = edge(angle);
    const core = Math.max(cbd * coast, plan.roads.loop, 160) + more;
    let room = rise(coast - r, 45, 45 + fade) * rise(r, core, core + fade);
    for (const t of plan.towns) {
      const [ex, ey] = [x - t.x, y - t.y];
      const flat = t.r * 0.7 + more;
      room *= rise(Math.sqrt(ex * ex + ey * ey), flat, flat + fade);
    }
    if (room === 0) return 0;
    if (quarter) {
      const [ex, ey] = [x - quarter[0], y - quarter[1]];
      room *= rise(Math.sqrt(ex * ex + ey * ey), 245, 245 + fade);
    }
    if (airport) {
      const [ex, ey] = [x - airport.x, y - airport.y];
      const u = Math.abs(ex * airport.ux + ey * airport.uy) - airport.half;
      const v = ey * airport.ux - ex * airport.uy - airport.deep;
      const [a, b] = [Math.max(0, u), Math.max(0, v)];
      room *= rise(Math.sqrt(a * a + b * b), 50, 50 + fade);
    }
    for (const route of plan.routes) {
      let near = Infinity;
      for (let i = route.wet; i < route.x.length; i++) {
        const [ex, ey] = [(route.x[i] as number) - x, (route.y[i] as number) - y];
        near = Math.min(near, ex * ex + ey * ey);
      }
      const reach = Math.max(...route.reach) + 45;
      room *= rise(Math.sqrt(near), reach, reach + fade * 0.8);
    }
    return room;
  };
}

/** How much of the hill is left this far from its middle, 0 to 1. */
function shapeAt(hill: Hill, x: number, y: number): number {
  const [dx, dy] = [x - hill.x, y - hill.y];
  const [c, s] = [cos(hill.angle), sin(hill.angle)];
  const [inland, along] = [(dx * c + dy * s) / hill.deep, (dy * c - dx * s) / hill.along];
  return 1 - rise(Math.sqrt(inland * inland + along * along), 0.1, 1);
}

/** Finds a place for the hills of an island. Null: it stays flat. */
export function planHill(settings: Settings, plan: Plan, seed: number): Hill | null {
  const top = numberOf(settings, "hill-height");
  if ((plan.theme >= 0 && !plan.far) || top <= 0) return null;
  // The prison needs a floor.
  if (plan.far?.parts.includes("prison")) return null;
  const rng = new Rng(seed, 80, plan.index);
  const level =
    plan.far && settings.hilliness !== "none" ? "one-hill" : levelOf(settings, plan, rng);
  const size = LEVELS[level];
  if (!size) return null;
  const room = roomOn(settings, plan);
  const edge = edgeOf(plan);
  for (const part of [1, 0.8, 0.62]) {
    let best: Hill | null = null;
    let most = 0;
    for (let k = 0; k < 32; k++) {
      const angle = (k / 32) * TAU;
      for (const far of [0.62, 0.72, 0.8]) {
        const r = edge(angle) * far;
        const hill: Hill = {
          level,
          x: plan.x + cos(angle) * r,
          y: plan.y + sin(angle) * r,
          along: plan.mean * size.along * part,
          deep: plan.mean * size.deep * part,
          // Out at sea a hill may be high for the size of its island: it is what you see of it first.
          high: top * size.high * clamp(plan.mean / 1700, plan.far ? 0.6 : 0.35, 1.3),
          angle,
          peak: [0, 0, 0],
        };
        // Tried on a few spots spread over the hill.
        let sum = 0;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          const d = i % 3 === 0 ? 0.15 : i % 3 === 1 ? 0.4 : 0.62;
          const [u, v] = [cos(a) * d * hill.deep, sin(a) * d * hill.along];
          const [c, s] = [cos(angle), sin(angle)];
          sum += room(hill.x + u * c - v * s, hill.y + u * s + v * c) / 12;
        }
        sum -= turn(angle, plan.hills) * 0.11 + rng.range(0, 0.06);
        if (sum <= most) continue;
        most = sum;
        best = hill;
      }
    }
    // Squeezed between a river and the coast it would only be a bump: then a smaller one.
    if (best && most > 0.34) return best;
  }
  return null;
}

/** Roads wind more where it is steep. The rest of the map stays as it was. */
export function wind(settings: Settings, warp: Warp, plans: Plan[], seed: number): Warp {
  const hills = plans.flatMap(({ hill }) => (hill ? [hill] : []));
  const size = (numberOf(settings, "hill-road-bend") / 100) * 46;
  if (hills.length === 0 || size === 0) return warp;
  return (x, y) => {
    let [wx, wy] = warp(x, y);
    for (const hill of hills) {
      const reach = Math.max(hill.along, hill.deep);
      if (Math.abs(x - hill.x) > reach || Math.abs(y - hill.y) > reach) continue;
      const much = shapeAt(hill, x, y) * size;
      if (much === 0) continue;
      wx += noise(seed, 83, x, y, 330) * much;
      wy += noise(seed, 84, x, y, 330) * much;
    }
    return [wx, wy];
  };
}

const FLAT: Terrain = { x: 0, y: 0, cell: 1, wide: 0, high: 0, up: new Float32Array(0) };

/** The height of the ground. 0 is as high as downtown. */
export function heightAt(t: Terrain, x: number, y: number): number {
  const [gx, gy] = [(x - t.x) / t.cell, (y - t.y) / t.cell];
  if (!(gx >= 0 && gy >= 0 && gx < t.wide - 1 && gy < t.high - 1)) return 0;
  const [i, j] = [Math.floor(gx), Math.floor(gy)];
  const [fx, fy] = [gx - i, gy - j];
  const at = (a: number, b: number) => t.up[b * t.wide + a] as number;
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
  const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
  return top + (low - top) * fy;
}

/**
 * The heights of the whole map. `own`: those of the islands with a bridge alone, on the same grid. Those without a bridge only make that
 * grid bigger, so the hills of a city are the same with and without them, to the last number.
 */
export function makeTerrain(
  settings: Settings,
  plans: Plan[],
  warp: Warp,
  seed: number,
): { own: Terrain; whole: Terrain } {
  const of = (some: Plan[], on: Terrain) => raise(settings, some, warp, seed, on);
  const isFar = (p: Plan) => p.far !== undefined;
  const own = of(
    plans.filter((p) => !isFar(p)),
    FLAT,
  );
  const more = of(plans.filter(isFar), own);
  return { own, whole: joined(own, more) };
}

/** Two pieces on the same grid as one. They lie on other islands, so there is never something in both. */
function joined(a: Terrain, b: Terrain): Terrain {
  if (b.wide === 0) return a;
  if (a.wide === 0) return b;
  const { cell } = a;
  // Whole cells from the first corner of the one to that of the other.
  const [di, dj] = [Math.round((b.x - a.x) / cell), Math.round((b.y - a.y) / cell)];
  const [i0, j0] = [Math.min(0, di), Math.min(0, dj)];
  const wide = Math.max(a.wide, di + b.wide) - i0;
  const high = Math.max(a.high, dj + b.high) - j0;
  const up = new Float32Array(wide * high);
  for (const [t, i, j] of [
    [a, -i0, -j0],
    [b, di - i0, dj - j0],
  ] as const) {
    for (let row = 0; row < t.high; row++) {
      for (let k = 0; k < t.wide; k++) {
        const to = (row + j) * wide + k + i;
        up[to] = Math.max(up[to] as number, t.up[row * t.wide + k] as number);
      }
    }
  }
  return { x: a.x + i0 * cell, y: a.y + j0 * cell, cell, wide, high, up };
}

/** Works out the heights of some islands, and where each of them has its highest spot. `on`: the grid to lie on, when there is one. */
function raise(settings: Settings, plans: Plan[], warp: Warp, seed: number, on: Terrain): Terrain {
  const hilly = plans.filter((p) => p.hill);
  if (hilly.length === 0) return FLAT;
  // Only the part of the map with hills on it.
  const MARGIN = 260;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { hill } of hilly) {
    const { x, y, along, deep } = hill as Hill;
    const reach = Math.max(along, deep) + MARGIN;
    [x0, y0] = [Math.min(x0, x - reach), Math.min(y0, y - reach)];
    [x1, y1] = [Math.max(x1, x + reach), Math.max(y1, y + reach)];
  }
  // A phone draws from this grid too, so it never gets more than a thousand cells wide.
  const cell = on.wide > 0 ? on.cell : Math.max(24, Math.max(x1 - x0, y1 - y0) / 1000);
  if (on.wide > 0) {
    x0 = on.x + Math.floor((x0 - on.x) / cell) * cell;
    y0 = on.y + Math.floor((y0 - on.y) / cell) * cell;
  }
  const [wide, high] = [Math.ceil((x1 - x0) / cell) + 2, Math.ceil((y1 - y0) / cell) + 2];
  const up = new Float32Array(wide * high);
  for (const plan of hilly) {
    const hill = plan.hill as Hill;
    const room = roomOn(settings, plan);
    const reach = Math.max(hill.along, hill.deep) + MARGIN;
    const from = (v: number, start: number) => Math.max(1, Math.floor((v - reach - start) / cell));
    const to = (v: number, start: number, most: number) =>
      Math.min(most - 2, Math.ceil((v + reach - start) / cell));
    for (let j = from(hill.y, y0); j <= to(hill.y, y0, high); j++) {
      for (let i = from(hill.x, x0); i <= to(hill.x, x0, wide); i++) {
        const [wx, wy] = [x0 + i * cell, y0 + j * cell];
        // Back to the map before it was bent, step by step until it is close enough.
        let [px, py] = [wx, wy];
        for (let k = 0; k < 12; k++) {
          const [qx, qy] = warp(px, py);
          const [ex, ey] = [wx - qx, wy - qy];
          [px, py] = [px + ex, py + ey];
          if (ex * ex + ey * ey < 4) break;
        }
        const shape = shapeAt(hill, px, py);
        if (shape === 0) continue;
        const open = room(px, py);
        if (open === 0) continue;
        // Ridges and dips on top of the big shape.
        const ridge = 1 - Math.abs(noise(seed, 81, px, py, 620));
        const bumps = noise(seed, 82, px, py, 270);
        const h = hill.high * open * shape * (0.62 + 0.34 * ridge + 0.13 * bumps);
        const k = j * wide + i;
        if (h > (up[k] as number)) up[k] = h;
      }
    }
  }
  drivable(up, wide, (numberOf(settings, "hill-steepness") / 100) * cell);
  for (const plan of hilly) {
    const hill = plan.hill as Hill;
    const reach = Math.max(hill.along, hill.deep);
    const [i0, i1] = [hill.x - reach, hill.x + reach].map((x) => Math.floor((x - x0) / cell));
    const [j0, j1] = [hill.y - reach, hill.y + reach].map((y) => Math.floor((y - y0) / cell));
    for (let j = Math.max(0, j0 as number); j <= Math.min(high - 1, j1 as number); j++) {
      for (let i = Math.max(0, i0 as number); i <= Math.min(wide - 1, i1 as number); i++) {
        const h = up[j * wide + i] as number;
        if (h > hill.peak[2]) hill.peak = [x0 + i * cell, y0 + j * cell, h];
      }
    }
  }
  return { x: x0, y: y0, cell, wide, high, up };
}

/**
 * Lowers every spot that rises more than `step` above the one next to it, so each road can be
 * driven. Once from the top left and once back is enough. Then the creases are rubbed out.
 */
function drivable(up: Float32Array, wide: number, step: number) {
  const slant = step * Math.SQRT2;
  const n = up.length;
  const lower = (k: number, from: number, most: number) => {
    const h = (up[from] as number) + most;
    if ((up[k] as number) > h) up[k] = h;
  };
  for (let k = wide + 1; k < n; k++) {
    if (up[k] === 0) continue;
    lower(k, k - 1, step);
    lower(k, k - wide, step);
    lower(k, k - wide - 1, slant);
    lower(k, k - wide + 1, slant);
  }
  for (let k = n - wide - 2; k >= 0; k--) {
    if (up[k] === 0) continue;
    lower(k, k + 1, step);
    lower(k, k + wide, step);
    lower(k, k + wide + 1, slant);
    lower(k, k + wide - 1, slant);
  }
  const sharp = up.slice();
  for (let k = wide + 1; k < n - wide - 1; k++) {
    if (sharp[k] === 0) continue;
    const around =
      (sharp[k - 1] as number) +
      (sharp[k + 1] as number) +
      (sharp[k - wide] as number) +
      (sharp[k + wide] as number);
    up[k] = (sharp[k] as number) * 0.5 + around * 0.125;
  }
}
