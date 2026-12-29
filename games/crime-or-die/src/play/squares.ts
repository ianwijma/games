/**
 * The floor of a shop or of one floor of a building as squares that burn one by one (feedback 221 to 224): which ones there
 * are, what stands on each, which walls are between two of them, and where stairs go up. The same on every device. No screen.
 */
import type { Point, Rect, Room } from "../shops/layout";
import type { Lift } from "../shops/mall";
import { floorIn, type Piece } from "../shops/pieces";
import type { Unit } from "../shops/units";

/** About so many metres from one side of a square to the other. */
const SIDE = 2;
/** Metres from a square to something that still feels the heat of it. */
const FEELS = 0.3;

export interface Square extends Rect {
  /** Its name in the list of what is gone, from the moment it burns. */
  key: string;
  col: number;
  row: number;
}
/** A square with all that a fire has to know about it. */
export interface Hot extends Square {
  mid: Point;
  /** The squares beside it, and the walls in between. */
  next: { to: Hot; walls: Piece[] }[];
  /** What stands on it, and the walls along it. */
  holds: Piece[];
  /** Just past its sides where this room has no floor: there can be another shop. */
  past: Point[];
  /** Stairs up that begin here. */
  stairs: Lift[];
}

const has = ({ a0, a1, b0, b1 }: Rect, { a, b }: Point) => a > a0 && a < a1 && b > b0 && b < b1;

/** In how many squares a room goes, along its front and inwards. */
const sizeOf = ({ wide, deep }: Pick<Room, "wide" | "deep">) => {
  const [cols, rows] = [wide, deep].map((v) => Math.max(1, Math.round(v / SIDE))) as [
    number,
    number,
  ];
  return { cols, rows, long: wide / cols, far: deep / rows };
};

/** All of the floor of a room where somebody can be. None in a safehouse: nothing burns there. */
export function squaresOf(unit: Pick<Unit, "key" | "mall">, room: Room): Square[] {
  if (unit.mall?.den) return [];
  const { cols, rows, long, far } = sizeOf(room);
  const [within, floor] = [floorIn(room), room.halls?.floor];
  const out: Square[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const mid = { a: (col + 0.5) * long, b: (row + 0.5) * far };
      if (!within.some((r) => has(r, mid)) || (floor && !floor.some((r) => has(r, mid)))) continue;
      const rect = { a0: col * long, a1: (col + 1) * long, b0: row * far, b1: (row + 1) * far };
      out.push({ ...rect, key: `char:${unit.key}:${col}_${row}`, col, row });
    }
  }
  return out;
}

/** The same squares, for the fire. */
export function hotOf(unit: Unit, room: Room, pieces: readonly Piece[]): Hot[] {
  const { cols, rows, long, far } = sizeOf(room);
  const all = squaresOf(unit, room).map((s): Hot => {
    const mid = { a: (s.a0 + s.a1) / 2, b: (s.b0 + s.b1) / 2 };
    return { ...s, mid, next: [], holds: [], past: [], stairs: [] };
  });
  const grid = new Map(all.map((s) => [s.row * cols + s.col, s]));
  const at = (col: number, row: number) =>
    col < 0 || row < 0 || col >= cols || row >= rows ? undefined : grid.get(row * cols + col);
  for (const s of all) {
    for (const [da, db] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const to = at(s.col + da, s.row + db);
      if (to) s.next.push({ to, walls: [] });
      else {
        const [a, b] = [s.mid.a + da * (long / 2 + 1), s.mid.b + db * (far / 2 + 1)];
        s.past.push({ a, b });
      }
    }
  }
  for (const p of pieces) {
    const [c0, c1] = [Math.floor(p.a0 / long) - 1, Math.floor(p.a1 / long) + 1];
    const [r0, r1] = [Math.floor(p.b0 / far) - 1, Math.floor(p.b1 / far) + 1];
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const s = at(col, row);
        if (!s) continue;
        const along = p.a0 < s.a1 + FEELS && p.a1 > s.a0 - FEELS;
        if (along && p.b0 < s.b1 + FEELS && p.b1 > s.b0 - FEELS) s.holds.push(p);
        if (!p.wall) continue;
        for (const { to, walls } of s.next) {
          const [a0, a1] = [Math.min(s.mid.a, to.mid.a), Math.max(s.mid.a, to.mid.a)];
          const [b0, b1] = [Math.min(s.mid.b, to.mid.b), Math.max(s.mid.b, to.mid.b)];
          if (p.a0 <= a1 && p.a1 >= a0 && p.b0 <= b1 && p.b1 >= b0) walls.push(p);
        }
      }
    }
  }
  const level = unit.mall?.level ?? 0;
  for (const lift of room.halls?.lifts ?? []) {
    if (lift.to > level) closestTo(all, lift)?.stairs.push(lift);
  }
  return all;
}

/** The square that a spot in the room is on, or the closest one to it. */
export function closestTo<T extends Square>(all: readonly T[], { a, b }: Point): T | null {
  let [best, least] = [null as T | null, Number.POSITIVE_INFINITY];
  for (const s of all) {
    const off = Math.hypot((s.a0 + s.a1) / 2 - a, (s.b0 + s.b1) / 2 - b);
    if (off < least) [best, least] = [s, off];
  }
  return best;
}
