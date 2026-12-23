/**
 * What people and water do to the land. Roads wind up a slope that is too steep and lie level across
 * it, rivers cut their bed and fall down in steps, and a road over a gorge gets a bridge.
 */
import { clamp, cos, sin, TAU } from "../map/num";
import { heightAt, type Terrain } from "../map/terrain";
import { ROAD, type Widths } from "../map/types";
import { type Mask, Near, type Stop, walk } from "./lines";
import type { Fall, Ring, River, SketchRoad } from "./sketch";

/** Steeper than this and a road starts to wind: metres up per metre. */
const TOO_STEEP = 0.17;
/** What it winds down to. */
const EASY = 0.115;
/** Metres along the slope between two legs of a winding road. */
const LEG = 48;
/** The most a winding road swings out to either side. */
const SWING = 120;

const ease = (t: number): number => t * t * (3 - 2 * t);
const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);

/**
 * Turns the parts of roads that go straight up a mountain into hairpins. `keepOff` says where there is
 * no room, such as water. A highway never winds: it needs a tunnel.
 */
export function winding(
  roads: SketchRoad[],
  terrain: Terrain,
  keepOff: (x: number, y: number) => boolean,
): SketchRoad[] {
  const near = new Near(
    roads.map((r) => r.line),
    30,
  );
  return roads.map((road, id) => {
    if (road.tunnel || road.road === ROAD.highway) return road;
    const stops = walk(road.line, 12);
    if (stops.length < 10) return road;
    const high = stops.map((s) => heightAt(terrain, s.x, s.y));
    const window = 2;
    const grade = stops.map((_, i) => {
      const [a, b] = [Math.max(0, i - window), Math.min(stops.length - 1, i + window)];
      const run = (stops[b] as Stop).at - (stops[a] as Stop).at;
      return run > 0 ? ((high[b] as number) - (high[a] as number)) / run : 0;
    });
    const out: Ring = [];
    for (let i = 0; i < stops.length; ) {
      const here = stops[i] as Stop;
      const up = Math.sign(grade[i] as number);
      let end = i;
      let gap = 0;
      // As long as it stays steep, with a flatter bit here and there.
      for (let j = i; j < stops.length && gap < 3; j++) {
        if ((grade[j] as number) * up > TOO_STEEP) {
          end = j;
          gap = 0;
        } else gap++;
      }
      const run = (stops[end] as Stop).at - here.at;
      const legs = run >= LEG * 2 ? hairpins(stops, high, i, end) : null;
      // The rest of this road counts as in the way too: a real pass has its own hairpins already.
      const [first, last] = [i, end];
      const rest = stops.filter((_, k) => k < first - 4 || k > last + 4);
      const clear = (l: Ring) =>
        walk(l, 20).every((s) => rest.every((r) => lengthOf(r.x - s.x, r.y - s.y) > 26));
      const fits =
        legs && [1, 0.7, 0.45].map((part) => legs(part)).find((l) => isFree(l, id) && clear(l));
      if (fits) {
        out.push(...fits);
        i = end + 1;
        continue;
      }
      out.push(here.x, here.y);
      i++;
    }
    return { ...road, line: out };
  });

  function isFree(line: Ring, id: number): boolean {
    const all = walk(line, 10);
    const long = (all.at(-1) as Stop).at;
    return all.every((s) => {
      if (keepOff(s.x, s.y)) return false;
      // It is allowed to end at a crossing.
      return s.at < 26 || s.at > long - 26 || near.at(s.x, s.y, id).far > 26;
    });
  }
}

function hairpins(stops: Stop[], high: number[], from: number, to: number) {
  const [a, b] = [stops[from] as Stop, stops[to] as Stop];
  const long = b.at - a.at;
  const grade = Math.abs((high[to] as number) - (high[from] as number)) / long;
  const count = Math.max(2, Math.round(long / LEG));
  const leg = long / count;
  const more = grade / EASY;
  if (more < 1.15) return null;
  const swing = Math.min(SWING, (leg / 2) * Math.sqrt(more * more - 1));
  /** `part` of the full swing, for when there is less room. */
  return (part: number): Ring => {
    const points: [number, number][] = [[a.x, a.y]];
    for (let k = 0; k < count; k++) {
      const at = a.at + (k + 0.5) * leg;
      let i = from;
      while (i < to && (stops[i] as Stop).at < at) i++;
      const s = stops[i] as Stop;
      const side = (k % 2 ? -1 : 1) * swing * part;
      // A bend is a short straight bit, not a point, or no car could turn there.
      for (const along of [-0.17, 0.17]) {
        points.push([
          s.x - s.dy * side + s.dx * leg * along,
          s.y + s.dx * side + s.dy * leg * along,
        ]);
      }
    }
    points.push([b.x, b.y]);
    return rounded(points).flat();
  };
}

/** Cuts off every corner once. */
function rounded(points: [number, number][]): [number, number][] {
  const out: [number, number][] = [points[0] as [number, number]];
  for (let i = 1; i + 1 < points.length; i++) {
    const [x, y] = points[i] as [number, number];
    for (const [px, py] of [points[i - 1], points[i + 1]] as [number, number][]) {
      const t = Math.min(0.4, 9 / (lengthOf(px - x, py - y) || 1));
      out.push([x + (px - x) * t, y + (py - y) * t]);
    }
  }
  out.push(points[points.length - 1] as [number, number]);
  return out;
}

/** Visits the points of the grid round a spot, with how far away each one is. */
function around(
  t: Terrain,
  x: number,
  y: number,
  r: number,
  visit: (i: number, d: number) => void,
) {
  const from = Math.max(0, Math.ceil((x - r - t.x) / t.cell));
  const to = Math.min(t.across - 1, Math.floor((x + r - t.x) / t.cell));
  const top = Math.max(0, Math.ceil((y - r - t.y) / t.cell));
  const low = Math.min(t.down - 1, Math.floor((y + r - t.y) / t.cell));
  for (let j = top; j <= low; j++) {
    for (let i = from; i <= to; i++) {
      const d = lengthOf(t.x + i * t.cell - x, t.y + j * t.cell - y);
      if (d <= r) visit(j * t.across + i, d);
    }
  }
}

/**
 * Makes the land level across every road and smooth along it, the way a digger does. `plots` are round
 * spots that have to be flat, such as the ground under a landmark: x, y and radius.
 */
export function levelRoads(
  terrain: Terrain,
  roads: SketchRoad[],
  widths: Widths,
  plots: [number, number, number][] = [],
) {
  const { cell, heights } = terrain;
  const sum = new Float64Array(heights.length);
  const weight = new Float64Array(heights.length);
  const most = new Float32Array(heights.length);
  const press = (x: number, y: number, flat: number, fade: number, h: number, much: number) =>
    around(terrain, x, y, flat + fade, (i, d) => {
      const w = d <= flat ? 1 : ease(1 - (d - flat) / fade);
      most[i] = Math.max(most[i] as number, w);
      sum[i] = (sum[i] as number) + h * w * w * much;
      weight[i] = (weight[i] as number) + w * w * much;
    });
  for (const { road, line, tunnel } of roads) {
    if (tunnel) continue;
    const stops = walk(line, cell * 0.6);
    let high = stops.map((s) => heightAt(terrain, s.x, s.y));
    const reach = Math.max(1, Math.round(28 / (cell * 0.6)));
    for (let pass = 0; pass < 3; pass++) {
      high = high.map((_, i) => {
        // Both ends stay where they are, so a side road still meets the main road.
        const r = Math.min(reach, i, high.length - 1 - i);
        let all = 0;
        for (let k = -r; k <= r; k++) all += high[i + k] as number;
        return all / (r * 2 + 1);
      });
    }
    const half = (widths[road] as number) / 2;
    stops.forEach((s, i) => {
      press(s.x, s.y, half + cell * 0.7, cell * 2, high[i] as number, 5 - road);
    });
  }
  for (const [x, y, r] of plots) {
    // The height of the land round it: in the data the middle is the top of the pyramid itself.
    const rim = Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * TAU;
      return heightAt(terrain, x + cos(a) * r * 1.35, y + sin(a) * r * 1.35);
    }).sort((a, b) => a - b);
    press(x, y, r, Math.max(cell * 3, r * 0.5), rim[6] as number, 400);
  }
  for (let i = 0; i < heights.length; i++) {
    const w = most[i] as number;
    if (w === 0) continue;
    const goal = (sum[i] as number) / (weight[i] as number);
    heights[i] = (heights[i] as number) * (1 - w) + goal * w;
  }
}

/** White water: where a river drops all at once. */
export interface Drop {
  x: number;
  y: number;
  dx: number;
  dy: number;
  half: number;
  high: number;
}

/**
 * Lets every river cut its bed. In flat country it lies just below the land. On a slope it runs nearly
 * level through a gorge and then falls, again and again: that is what makes waterfalls.
 * `falls` are the ones people have a name for; they fall at least as far as they really do.
 */
export function carveRivers(terrain: Terrain, rivers: River[], falls: Fall[]): Drop[] {
  const { cell, heights } = terrain;
  const near = new Float32Array(heights.length).fill(Infinity);
  const bed = new Float32Array(heights.length);
  const reach = new Float32Array(heights.length);
  const flat = new Float32Array(heights.length);
  const drops: Drop[] = [];
  const step = cell * 0.5;
  for (const { line, wide } of rivers) {
    let stops = walk(line, step);
    if (stops.length < 3) continue;
    let high = stops.map((s) => heightAt(terrain, s.x, s.y));
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
    const part = Math.max(1, Math.floor(high.length / 6));
    // Water runs down, whichever way the line was drawn.
    if (mean(high.slice(0, part)) < mean(high.slice(-part))) {
      stops = [...stops].reverse().map((s) => ({ ...s, dx: -s.dx, dy: -s.dy }));
      high = [...high].reverse();
    }
    const half = wide / 2;
    const long = Math.abs((stops.at(-1) as Stop).at - (stops[0] as Stop).at) || 1;
    // Never up again. It cuts through a small hill, but not through a mountain.
    let least = Infinity;
    const run = high.map((h) => {
      least = Math.max(Math.min(least, h), h - 30);
      return least;
    });
    const slope = ((run[0] as number) - (run.at(-1) as number)) / long;
    const fall = clamp(slope * 170, 9, 42);
    const foot = run.at(-1) as number;
    const floor = run.map((h) =>
      slope > 0.02 ? foot + Math.floor((h - foot) / fall) * fall : h - Math.min(1.5, half / 6),
    );
    for (const f of falls) {
      let [best, at] = [70, -1];
      stops.forEach((s, i) => {
        const d = lengthOf(s.x - f.x, s.y - f.y);
        if (d < best) [best, at] = [d, i];
      });
      if (at < 0) continue;
      const lip = run[Math.max(0, at - Math.ceil(40 / step))] as number;
      const below = Math.min(floor[at] as number, lip - f.high);
      for (let i = 0; i < floor.length; i++) {
        if (i < at) floor[i] = Math.max(floor[i] as number, i > at - 60 / step ? lip : -Infinity);
        else floor[i] = Math.min(floor[i] as number, below);
      }
    }
    for (let i = 1; i < floor.length; i++) {
      const down = (floor[i - 1] as number) - (floor[i] as number);
      if (down < 6) continue;
      const s = stops[i] as Stop;
      const last = drops.at(-1);
      if (last && lengthOf(last.x - s.x, last.y - s.y) < 20) last.high += down;
      else drops.push({ x: s.x, y: s.y, dx: s.dx, dy: s.dy, half, high: down });
    }
    stops.forEach((s, i) => {
      const deep = (high[i] as number) - (floor[i] as number);
      const level = half + cell * 0.75;
      const bank = Math.max(cell * 1.4, Math.abs(deep) * 1.1);
      around(terrain, s.x, s.y, level + bank, (k, d) => {
        // The nearest bit of river decides, so the edge of a fall stays sharp.
        if (d - half >= (near[k] as number)) return;
        near[k] = d - half;
        bed[k] = floor[i] as number;
        reach[k] = bank;
        flat[k] = cell * 0.75;
      });
    });
  }
  for (let k = 0; k < heights.length; k++) {
    const d = near[k] as number;
    if (d === Infinity) continue;
    const t = clamp((d - (flat[k] as number)) / (reach[k] as number), 0, 1);
    heights[k] = (bed[k] as number) + ((heights[k] as number) - (bed[k] as number)) * ease(t);
  }
  return drops;
}

/**
 * A fall in a river as wide as a lake, such as Niagara. The heights of the real world show it as a slope
 * of a hundred metres, because water is hard to measure. Here the water stays level as long as it can
 * and then goes over the edge at once. It follows the shape the edge really has.
 *
 * Far from a known fall the same wobble is a mistake: a quay or a tower beside the water. There the
 * water is pressed flat.
 */
export function sharpenFalls(terrain: Terrain, lake: Mask, falls: Fall[]) {
  const { cell, across, down, heights } = terrain;
  const wet = new Uint8Array(heights.length);
  for (let k = 0; k < heights.length; k++) {
    const x = terrain.x + (k % across) * cell;
    if (lake.has(x, terrain.y + Math.floor(k / across) * cell)) wet[k] = 1;
  }
  const r = Math.max(2, Math.round(48 / cell));
  const from = heights.slice();
  for (let k = 0; k < heights.length; k++) {
    if (!wet[k]) continue;
    const [i, j] = [k % across, Math.floor(k / across)];
    let [low, top] = [Infinity, -Infinity];
    for (let b = Math.max(0, j - r); b <= Math.min(down - 1, j + r); b++) {
      for (let a = Math.max(0, i - r); a <= Math.min(across - 1, i + r); a++) {
        const n = b * across + a;
        if (!wet[n]) continue;
        low = Math.min(low, from[n] as number);
        top = Math.max(top, from[n] as number);
      }
    }
    if (!nearFall(falls, terrain.x + i * cell, terrain.y + j * cell)) {
      heights[k] = low;
      continue;
    }
    // Rapids stay rapids.
    if (top - low < 12) continue;
    const t = ((from[k] as number) - low) / (top - low);
    heights[k] = low + (top - low) * ease(clamp((t - 0.36) / 0.28, 0, 1));
  }
}

/** Falls can be a kilometre wide, and the map has only a point for them. */
export const nearFall = (falls: Fall[], x: number, y: number): boolean =>
  falls.some((f) => lengthOf(f.x - x, f.y - y) < 650);

/** The parts of rivers that are not already on the map as a lake, a sea or a wide canal. */
export function onLand(rivers: River[], lake: Mask): River[] {
  return rivers.flatMap(({ line, wide }) => {
    const out: River[] = [];
    let now: Ring = [];
    const close = () => {
      if (now.length >= 8) out.push({ line: now, wide });
      now = [];
    };
    for (const s of walk(line, 6)) {
      if (lake.has(s.x, s.y)) close();
      else now.push(s.x, s.y);
    }
    close();
    return out;
  });
}

const NOWHERE = 255;
/** Far out at sea nothing grows, so there is no weather of its own either. */
export function clearSea(terrain: Terrain, sea: Mask) {
  const { across, down, zones, cell } = terrain;
  // Up to this many points from land it still counts as the coast. Also from the smallest island.
  const reach = Math.ceil(170 / cell);
  const near = new Uint8Array(zones.length);
  for (let k = 0; k < zones.length; k++) {
    const [i, j] = [k % across, Math.floor(k / across)];
    let dry = false;
    for (let a = 0; !dry && a < 9; a++) {
      const x = terrain.x + (i + ((a % 3) - 1) / 3) * cell;
      const y = terrain.y + (j + (Math.floor(a / 3) - 1) / 3) * cell;
      const inside = x > terrain.x && y > terrain.y && x < -terrain.x && y < -terrain.y;
      dry = inside && !sea.has(x, y);
    }
    if (!dry) continue;
    for (let b = Math.max(0, j - reach); b <= Math.min(down - 1, j + reach); b++) {
      const row = b * across;
      near.fill(1, row + Math.max(0, i - reach), row + Math.min(across - 1, i + reach) + 1);
    }
  }
  for (let k = 0; k < zones.length; k++) if (near[k] === 0) zones[k] = NOWHERE;
}

/**
 * Bridges: every road that crosses water, from solid ground to solid ground. `before` is the land from
 * before the rivers cut into it. See `DECK_STRIDE` for the numbers.
 */
export function decksOf(
  roads: SketchRoad[],
  widths: Widths,
  wet: Mask,
  terrain: Terrain,
  before: Terrain,
): number[] {
  const out: number[] = [];
  const step = 4;
  for (const { road, line, tunnel } of roads) {
    if (tunnel) continue;
    const half = (widths[road] as number) / 2;
    const stops = walk(line, step);
    const isWet = stops.map((s) => wet.has(s.x, s.y));
    if (!isWet.includes(true)) continue;
    const gone = stops.map((s) => heightAt(before, s.x, s.y) - heightAt(terrain, s.x, s.y) > 1.5);
    const last = stops.length - 1;
    for (let i = 0; i <= last; i++) {
      if (!isWet[i]) continue;
      let [from, to] = [i, i];
      // On over the water and the gorge, and on to the next bit of water when that is close.
      const open = (k: number) => isWet[k] || gone[k];
      const goes = (k: number, by: number) => open(k) || open(k + by) || open(k + by * 2);
      while (from > 0 && goes(from - 1, -1)) from--;
      while (to < last && goes(to + 1, 1)) to++;
      const count = isWet.slice(from, to + 1).filter(Boolean).length;
      i = to;
      // A quay that touches the water is not a bridge.
      if (count < 2) continue;
      const lap = Math.ceil((half * 0.5 + 2) / step);
      [from, to] = [Math.max(0, from - lap), Math.min(last, to + lap)];
      const [a, b] = [stops[from] as Stop, stops[to] as Stop];
      const [za, zb] = [heightAt(terrain, a.x, a.y), heightAt(terrain, b.x, b.y)];
      const pieces = Math.max(1, Math.round((b.at - a.at) / 18));
      const at = (k: number) => {
        const s = stops[Math.round(from + ((to - from) * k) / pieces)] as Stop;
        const t = (s.at - a.at) / (b.at - a.at || 1);
        return [s.x, s.y, za + (zb - za) * t] as const;
      };
      // In a straight line one long piece does.
      let start = at(0);
      for (let k = 1; k <= pieces; k++) {
        const [here, next] = [at(k), k < pieces ? at(k + 1) : null];
        if (next) {
          const [ex, ey] = [next[0] - start[0], next[1] - start[1]];
          const off = (here[0] - start[0]) * ey - (here[1] - start[1]) * ex;
          if (Math.abs(off) / (lengthOf(ex, ey) || 1) < 0.4) continue;
        }
        out.push(...start, ...here, half, road);
        start = here;
      }
    }
  }
  return out;
}
