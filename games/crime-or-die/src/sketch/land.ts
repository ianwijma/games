/** The terrain of a sketch: real heights, drawn hills, and which kind of nature lies where. */
import { clamp, noise, Rng } from "../map/num";
import { isWild, ZONES } from "../map/settings";
import type { Terrain } from "../map/terrain";
import { guessAt } from "./guess";
import type { Hill, Shape, Sketch } from "./sketch";

const GRASS = ZONES.indexOf("grassland");
/** At most this many points next to each other: it is one texture on a phone. */
const MOST = 384;

/** Visits every point of a grid that lies in a shape, row by row. */
function each(
  shape: Shape,
  grid: { x: number; y: number; cell: number; across: number; down: number },
  visit: (i: number) => void,
) {
  let [top, low] = [Infinity, -Infinity];
  for (const ring of shape) {
    for (let k = 1; k < ring.length; k += 2) {
      top = Math.min(top, ring[k] as number);
      low = Math.max(low, ring[k] as number);
    }
  }
  const from = Math.max(0, Math.ceil((top - grid.y) / grid.cell));
  const to = Math.min(grid.down - 1, Math.floor((low - grid.y) / grid.cell));
  for (let j = from; j <= to; j++) {
    const y = grid.y + j * grid.cell;
    const cuts: number[] = [];
    for (const ring of shape) {
      for (let i = 0, h = ring.length - 2; i < ring.length; h = i, i += 2) {
        const [ax, ay] = [ring[h] as number, ring[h + 1] as number];
        const [bx, by] = [ring[i] as number, ring[i + 1] as number];
        if (ay > y !== by > y) cuts.push(ax + ((bx - ax) * (y - ay)) / (by - ay));
      }
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const first = Math.max(0, Math.ceil(((cuts[k] as number) - grid.x) / grid.cell));
      const last = Math.min(
        grid.across - 1,
        Math.floor(((cuts[k + 1] as number) - grid.x) / grid.cell),
      );
      for (let i = first; i <= last; i++) visit(j * grid.across + i);
    }
  }
}

/** Metres from a spot to the edge of a ring. */
function toEdge(ring: number[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0, h = ring.length - 2; i < ring.length; h = i, i += 2) {
    const [ax, ay] = [ring[h] as number, ring[h + 1] as number];
    const [ex, ey] = [(ring[i] as number) - ax, (ring[i + 1] as number) - ay];
    const long = ex * ex + ey * ey;
    const t = long === 0 ? 0 : clamp(((x - ax) * ex + (y - ay) * ey) / long, 0, 1);
    const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
    best = Math.min(best, dx * dx + dy * dy);
  }
  return Math.sqrt(best);
}

const ease = (t: number): number => t * t * (3 - 2 * t);

/** A hill rises from its outline. A mountain has ridges, a volcano a hole in its top. */
function raise(terrain: Terrain, hill: Hill, seed: number) {
  const spots: { i: number; d: number }[] = [];
  let deepest = 0;
  each([hill.ring], terrain, (i) => {
    const x = terrain.x + (i % terrain.across) * terrain.cell;
    const y = terrain.y + Math.floor(i / terrain.across) * terrain.cell;
    const d = toEdge(hill.ring, x, y);
    deepest = Math.max(deepest, d);
    spots.push({ i, d });
  });
  for (const { i, d } of spots) {
    const t = d / Math.max(1, deepest);
    const x = terrain.x + (i % terrain.across) * terrain.cell;
    const y = terrain.y + Math.floor(i / terrain.across) * terrain.cell;
    let up = ease(t);
    if (hill.kind === "mountain") {
      const ridge =
        1 -
        Math.abs(noise(seed, 71, x, y, deepest * 0.7 + 40)) * 0.55 -
        Math.abs(noise(seed, 72, x, y, deepest * 0.25 + 20)) * 0.22;
      up = t ** 1.2 * (0.35 + 0.65 * ridge) + t * 0.12;
    } else if (hill.kind === "volcano") {
      // Ever steeper to the rim, and down again behind it.
      up = t < 0.84 ? (t / 0.84) ** 1.7 : 1 - ((t - 0.84) / 0.16) * 0.42;
      up += noise(seed, 73, x, y, deepest * 0.3 + 20) * 0.05 * t;
    }
    terrain.heights[i] = (terrain.heights[i] as number) + up * hill.high;
    if (hill.kind === "volcano" && t > 0.3 + noise(seed, 74, x, y, 90) * 0.18) {
      terrain.zones[i] = ZONES.indexOf("lava");
    }
  }
}

/** `exaggerate`: 1 is as high as the sketch says. */
export function terrainOf(sketch: Sketch, exaggerate: number, seed: number): Terrain {
  const { width, height, relief, hills = [], wild } = sketch;
  const cell = Math.max(16, Math.max(width, height) / MOST);
  const across = Math.ceil(width / cell) + 1;
  const down = Math.ceil(height / cell) + 1;
  const terrain: Terrain = {
    x: -width / 2,
    y: -height / 2,
    cell,
    across,
    down,
    heights: new Float32Array(across * down),
    zones: new Uint8Array(across * down).fill(wild ?? GRASS),
    red: sketch.red || (wild !== undefined && ZONES[wild] === "red-desert"),
  };
  const [hw, hh] = [width / 2, height / 2];
  if (sketch.guess) {
    for (let i = 0; i < across * down; i++) {
      const x = terrain.x + (i % across) * cell;
      const y = terrain.y + Math.floor(i / across) * cell;
      const zone = guessAt(
        sketch.guess,
        width,
        height,
        clamp(x, -hw, hw - 1),
        clamp(y, -hh, hh - 1),
      );
      if (isWild(zone)) terrain.zones[i] = zone;
    }
  }
  if (relief) {
    const rows = Math.floor(relief.heights.length / relief.across);
    const at = (i: number, j: number) =>
      relief.heights[clamp(j, 0, rows - 1) * relief.across + clamp(i, 0, relief.across - 1)] ?? 0;
    for (let k = 0; k < across * down; k++) {
      const gx = ((k % across) * cell) / relief.cell;
      const gy = (Math.floor(k / across) * cell) / relief.cell;
      const [i, j] = [Math.floor(gx), Math.floor(gy)];
      const [fx, fy] = [gx - i, gy - j];
      const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
      const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
      terrain.heights[k] = Math.max(0, top + (low - top) * fy) * exaggerate;
    }
  }
  for (const { zone, shape } of sketch.areas) {
    if (!isWild(zone)) continue;
    each(shape, terrain, (i) => {
      terrain.zones[i] = zone;
    });
  }
  const dice = new Rng(seed, 70);
  for (const hill of hills) raise(terrain, hill, dice.int(1_000_000));
  return terrain;
}
