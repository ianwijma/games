/**
 * A floor drawn as text. One character is a metre, seen from above with the street at the bottom, and what a
 * character means is for whoever uses it. A plan stretches to the building it goes in: empty floor, long walls and
 * long counters get longer or shorter, and everything else stays as it was drawn. No screen.
 */
import type { Rect } from "./layout";

export type Plan = readonly string[];

/** Empty floor. */
export const FREE = ".";
/** What can be any length, as long as more of the same lies beside it. */
const RUNS = new Set("#=GVSMKtxUr");
/** The same where a garage door may get wider with its garage. */
const WITH_GATES = new Set([...RUNS, "Q"]);
/** Wide enough: from here on it does not matter which piece of floor gets longer. */
const WIDE = 8;
/** Floor narrower than this many metres stays as it is. The widest piece goes first, so this is only for a last bit. */
const LEAST = 2;

/** The columns of a plan as if they were its lines. */
export const turned = (plan: Plan): string[] =>
  Array.from({ length: plan[0]?.length ?? 0 }, (_, i) => plan.map((line) => line[i]).join(""));

/**
 * How well a line can be left out or come twice: as many metres as the narrowest piece of floor it runs through, or 0
 * when something in it has to stay as it is.
 */
function ease(lines: Plan, i: number, runs: ReadonlySet<string>): number {
  const line = lines[i] as string;
  let least = WIDE;
  for (let k = 0; k < line.length; k++) {
    const c = line[k] as string;
    const same = (j: number) => lines[j]?.[k] === c;
    if (c !== FREE) {
      if (!runs.has(c) || !(same(i - 1) || same(i + 1))) return 0;
      continue;
    }
    let [from, to] = [i, i];
    while (same(from - 1)) from--;
    while (same(to + 1)) to++;
    least = Math.min(least, to - from + 1);
  }
  return least;
}

/**
 * As many lines as asked, by the lines between `from` and `to` that can change. What comes back is which line of the
 * plan each of them was. Null: it cannot be done.
 */
function fit(plan: Plan, goal: number, from: number, to: number, runs = RUNS): number[] | null {
  const lines = [...plan];
  const was = lines.map((_, i) => i);
  let end = to;
  while (lines.length !== goal) {
    const more = lines.length < goal;
    let [best, most] = [-1, more ? 0 : LEAST];
    for (let i = from; i < end; i++) {
      const own = ease(lines, i, runs);
      // The last of the best ones: then it changes on the side that lies furthest from the door.
      if (own > 0 && own >= most) [best, most] = [i, own];
    }
    if (best < 0) return null;
    if (more) {
      lines.splice(best, 0, lines[best] as string);
      was.splice(best, 0, was[best] as number);
    } else {
      lines.splice(best, 1);
      was.splice(best, 1);
    }
    end += more ? 1 : -1;
  }
  return was;
}
const only = (plan: Plan, lines: readonly number[]) => lines.map((i) => plan[i] as string);

/**
 * The same plan so many metres wide and deep. `behind`: only this many lines at the top may change, so nobody has to
 * walk further from the door. Null when it does not stretch that far.
 */
export function stretch(plan: Plan, wide: number, deep: number, behind: number): string[] | null {
  const lines = fit(plan, deep, 1, behind);
  if (!lines) return null;
  const upright = turned(only(plan, lines));
  const columns = fit(upright, wide, 1, upright.length - 1);
  return columns && turned(only(upright, columns));
}

/** Which line and which column of the plan every line and column of the new one was. */
export interface Fit {
  lines: readonly number[];
  columns: readonly number[];
}
export const fitted = (plan: Plan, { lines, columns }: Fit): string[] =>
  only(plan, lines).map((line) => columns.map((c) => line[c]).join(""));

/**
 * How all floors of a building stretch together, so the stairs stay above each other. The left and the right of column
 * `middle` stretch apart from each other, half of it each: then a door in the middle of the front stays there.
 */
export function fitFloors(
  floors: readonly Plan[],
  wide: number,
  deep: number,
  behind: number,
  middle: number,
): Fit | null {
  const [first] = floors;
  if (!first) return null;
  // Side by side a line counts for every floor, and on top of each other a column does.
  const lines = fit(
    first.map((_, i) => floors.map((f) => f[i]).join("")),
    deep,
    1,
    behind,
    WITH_GATES,
  );
  if (!lines) return null;
  const upright = turned(floors.flatMap((f) => only(f, lines)));
  const half = Math.floor(wide / 2);
  const left = fit(upright, upright.length + half - middle, 1, middle);
  if (!left) return null;
  const columns = fit(only(upright, left), wide, half, left.length - 1);
  return columns && { lines, columns: columns.map((c) => left[c] as number) };
}

/** Pieces of the same character, as rectangles. `line` and `column` count from the top left of the plan. */
export interface Patch extends Rect {
  what: string;
  line: number;
  column: number;
}
/** From a plan to metres in the room: `a` along the front, `b` inwards. */
export interface Scale {
  wide: number;
  deep: number;
  /** The left of the plan is the left end of the front, as somebody in the street sees it. */
  mirror: boolean;
}

/** The middle of a character, in metres. */
export function spotOf(plan: Plan, { wide, deep, mirror }: Scale, line: number, column: number) {
  const [across, down] = [plan[0]?.length ?? 1, plan.length];
  const at = mirror ? column : across - 1 - column;
  return { a: ((at + 0.5) * wide) / across, b: ((down - 1 - line + 0.5) * deep) / down };
}

/** Every piece of these characters. `flat`: each line on its own, as for chairs that stand back to back. */
export function patchesOf(plan: Plan, scale: Scale, what: string, flat = false): Patch[] {
  const [across, down] = [plan[0]?.length ?? 0, plan.length];
  const [sa, sb] = [scale.wide / across, scale.deep / down];
  const done = new Set<number>();
  const out: Patch[] = [];
  for (let line = 0; line < down; line++) {
    for (let column = 0; column < across; column++) {
      const c = plan[line]?.[column] as string;
      if (!what.includes(c) || done.has(line * across + column)) continue;
      const is = (l: number, k: number) => plan[l]?.[k] === c && !done.has(l * across + k);
      let end = column;
      while (is(line, end + 1)) end++;
      let last = line;
      const whole = (l: number) => {
        for (let k = column; k <= end; k++) if (!is(l, k)) return false;
        return true;
      };
      while (!flat && last + 1 < down && whole(last + 1)) last++;
      for (let l = line; l <= last; l++)
        for (let k = column; k <= end; k++) done.add(l * across + k);
      const [from, to] = scale.mirror ? [column, end] : [across - 1 - end, across - 1 - column];
      const rect = { a0: from * sa, a1: (to + 1) * sa };
      const b = { b0: (down - 1 - last) * sb, b1: (down - line) * sb };
      out.push({ ...rect, ...b, what: c, line, column });
    }
  }
  return out;
}

/** Everywhere somebody gets on foot from these characters, over everything `open` says yes to. */
export function reachable(plan: Plan, from: string, open: (c: string) => boolean): Set<string> {
  const seen = new Set<string>();
  const queue: [number, number][] = [];
  const add = (line: number, column: number) => {
    const c = plan[line]?.[column];
    const key = `${line},${column}`;
    if (c === undefined || seen.has(key) || !(open(c) || from.includes(c))) return;
    seen.add(key);
    queue.push([line, column]);
  };
  plan.forEach((text, line) => {
    [...text].forEach((c, column) => {
      if (from.includes(c)) add(line, column);
    });
  });
  for (let head = 0; head < queue.length; head++) {
    const [line, column] = queue[head] as [number, number];
    for (const [dl, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      add(line + dl, column + dc);
    }
  }
  return seen;
}
