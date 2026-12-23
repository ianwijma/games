/**
 * The shape of the halls of a mall. Small ones have one hall from end to end, others a square in the middle
 * of it, and deep ones two halls round a core with shops on both sides. Doors and escalators lie the same in
 * all of them. One floor has a food court: counters along the walls, and one field of tables between them.
 */
import type { Rect } from "./layout";

export type MallShape = "straight" | "square" | "loop";
/** A row of shops beside a hall. */
export interface Row {
  a0: number;
  a1: number;
  /** Where its fronts are, how deep it is, and whether it looks at the back of the building. */
  edge: number;
  deep: number;
  flip: boolean;
}
export interface MallPlan {
  shape: MallShape;
  /** Everywhere you walk between the shops: halls, the square, passages and ways to the doors. */
  floors: Rect[];
  /** The long halls, to put things in the middle of. */
  halls: Rect[];
  ways: Rect[];
  rows: Row[];
  /** The field of tables, and the rows with counters along it. */
  food: { tables: Rect[]; counters: Row[] } | null;
}

/** Metres: half the square with the escalators, a passage past the core, and the depth of a core row. */
const [SQUARE, PASSAGE, CORE] = [14, 7, 12];
/** Metres wide a food court is, and how deep its counters are. */
const FOOD = 24;
export const COUNTER = 5.5;

export function shapeOf(wide: number, deep: number, seed: number): MallShape {
  // Less deep, and the food court behind the loop has no room for one row of tables.
  if (deep >= 66 && wide >= 84) return "loop";
  return deep >= 46 && wide >= 74 && seed % 3 !== 0 ? "square" : "straight";
}

/** Where people come in from the street, along the front and at the back. */
export const waysIn = (wide: number): { front: number[]; back: number } => ({
  front: wide > 85 ? [wide * 0.3, wide * 0.7] : [wide / 2],
  back: wide / 2,
});

export function planOf(
  wide: number,
  deep: number,
  shape: MallShape,
  { street, food }: { street: boolean; food: boolean },
): MallPlan {
  // On half metres, so everything lies on the grid of the room.
  const middle = Math.round(deep) / 2;
  const mid = wide / 2;
  const halls: Rect[] = [];
  const floors: Rect[] = [];
  const rows: Row[] = [];
  /** The hall the front doors lead to, and the one of the back door. */
  let [near, far] = [0, deep];
  if (shape === "loop") {
    const outer = Math.round((deep - 2 * PASSAGE - 2 * CORE) / 2);
    const [b0, b1] = [outer, Math.round(deep) - outer];
    halls.push({ a0: 0, a1: wide, b0, b1: b0 + PASSAGE });
    halls.push({ a0: 0, a1: wide, b0: b1 - PASSAGE, b1 });
    floors.push(...halls);
    // Past the core at both ends, and the square in its middle.
    for (const [a0, a1] of [
      [0, PASSAGE],
      [wide - PASSAGE, wide],
      [mid - SQUARE, mid + SQUARE],
    ] as const) {
      floors.push({ a0, a1, b0, b1 });
    }
    rows.push({ a0: 0, a1: wide, edge: b0, deep: b0, flip: true });
    rows.push({ a0: 0, a1: wide, edge: b1, deep: deep - b1, flip: false });
    for (const [a0, a1] of [
      [PASSAGE, mid - SQUARE],
      [mid + SQUARE, wide - PASSAGE],
    ] as const) {
      const [p, q] = [b0 + PASSAGE, b1 - PASSAGE];
      rows.push({ a0, a1, edge: p, deep: (q - p) / 2, flip: false });
      rows.push({ a0, a1, edge: q, deep: (q - p) / 2, flip: true });
    }
    [near, far] = [b0, b1];
  } else {
    const half = Math.min(11, Math.max(7.6, deep * 0.17)) / 2;
    const [b0, b1] = [middle - half, middle + half];
    halls.push({ a0: 0, a1: wide, b0, b1 });
    floors.push(...halls);
    const out = shape === "square" ? Math.min(6, Math.max(0, middle - half - 10)) : 0;
    const cut: [number, number] = [mid - SQUARE, mid + SQUARE];
    if (out > 1) floors.push({ a0: cut[0], a1: cut[1], b0: b0 - out, b1: b1 + out });
    const parts: [number, number, number][] =
      out > 1
        ? [
            [0, cut[0], 0],
            [cut[0], cut[1], out],
            [cut[1], wide, 0],
          ]
        : [[0, wide, 0]];
    for (const [a0, a1, back] of parts) {
      rows.push({ a0, a1, edge: b0 - back, deep: b0 - back, flip: true });
      rows.push({ a0, a1, edge: b1 + back, deep: deep - b1 - back, flip: false });
    }
    [near, far] = [b0, b1];
  }

  const court: MallPlan["food"] = food ? { tables: [], counters: [] } : null;
  if (court) {
    // At the right end. Round one hall on both sides of it, in a loop only at the back.
    // In a narrow mall it begins where the square ends.
    const from = Math.max(
      wide - (shape === "loop" ? 34 : FOOD),
      shape === "square" ? mid + SQUARE : 0,
    );
    for (const row of [...rows]) {
      const outer = row.flip ? row.edge === near : row.edge === far;
      if (!outer || row.a1 < wide || (shape === "loop" && row.flip)) continue;
      row.a1 = from;
      const [b0, b1] = row.flip ? [0, row.edge] : [row.edge, deep];
      const inner = row.flip ? { b0: COUNTER, b1 } : { b0, b1: deep - COUNTER };
      court.tables.push({ a0: from, a1: wide, ...inner });
      floors.push({ a0: from, a1: wide, ...inner });
      const edge = row.flip ? COUNTER : deep - COUNTER;
      court.counters.push({ a0: from, a1: wide, edge, deep: COUNTER, flip: row.flip });
    }
  }

  const ways: Rect[] = [];
  if (street) {
    const { front, back } = waysIn(wide);
    const way = (a: number, b0: number, b1: number): Rect => ({ a0: a - 2.6, a1: a + 2.6, b0, b1 });
    ways.push(...front.map((a) => way(a, 0, near)), way(back, far, deep));
    // A way cuts the row it goes through in two.
    for (const w of ways) {
      for (const row of [...rows]) {
        const outer = w.b0 === 0 ? row.flip && row.edge <= near : !row.flip && row.edge >= far;
        if (!outer || w.a1 <= row.a0 || w.a0 >= row.a1) continue;
        rows.push({ ...row, a0: w.a1 });
        row.a1 = w.a0;
      }
    }
    floors.push(...ways);
  }
  return { shape, floors, halls, ways, rows: rows.filter((r) => r.a1 - r.a0 > 0.5), food: court };
}
