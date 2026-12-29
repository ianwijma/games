/**
 * How somebody on foot gets past the cars that stand between them and where they want to be: the shortest way, from corner to
 * corner. Without it they walk against the door for as long as they are angry. No screen and no dice.
 */
import type { Box } from "../drive/car";

type Spot = { x: number; y: number };
type Shape = Pick<Box, "x" | "y" | "dir" | "long" | "wide">;

/** They may come this much closer than the corners they walk to, or a corner would be in its own way. */
const SLACK = 0.05;
/** The most cars somebody thinks about at once: the closest ones. */
const MOST = 8;

/** Whether the straight line from `a` to `b` goes through a box that is `r` metres bigger on every side. */
export function crosses(box: Shape, a: Spot, b: Spot, r: number): boolean {
  const [c, s] = [Math.cos(box.dir), Math.sin(box.dir)];
  const own = ({ x, y }: Spot): [number, number] => {
    const [dx, dy] = [x - box.x, y - box.y];
    return [dx * c + dy * s, dy * c - dx * s];
  };
  const [from, to] = [own(a), own(b)];
  const half = [box.long / 2 + r, box.wide / 2 + r];
  let [first, last] = [0, 1];
  for (const k of [0, 1] as const) {
    const [at, way, most] = [from[k], to[k] - from[k], half[k] as number];
    if (Math.abs(way) < 1e-9) {
      if (Math.abs(at) >= most) return false;
      continue;
    }
    const [p, q] = [(-most - at) / way, (most - at) / way];
    first = Math.max(first, Math.min(p, q));
    last = Math.min(last, Math.max(p, q));
  }
  return last - first > 1e-9;
}
/** The four spots round a box where somebody of `r` metres can stand. */
function corners(box: Shape, r: number): Spot[] {
  const [c, s] = [Math.cos(box.dir), Math.sin(box.dir)];
  const [a, d] = [box.long / 2 + r, box.wide / 2 + r];
  return [
    [a, d],
    [a, -d],
    [-a, d],
    [-a, -d],
  ].map(([l, w]) => {
    const [along, side] = [l as number, w as number];
    return { x: box.x + c * along - s * side, y: box.y + s * along + c * side };
  });
}

/**
 * The first corner on the shortest way from one spot to another. Null: nothing stands in between, or there is no way at all.
 * `r`: how wide who walks is, from their middle. `free`: whether they can stand on a spot, for what is not a car.
 */
export function detour(
  from: Spot,
  to: Spot,
  all: readonly Shape[],
  r: number,
  free: (x: number, y: number) => boolean = () => true,
): Spot | null {
  const tight = r - SLACK;
  if (!all.some((b) => crosses(b, from, to, tight))) return null;
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
  const boxes = [...all].sort((a, b) => far(a, from) - far(b, from)).slice(0, MOST);
  const open = (a: Spot, b: Spot) => !boxes.some((box) => crosses(box, a, b, tight));
  const spots = boxes
    .flatMap((b) => corners(b, r + SLACK))
    .filter((p) => free(p.x, p.y) && open(p, { x: p.x + 1e-6, y: p.y }));
  /** Metres to every corner, and which corner somebody goes to first on the way there. */
  const cost = spots.map((p) => (open(from, p) ? far(from, p) : Number.POSITIVE_INFINITY));
  const first = spots.map((_, k) => k);
  const done = spots.map(() => false);
  let [best, least] = [-1, Number.POSITIVE_INFINITY];
  for (;;) {
    let k = -1;
    for (let j = 0; j < spots.length; j++) {
      if (!done[j] && (k < 0 || (cost[j] as number) < (cost[k] as number))) k = j;
    }
    const at = spots[k];
    const so = cost[k] ?? Number.POSITIVE_INFINITY;
    if (!at || so >= least) break;
    done[k] = true;
    if (open(at, to) && so + far(at, to) < least) {
      [best, least] = [first[k] as number, so + far(at, to)];
    }
    for (let j = 0; j < spots.length; j++) {
      const next = spots[j] as Spot;
      const more = so + far(at, next);
      if (done[j] || more >= (cost[j] as number) || !open(at, next)) continue;
      [cost[j], first[j]] = [more, first[k] as number];
    }
  }
  return spots[best] ?? null;
}
