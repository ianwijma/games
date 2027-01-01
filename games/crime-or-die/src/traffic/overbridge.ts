/**
 * A bus to another island. Its line is laid in two halves, one on each island, and each ends where the bridge begins.
 * Here each half goes on to the middle of the bridge. For the traffic both together are one round: it knows lines that
 * go round already, so it has to know nothing about islands.
 */
import { pieceOf } from "../map/transit/paths";
import { type Bridge, PART_STRIDE, ROAD, type TransitLine } from "../map/types";

/** Metres from the end of a line to the bridge it belongs to, at most. */
const NEAR = 40;
/** Metres before and after the corner onto the bridge where it bends, and from which angle on it does. */
const [BEND, STRAIGHT] = [16, 0.05];

/**
 * On a bridge the cars drive closer to the edge than in a street, by so many metres. In the middle between two of
 * their lanes a bus would have to wait for a gap in both.
 */
const SLOW = 1.2;

function longOf(path: ArrayLike<number>, stride = 2): number {
  let sum = 0;
  const v = (i: number) => path[i] as number;
  for (let i = stride; i + 1 < path.length; i += stride) {
    sum += Math.hypot(v(i) - v(i - stride), v(i + 1) - v(i + 1 - stride));
  }
  return sum;
}

/** The bridge where a line ends, from this island to the middle of it, and half of how wide it is. */
function halfBridge(line: TransitLine, island: number, bridges: readonly Bridge[]) {
  const [x, y] = line.path.slice(-2) as unknown as [number, number];
  let [best, least] = [null as { path: number[]; half: number } | null, NEAR];
  for (const b of bridges) {
    if (b.road !== ROAD.highway || (b.from !== island && b.to !== island)) continue;
    const points: [number, number][] = [];
    for (let i = 0; i < b.line.length; i += 3) {
      points.push([b.line[i] as number, b.line[i + 1] as number]);
    }
    if (b.from !== island) points.reverse();
    const [sx, sy] = points[0] as [number, number];
    const off = Math.hypot(sx - x, sy - y);
    if (off >= least) continue;
    [best, least] = [{ path: points.flat(), half: b.line[2] as number }, off];
  }
  if (!best) return null;
  const path = Float32Array.from(best.path);
  return { path: pieceOf(path, 0, longOf(path) / 2), half: best.half };
}

/** The same line, but on over the bridge to the middle of it. Null when there is no bridge at its end. */
export function overBridge(
  line: TransitLine,
  island: number,
  bridges: readonly Bridge[],
): TransitLine | null {
  if (line.system !== "bus" || line.to === undefined) return null;
  const bridge = halfBridge(line, island, bridges);
  if (!bridge) return null;
  const [x, y] = line.path.slice(-2) as unknown as [number, number];
  const long = longOf(line.path);
  const [before, after] = [
    pieceOf(line.path, 0, long - BEND),
    pieceOf(bridge.path, BEND, Number.POSITIVE_INFINITY),
  ];
  const [ax, ay] = before.slice(-2) as unknown as [number, number];
  const [bx, by] = after;
  if (before.length < 4 || bx === undefined || by === undefined) return null;
  const turn = Math.atan2(by - y, bx - x) - Math.atan2(y - ay, x - ax);
  const bend: number[] = [];
  if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < STRAIGHT) bend.push(x, y);
  else {
    for (let k = 1; k < 8; k++) {
      const [t, u] = [k / 8, 1 - k / 8];
      bend.push(u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by);
    }
  }
  const path = Float32Array.from([...before, ...bend, ...after]);
  const from = longOf(line.path) - BEND;
  // On the junction the road has no width of its own: it goes from the one to the other.
  const parts = [...line.parts];
  while (parts.length > 0 && (parts[parts.length - PART_STRIDE] as number) >= from) {
    parts.splice(-PART_STRIDE);
  }
  if (parts.length > 0) parts[parts.length - 2] = Math.min(parts[parts.length - 2] as number, from);
  const begins = longOf(path) - longOf(after);
  parts.push(from, begins, 0, begins, longOf(path), bridge.half + SLOW);
  return { ...line, path, parts: Float32Array.from(parts), ends: [line.ends[0], { kind: "sea" }] };
}
