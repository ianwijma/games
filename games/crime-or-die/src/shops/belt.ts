/**
 * The belt of a sushi train: an island in the middle of the shop with the cooks in it, a belt with plates
 * along its edge, and stools all round. The island comes in several shapes. Pure: `draw/room.ts` draws it.
 */
import type { Rng } from "../map/index";
import type { Point, Rect, Stand } from "./layout";

export interface Belt {
  shape: string;
  /** What the island covers, as rectangles. Nobody walks there. */
  cells: Rect[];
  /** The middle of the belt, corner after corner. It is closed. */
  path: Point[];
  long: number;
  /** Where the guests sit, with their face to the belt, and where the cooks stand. */
  stools: Stand[];
  cooks: Stand[];
}

/** Seen from above, with the door at the top. Every one is in one piece and has no hole. */
const SHAPES: Record<string, string[]> = {
  loop: ["##"],
  u: ["#.#", "###"],
  n: ["###", "#.#"],
  t: ["###", ".#."],
  l: ["#..", "###"],
  cross: [".#.", "###", ".#."],
  s: ["##.", ".##"],
  h: ["#.#", "###", "#.#"],
  // For the lucky ones with a very wide shop.
  w: ["#.#.#", "#####"],
  fish: ["###.#", "#####", "###.#"],
};
/** Metres one square of a shape is at least, so you can sit in a corner of it, and at most. */
const [LEAST, MOST] = [2.5, 4];
/** From the edge of the island to the middle of the belt, and from that edge to a stool. */
const [INSET, SEAT] = [0.5, 0.4];

/** Puts an island in a free piece of floor, or null when it is too small. */
export function beltIn(free: Rect, rng: Rng): Belt | null {
  const [wide, deep] = [free.a1 - free.a0, free.b1 - free.b0];
  const step = (room: number, count: number) => Math.min(MOST, Math.floor((room / count) * 2) / 2);
  const fits = Object.entries(SHAPES).flatMap(([shape, rows]) => {
    const [ka, kb] = [step(wide, rows[0]?.length ?? 1), step(deep, rows.length)];
    return ka >= LEAST && kb >= LEAST ? [{ shape, rows, ka, kb }] : [];
  });
  const pick = fits[rng.int(Math.max(1, fits.length))];
  if (!pick) return null;
  const { shape, ka, kb } = pick;
  const flip = rng.next() < 0.5;
  const rows = pick.rows.map((r) => (flip ? [...r].reverse().join("") : r));
  const cols = rows[0]?.length ?? 1;
  const half = (v: number) => Math.round(v * 2) / 2;
  const a0 = free.a0 + half((wide - cols * ka) / 2);
  const b0 = free.b0 + half((deep - rows.length * kb) / 2);
  const full = (i: number, j: number) => rows[j]?.[i] === "#";

  const cells: Rect[] = [];
  const cooks: Stand[] = [];
  /** The edges round it, with the island on the right of each. By where they begin. */
  const edges = new Map<string, [number, number]>();
  rows.forEach((row, j) => {
    [...row].forEach((c, i) => {
      if (c !== "#") return;
      const [x, y] = [a0 + i * ka, b0 + j * kb];
      cells.push({ a0: x, a1: x + ka, b0: y, b1: y + kb });
      if ((i + j) % 2 === 0) {
        const db = j < rows.length / 2 ? -1 : 1;
        cooks.push({ a: x + ka / 2, b: y + kb / 2, da: 0, db });
      }
      if (!full(i, j - 1)) edges.set(`${i},${j}`, [i + 1, j]);
      if (!full(i + 1, j)) edges.set(`${i + 1},${j}`, [i + 1, j + 1]);
      if (!full(i, j + 1)) edges.set(`${i + 1},${j + 1}`, [i, j + 1]);
      if (!full(i - 1, j)) edges.set(`${i},${j + 1}`, [i, j]);
    });
  });

  // Follow them round, and leave out the points where it goes straight on.
  const [first] = edges.keys();
  const corners: [number, number][] = [];
  let at = (first as string).split(",").map(Number) as [number, number];
  for (let k = 0; k < edges.size; k++) {
    corners.push(at);
    at = edges.get(`${at[0]},${at[1]}`) as [number, number];
  }
  const n = corners.length;
  const way = (k: number): [number, number] => {
    const [pi, pj] = corners[(k + n) % n] as [number, number];
    const [qi, qj] = corners[(k + 1 + n) % n] as [number, number];
    return [Math.sign(qi - pi), Math.sign(qj - pj)];
  };
  const path: Point[] = [];
  const stools: Stand[] = [];
  corners.forEach(([i, j], k) => {
    const [before, after] = [way(k - 1), way(k)];
    const turns = before[0] !== after[0] || before[1] !== after[1];
    // Inwards is to the right of the way it goes: (-db, da).
    if (turns) {
      path.push({
        a: a0 + i * ka + (-before[1] - after[1]) * INSET,
        b: b0 + j * kb + (before[0] + after[0]) * INSET,
      });
    }
    const [da, db] = after;
    const size = da !== 0 ? ka : kb;
    const count = Math.floor(size / 1.2);
    for (let s = 0; s < count; s++) {
      const t = ((s + 0.5) / count) * size;
      stools.push({
        a: a0 + i * ka + da * t + db * SEAT,
        b: b0 + j * kb + db * t - da * SEAT,
        da: -db,
        db: da,
      });
    }
  });
  // In an inner corner two seats would be in each other.
  const free_ = stools.filter((s, k) =>
    stools.slice(0, k).every((o) => Math.hypot(o.a - s.a, o.b - s.b) > 0.9),
  );
  const long = path.reduce((sum, p, k) => {
    const q = path[(k + 1) % path.length] as Point;
    return sum + Math.abs(q.a - p.a) + Math.abs(q.b - p.b);
  }, 0);
  return { shape, cells, path, long, stools: free_, cooks };
}

/** Where something is that rode so many metres along the belt, and which way it goes. */
export function onBelt(belt: Belt, metres: number): Stand {
  const { path, long } = belt;
  let left = ((metres % long) + long) % long;
  for (let k = 0; k < path.length; k++) {
    const [p, q] = [path[k] as Point, path[(k + 1) % path.length] as Point];
    const size = Math.abs(q.a - p.a) + Math.abs(q.b - p.b);
    if (left <= size) {
      const [da, db] = [(q.a - p.a) / size, (q.b - p.b) / size];
      return { a: p.a + da * left, b: p.b + db * left, da, db };
    }
    left -= size;
  }
  return { ...(path[0] as Point), da: 1, db: 0 };
}
