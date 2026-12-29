/**
 * Where a line ends, everything has to turn round. The metro does that in a loop under the ground, the
 * elevated railway in one over the next block. A tram, or a train without room for a loop, changes track
 * before its last stop, because it has a cab at both ends. A bus turns on the junction.
 */
import { cos, sin } from "./num";
import { holds, type Poly, type PolySet, polyAt } from "./poly";
import { ZONES } from "./settings";
import { APART, PLATFORM } from "./stations";
import { heightAt } from "./terrain";
import { type LineEnd, RAIL_STRIDE, type Station, type Terrain, type TransitLine } from "./types";

/** The bend out of the station and the big round one, in metres. Over the street the smallest will do. */
const LOOPS = {
  metro: [[40, 26]],
  express: [
    [26, 20],
    [21, 16.5],
  ],
} as const;
/** From middle to middle of two of these, beside each other and above each other. */
const [BESIDE, ABOVE] = [11, 4.6];
/** Between two legs of a loop, and how far the ground may go up or down below it. */
const [LEGS, SLOPE] = [14, 2.6];
/** A loop that is further than this from every block hangs over the water. */
const STREET = 17;
/** How long the switch is, and how far past the platform it starts. */
const SWITCH = { metro: 45, express: 40, tram: 26, train: 70 };
const PAST_PLATFORM = 8;

const AIRPORT = ZONES.indexOf("airport");

/**
 * A loop in the shape of a drop. It leaves the track on the left of the direction `dx, dy`, swings
 * wide, and comes back on the track on the right.
 */
export function dropLoop(
  x: number,
  y: number,
  dx: number,
  dy: number,
  apart: number,
  [out, round]: readonly [number, number],
): Float32Array {
  const both = out + round;
  const up = apart + out;
  // How far away the middle of the round part lies, so that the two bends touch.
  const far = Math.sqrt(both * both - up * up);
  // The angle where one bend goes over into the other, by its sine and cosine.
  const [s, c] = [far / both, up / both];
  const half: [number, number][] = [];
  const angle = turnOf(s, c);
  for (let k = 0; k <= 6; k++) {
    const a = (angle * k) / 6;
    half.push([out * sin(a), up - out * cos(a)]);
  }
  // From there over the widest spot to the very end.
  const start = Math.PI / 2 + angle;
  for (let k = 1; k <= 14; k++) {
    const a = start * (1 - k / 14);
    half.push([far + round * cos(a), round * sin(a)]);
  }
  const back = half.slice(0, -1).reverse();
  const all = [...half, ...back.map(([a, b]): [number, number] => [a, -b])];
  return Float32Array.from(all.flatMap(([a, b]) => [x + a * dx - b * dy, y + a * dy + b * dx]));
}

/** The angle from 0 to a quarter turn with this sine and cosine, found by halving. */
function turnOf(s: number, c: number): number {
  let [lo, hi] = [0, Math.PI / 2];
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (sin(mid) * c < cos(mid) * s) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** How far a spot lies from a line, and how far along that is. */
export function toPath(path: Float32Array, x: number, y: number): { off: number; at: number } {
  let [off, at, run] = [Infinity, 0, 0];
  for (let k = 0; k + 3 < path.length; k += 2) {
    const [ax, ay] = [path[k] as number, path[k + 1] as number];
    const [ex, ey] = [(path[k + 2] as number) - ax, (path[k + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (len * len || 1)));
    const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < off) [off, at] = [d, run + len * t];
    run += len;
  }
  return { off, at };
}

/** Works out both ends of every line. Loops only where nothing else lies in the way. */
export function layEnds(
  lines: TransitLine[],
  stationsOf: (line: number) => Station[],
  blocks: PolySet,
  terrain: Terrain,
) {
  const shapes = Array.from({ length: blocks.kind.length }, (_, b) => polyAt(blocks, b));
  const loops: { path: Float32Array; high: number }[] = [];
  /** About how high a line lies. Exact enough: every line has a level of its own. */
  const heightOf = (line: TransitLine) => line.rails[1] ?? 0;
  const free = (own: TransitLine, path: Float32Array, high: number, last: boolean): boolean => {
    const long = own.rails[own.rails.length - RAIL_STRIDE] as number;
    for (let i = 0; i < path.length; i += 2) {
      const [x, y] = [path[i] as number, path[i + 1] as number];
      for (const o of loops) {
        if (Math.abs(o.high - high) < ABOVE && toPath(o.path, x, y).off < BESIDE) return false;
      }
      for (const line of lines) {
        // On the street there is no railway in the way of the metro, and the other way round.
        if (line.system !== own.system) continue;
        if (line !== own && Math.abs(heightOf(line) - high) >= ABOVE) continue;
        const { off, at } = toPath(line.path, x, y);
        // It starts at its own line, of course.
        if (line === own && (last ? long - at : at) < 20) continue;
        if (off < BESIDE + 3) return false;
      }
    }
    return true;
  };
  lines.forEach((line, n) => {
    const { path, rails, system } = line;
    if (system === "bus") {
      line.ends = [{ kind: "road" }, { kind: "road" }];
      return;
    }
    const long = rails[rails.length - RAIL_STRIDE] as number;
    const stops = stationsOf(n);
    const end = (last: boolean): LineEnd => {
      if (last && line.to !== undefined) return { kind: "sea" };
      if (system === "tram" || system === "train") return switchAt(line, last, long, stops);
      const i = last ? rails.length - RAIL_STRIDE : 0;
      const [high, apart] = [rails[i + 1] as number, rails[i + 2] as number];
      const [p, q] = last ? [path.length - 2, path.length - 4] : [0, 2];
      const [x, y] = [path[p] as number, path[p + 1] as number];
      const [ex, ey] = [x - (path[q] as number), y - (path[q + 1] as number)];
      const len = Math.sqrt(ex * ex + ey * ey) || 1;
      for (const size of LOOPS[system]) {
        const loop = dropLoop(x, y, ex / len, ey / len, apart, size);
        if (!free(line, loop, high, last)) continue;
        const legs =
          system === "metro" ? new Float32Array(0) : legsOf(loop, shapes, blocks, terrain);
        if (!legs) continue;
        loops.push({ path: loop, high });
        return { kind: "loop", path: loop, high, legs };
      }
      return switchAt(line, last, long, stops);
    };
    line.ends = [end(false), end(true)];
  });
}

/**
 * Where a loop over the ground stands on its legs: never on a street. Null when it cannot be there: over
 * the water, over the airport, or on a slope.
 */
function legsOf(
  loop: Float32Array,
  shapes: Poly[],
  blocks: PolySet,
  terrain: Terrain,
): Float32Array | null {
  const under = (x: number, y: number) => shapes.findIndex((p) => holds(p, x, y));
  const ground = heightAt(terrain, loop[0] as number, loop[1] as number);
  const out: number[] = [];
  let next = LEGS / 2;
  let run = 0;
  for (let i = 0; i + 3 < loop.length; i += 2) {
    const [ax, ay] = [loop[i] as number, loop[i + 1] as number];
    const [ex, ey] = [(loop[i + 2] as number) - ax, (loop[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (Math.abs(heightAt(terrain, ax, ay) - ground) > SLOPE) return null;
    const own = under(ax, ay);
    if (own >= 0 && blocks.kind[own] === AIRPORT) return null;
    if (own < 0) {
      const near = [0, 1, 2, 3, 4, 5, 6, 7].some((k) => {
        const angle = (k * Math.PI) / 4;
        return under(ax + cos(angle) * STREET, ay + sin(angle) * STREET) >= 0;
      });
      if (!near) return null;
    }
    for (; next < run + len; next += LEGS / 2) {
      const t = (next - run) / len;
      const [x, y] = [ax + ex * t, ay + ey * t];
      const last = out.length - 4;
      const [lx, ly] = last >= 0 ? [out[last] as number, out[last + 1] as number] : [1e9, 1e9];
      // Not on the street, and not closer to the one before it than needed.
      if (Math.abs(x - lx) + Math.abs(y - ly) < LEGS * 0.8) continue;
      const b = under(x, y);
      const [ox, oy] = [(-ey / len) * 2, (ex / len) * 2];
      if (b < 0 || under(x + ox, y + oy) !== b || under(x - ox, y - oy) !== b) continue;
      out.push(x, y, ex / len, ey / len);
    }
    run += len;
  }
  return out.length >= 12 ? Float32Array.from(out) : null;
}

/** The switch before the last station: where the tracks lie next to each other again. */
function switchAt(line: TransitLine, last: boolean, long: number, stops: Station[]): LineEnd {
  const system = line.system as Exclude<TransitLine["system"], "bus">;
  const { rails } = line;
  const s = stops[last ? stops.length - 1 : 0];
  const at = s ? toPath(line.path, s.x, s.y).at : last ? long : 0;
  const way = last ? -1 : 1;
  let from = PLATFORM[system].half + PAST_PLATFORM;
  /** How far apart the tracks are there. */
  const wide = (d: number): number => {
    let i = 0;
    while (i + RAIL_STRIDE < rails.length - RAIL_STRIDE && (rails[i + RAIL_STRIDE] as number) < d) {
      i += RAIL_STRIDE;
    }
    return Math.max(rails[i + 2] as number, rails[i + RAIL_STRIDE + 2] ?? 0);
  };
  while (from < 150 && wide(at + way * from) > APART[system] + 0.25) from += 4;
  const [p, q] = [at + way * from, at + way * (from + SWITCH[system])];
  return { kind: "switch", from: Math.min(p, q), to: Math.max(p, q) };
}
