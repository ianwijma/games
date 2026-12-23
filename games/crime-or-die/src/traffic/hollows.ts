/**
 * Ground that lies below the street: storm drains with their sloping sides and ramps, river banks and
 * quarries. The map keeps for every corner how deep it lies, so between them it is a plane you stand on.
 */
import { type City, FADES, PATH, polyAt, SUNK } from "../map/index";

/** How high the ground is, counted from the street, and how much it rises per metre each way. */
export interface Surface {
  z: number;
  gx: number;
  gy: number;
}
interface Piece {
  x: number[];
  y: number[];
  z: number[];
  box: [number, number, number, number];
}
/** A river and its banks look lower, but you swim and climb out at street level. */
const AT_STREET = new Set<number>([PATH.river, PATH.bank, PATH.stones]);
const CELL = 40;

export class Hollows {
  private readonly cells = new Map<string, Piece[]>();

  constructor(city: City) {
    for (const { paths } of city.islands) {
      for (let i = 0; i < paths.kind.length; i++) {
        const kind = paths.kind[i] as number;
        if (!SUNK.includes(kind) || AT_STREET.has(kind)) continue;
        const { x, y, tag } = polyAt(paths, i);
        const box: Piece["box"] = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
        const piece = { x, y, z: tag.map((t) => -(t % FADES) / 4), box };
        for (let c = Math.floor(box[0] / CELL); c <= Math.floor(box[2] / CELL); c++) {
          for (let r = Math.floor(box[1] / CELL); r <= Math.floor(box[3] / CELL); r++) {
            const list = this.cells.get(`${c},${r}`);
            if (list) list.push(piece);
            else this.cells.set(`${c},${r}`, [piece]);
          }
        }
      }
    }
  }

  /** The one on top counts, as in the picture. Null where the ground lies at street level. */
  at(x: number, y: number): Surface | null {
    const list = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
    if (!list) return null;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i] as Piece;
      if (x < p.box[0] || x > p.box[2] || y < p.box[1] || y > p.box[3]) continue;
      const found = within(p, x, y);
      if (found) return found;
    }
    return null;
  }
}

/** Drawn as a fan of triangles round the first corner, so it is measured as one too. */
function within({ x, y, z }: Piece, px: number, py: number): Surface | null {
  const [ax, ay, az] = [x[0] as number, y[0] as number, z[0] as number];
  for (let k = 1; k + 1 < x.length; k++) {
    const [bx, by] = [(x[k] as number) - ax, (y[k] as number) - ay];
    const [cx, cy] = [(x[k + 1] as number) - ax, (y[k + 1] as number) - ay];
    const area = bx * cy - by * cx;
    if (Math.abs(area) < 1e-6) continue;
    const [qx, qy] = [px - ax, py - ay];
    const u = (qx * cy - qy * cx) / area;
    const v = (bx * qy - by * qx) / area;
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
    const [zb, zc] = [(z[k] as number) - az, (z[k + 1] as number) - az];
    return {
      z: az + u * zb + v * zc,
      gx: (zb * cy - zc * by) / area,
      gy: (zc * bx - zb * cx) / area,
    };
  }
  return null;
}
