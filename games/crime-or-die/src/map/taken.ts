/** Remembers what stands where, on a grid, so ten thousand towels stay fast. */
import type { Bridge } from "./types";

export class Taken {
  /** Bigger than any two radii together. */
  private static readonly CELL = 60;
  private readonly cells = new Map<number, { x: number; y: number; r: number }[]>();
  private static key(i: number, j: number) {
    return i * 1_000_003 + j;
  }
  add(x: number, y: number, r: number) {
    const key = Taken.key(Math.floor(x / Taken.CELL), Math.floor(y / Taken.CELL));
    const list = this.cells.get(key);
    if (list) list.push({ x, y, r });
    else this.cells.set(key, [{ x, y, r }]);
  }
  free(x: number, y: number, r: number): boolean {
    const [ci, cj] = [Math.floor(x / Taken.CELL), Math.floor(y / Taken.CELL)];
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (const t of this.cells.get(Taken.key(i, j)) ?? []) {
          const reach = t.r + r;
          if ((t.x - x) * (t.x - x) + (t.y - y) * (t.y - y) < reach * reach) return false;
        }
      }
    }
    return true;
  }
}

/** Everything under or against the bridges of one island is taken. */
export function underBridges(bridges: Bridge[], island: number): Taken {
  const taken = new Taken();
  for (const { line, from, to } of bridges) {
    if (from !== island && to !== island) continue;
    for (let i = 0; i + 3 < line.length; i += 3) {
      const [ax, ay, half] = [0, 1, 2].map((k) => line[i + k] as number) as [
        number,
        number,
        number,
      ];
      const [ex, ey] = [(line[i + 3] as number) - ax, (line[i + 4] as number) - ay];
      const steps = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ey * ey) / 10));
      for (let k = 0; k <= steps; k++) {
        taken.add(ax + (ex * k) / steps, ay + (ey * k) / steps, half + 6);
      }
    }
  }
  return taken;
}
