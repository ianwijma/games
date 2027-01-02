/** Finds the pavement next to a spot on a main road, for bus shelters and stairs. */
import { holder, type PolySet, polyAt } from "./poly";
import { type Kerbside, ROAD } from "./types";

const CELL = 60;
/** The edge of the block may lie this many metres from where the width of the road says. */
const OFF = 7;

interface Edge {
  block: number;
  x: number;
  y: number;
  ux: number;
  uy: number;
  len: number;
}

export class Kerbs {
  private readonly cells = new Map<number, Edge[]>();
  /** Per block whether a spot lies on it: it is about the same few blocks over and over. */
  private readonly lands = new Map<number, (x: number, y: number) => boolean>();
  /** `small`: along the small streets too. */
  constructor(
    private readonly blocks: PolySet,
    small = false,
  ) {
    for (let b = 0; b < blocks.kind.length; b++) {
      const [from, to] = [blocks.start[b] as number, blocks.start[b + 1] as number];
      for (let i = from; i < to; i++) {
        if (!small && blocks.tag[i] === ROAD.street) continue;
        const j = i + 1 === to ? from : i + 1;
        const [x, y] = [blocks.xy[i * 2] as number, blocks.xy[i * 2 + 1] as number];
        const [ex, ey] = [(blocks.xy[j * 2] as number) - x, (blocks.xy[j * 2 + 1] as number) - y];
        const len = Math.sqrt(ex * ex + ey * ey);
        if (len < 0.5) continue;
        const edge = { block: b, x, y, ux: ex / len, uy: ey / len, len };
        let last = Number.NaN;
        for (let d = 0; ; d = Math.min(len, d + CELL / 3)) {
          const key = this.key(x + edge.ux * d, y + edge.uy * d);
          if (key !== last) {
            const list = this.cells.get(key);
            if (!list) this.cells.set(key, [edge]);
            else if (list[list.length - 1] !== edge) list.push(edge);
            last = key;
          }
          if (d === len) break;
        }
      }
    }
  }

  /** The block with a corner closest to a spot, however far that is. */
  closest(x: number, y: number): number {
    const { blocks } = this;
    let [best, least] = [0, Infinity];
    for (let b = 0; b < blocks.kind.length; b++) {
      for (let i = blocks.start[b] as number; i < (blocks.start[b + 1] as number); i++) {
        const [ex, ey] = [(blocks.xy[i * 2] as number) - x, (blocks.xy[i * 2 + 1] as number) - y];
        const far = ex * ex + ey * ey;
        if (far < least) [best, least] = [b, far];
      }
    }
    return best;
  }
  private key(x: number, y: number): number {
    return Math.floor(x / CELL) * 1_000_003 + Math.floor(y / CELL);
  }

  /**
   * The kerb next to x, y on a road that runs along dx, dy and is `half` metres wide to each side.
   * `side`: 1 is to the left of that direction, -1 to the right. Null without `long` metres of
   * pavement on one piece, such as on a corner or along the water.
   */
  beside(
    x: number,
    y: number,
    dx: number,
    dy: number,
    side: number,
    half: number,
    long: number,
  ): Pick<Kerbside, "x" | "y" | "dx" | "dy" | "block"> | null {
    const [qx, qy] = [x - dy * side * half, y + dx * side * half];
    let best: Edge | null = null;
    let least = OFF;
    let far = 0;
    for (const i of [-OFF, OFF]) {
      for (const j of [-OFF, OFF]) {
        for (const e of this.cells.get(this.key(qx + i, qy + j)) ?? []) {
          // A block lies to the left of its own edges, so on the left its edge runs along with the road.
          if ((e.ux * dx + e.uy * dy) * side < 0.9) continue;
          const t = (qx - e.x) * e.ux + (qy - e.y) * e.uy;
          if (t < -0.5 || t > e.len + 0.5) continue;
          const off = Math.abs((qy - e.y) * e.ux - (qx - e.x) * e.uy);
          if (off < least) [least, best, far] = [off, e, t];
        }
      }
    }
    if (!best) return null;
    const { ux, uy, block } = best;
    const [kx, ky] = [best.x + ux * far, best.y + uy * far];
    const isOn = this.lands.get(block) ?? holder(polyAt(this.blocks, block));
    this.lands.set(block, isOn);
    for (const d of [-long / 2, 0, long / 2]) {
      const at = (inland: number): [number, number] => [
        kx + ux * d - uy * inland,
        ky + uy * d + ux * inland,
      ];
      if (!isOn(...at(1.8)) || isOn(...at(-1.8))) return null;
    }
    return { x: kx, y: ky, dx: ux, dy: uy, block };
  }
}
