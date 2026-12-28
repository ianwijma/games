/** Measuring along a line on the map. It needs nothing else, so every step of the map maker can use it. */
import { clamp } from "./num";

/** The spot so many metres along a line, and which way it runs there. */
export function pointAt(
  path: Float32Array,
  metres: number,
): [x: number, y: number, dx: number, dy: number] {
  let run = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len > 0 && (run + len >= metres || i + 5 >= path.length)) {
      const t = clamp((metres - run) / len, 0, 1);
      return [ax + ex * t, ay + ey * t, ex / len, ey / len];
    }
    run += len;
  }
  return [path[0] ?? 0, path[1] ?? 0, 1, 0];
}

/**
 * How far along a line the spot on it closest to x, y lies, in metres. A line can pass the same spot
 * twice: with `about` it is the time it does so around that distance.
 */
export function along(path: Float32Array, x: number, y: number, about?: number): number {
  let [best, least, run] = [about ?? 0, Infinity, 0];
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len === 0) continue;
    if (about !== undefined && (run + len < about - 150 || run > about + 150)) {
      run += len;
      continue;
    }
    const t = clamp(((x - ax) * ex + (y - ay) * ey) / (len * len), 0, 1);
    const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
    const d = dx * dx + dy * dy;
    if (d < least) [least, best] = [d, run + len * t];
    run += len;
  }
  return best;
}
