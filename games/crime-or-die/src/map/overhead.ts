/** What hangs over the blocks: the loops where the elevated railway turns round. No house fits below. */
import type { Transit } from "./types";

/** Half the width of the railway there, with some room. */
const HALF = 2.8;

export class Overhead {
  private readonly loops: { path: Float32Array; x: number; y: number; r: number }[] = [];
  constructor({ lines }: Transit) {
    for (const { system, ends } of lines) {
      if (system !== "express") continue;
      for (const end of ends) {
        if (end.kind !== "loop") continue;
        const { path } = end;
        let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
        for (let i = 0; i < path.length; i += 2) {
          const [x, y] = [path[i] as number, path[i + 1] as number];
          [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
        }
        const r = Math.max(x1 - x0, y1 - y0) / 2 + HALF;
        this.loops.push({ path, x: (x0 + x1) / 2, y: (y0 + y1) / 2, r });
      }
    }
  }

  /** Whether a loop passes over a rectangle. `u` is its direction, as wide as it is along that. */
  over(x: number, y: number, ux: number, uy: number, width: number, depth: number): boolean {
    const [w, d] = [width / 2 + HALF, depth / 2 + HALF];
    return this.loops.some((o) => {
      const [dx, dy] = [x - o.x, y - o.y];
      const reach = o.r + w + d;
      if (dx * dx + dy * dy > reach * reach) return false;
      const { path } = o;
      for (let i = 0; i + 3 < path.length; i += 2) {
        const [ax, ay] = [path[i] as number, path[i + 1] as number];
        const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
        const parts = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ey * ey) / 2));
        for (let k = 0; k <= parts; k++) {
          const [px, py] = [ax + (ex * k) / parts - x, ay + (ey * k) / parts - y];
          if (Math.abs(px * ux + py * uy) < w && Math.abs(py * ux - px * uy) < d) return true;
        }
      }
      return false;
    });
  }
}

const known = new WeakMap<Transit, Overhead>();
/** The same for every question about one island. */
export function overheadOf(t: Transit): Overhead {
  const own = known.get(t) ?? new Overhead(t);
  known.set(t, own);
  return own;
}
