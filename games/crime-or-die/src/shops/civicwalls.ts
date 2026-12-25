/**
 * The walls of a drawing, thinner than the signs they are made of. A wall runs through the middle of its signs, but the
 * outer ones lie along the edge of the building, and beside a door it goes on up to that door. No screen.
 */
import type { Rect } from "./layout";
import { type Patch, type Plan, patchesOf, type Scale } from "./plan";

const WALL = "#=";
/** What a wall goes on to: doors, bars, a mirror, a counter. */
const OPENING = "DBQedJVmGT";
/** How thick they are, as a part of a sign. */
export const THICK = 0.5;

/** From signs to metres: line and column count from the top left, and may lie between two signs. */
function measure(plan: Plan, { wide, deep, mirror }: Scale) {
  const [across, down] = [plan[0]?.length ?? 1, plan.length];
  const [sa, sb] = [wide / across, deep / down];
  return (l0: number, c0: number, l1: number, c1: number): Rect => {
    const [from, to] = mirror ? [c0, c1] : [across - c1, across - c0];
    return { a0: from * sa, a1: to * sa, b0: (down - l1) * sb, b1: (down - l0) * sb };
  };
}

const [less, more] = [(1 - THICK) / 2, (1 + THICK) / 2];
/** Where a wall lies across its sign: in the middle, or along the side that is outside. */
const lies = (before: string, after: string): [number, number] => {
  if (before === " ") return [0, THICK];
  return after === " " ? [1 - THICK, 1] : [less, more];
};
/** A window or a gate, as thick as the wall it is in. `flat`: in a wall along the front. */
export function inWall(plan: Plan, scale: Scale, p: Patch, flat: boolean): Rect {
  const char = (line: number, column: number) => plan[line]?.[column] ?? " ";
  const [across, down] = [plan[0]?.length ?? 1, plan.length];
  const long = Math.round(((p.a1 - p.a0) * across) / scale.wide);
  const high = Math.round(((p.b1 - p.b0) * down) / scale.deep);
  const { line, column } = p;
  const rect = measure(plan, scale);
  if (flat) {
    const [from, to] = lies(char(line - 1, column), char(line + 1, column));
    return rect(line + from, column, line + to, column + long);
  }
  const [from, to] = lies(char(line, column - 1), char(line, column + 1));
  return rect(line, column + from, line + high, column + to);
}

export function wallsOf(plan: Plan, scale: Scale): Rect[] {
  const char = (line: number, column: number) => plan[line]?.[column] ?? " ";
  const is = (line: number, column: number) => WALL.includes(char(line, column));
  const opens = (line: number, column: number) => OPENING.includes(char(line, column));
  const out: Rect[] = [];
  const rect = measure(plan, scale);
  const [across, down] = [plan[0]?.length ?? 0, plan.length];
  /** Pieces of wall one after the other, along the lines or along the columns. */
  const runs = (flat: boolean) => {
    const [rows, long] = flat ? [down, across] : [across, down];
    const at = (row: number, k: number): [number, number] => (flat ? [row, k] : [k, row]);
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < long; k++) {
        if (!is(...at(row, k))) continue;
        let end = k;
        while (end + 1 < long && is(...at(row, end + 1))) end++;
        const [before, after] = [at(row, k - 1), at(row, end + 1)];
        const alone = end === k;
        const between = alone && !opens(...before) && !opens(...after);
        // One that only goes the other way is there already.
        const other = is(...at(row - 1, k)) || is(...at(row + 1, k));
        if (!(between && other)) {
          const [l, c] = at(row, k);
          const side = flat
            ? lies(char(l - 1, c), char(l + 1, c))
            : lies(char(l, c - 1), char(l, c + 1));
          const [p0] = lies(char(...before), char(...at(row, k + 1)));
          const [, p1] = lies(char(...at(row, end - 1)), char(...after));
          const from = k + (opens(...before) ? 0 : alone ? (between ? less : p0) : p0);
          const to = end + (opens(...after) ? 1 : alone ? (between ? more : p1) : p1);
          out.push(
            flat
              ? rect(row + side[0], from, row + side[1], to)
              : rect(from, row + side[0], to, row + side[1]),
          );
        }
        k = end;
      }
    }
  };
  runs(true);
  runs(false);
  // Where four signs of wall lie in a square there is no gap between them.
  const blocks = plan.map((text, line) =>
    [...text]
      .map((_, c) =>
        is(line, c) && is(line + 1, c) && is(line, c + 1) && is(line + 1, c + 1) ? "R" : ".",
      )
      .join(""),
  );
  const [sa, sb] = [scale.wide / Math.max(1, across), scale.deep / Math.max(1, down)];
  const shift = scale.mirror ? 0.5 : -0.5;
  for (const p of patchesOf(blocks, scale, "R")) {
    out.push({
      a0: p.a0 + shift * sa,
      a1: p.a1 + shift * sa,
      b0: p.b0 - 0.5 * sb,
      b1: p.b1 - 0.5 * sb,
    });
  }
  return out;
}
