/** Who did best and worst on a day, and what everybody is remembered by at the end of a run: for the report. No screen. */
import type { Row, Tally } from "../../play/run";

/** Something to be proud of, or not. */
export interface Award {
  title: string;
  who: string;
  /** Which seat's colour it gets. */
  id: string;
  value: string;
}
const dollars = (n: number) => `$${n.toLocaleString("en")}`;
const times = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
type Prize = readonly [title: string, part: keyof Tally, value: (n: number) => string];
const BEST: readonly Prize[] = [
  ["Biggest haul", "haul", dollars],
  ["Earned most", "earned", dollars],
  ["Best combo", "combo", (n) => `×${n / 100}`],
  ["Longest jump", "jump", (n) => `${(n / 10).toFixed(1)} s`],
  ["Ran most errands", "hits", (n) => times(n, "job", "jobs")],
];
const WORST: readonly Prize[] = [
  ["Most money lost", "lost", dollars],
  ["Worst driver", "crashes", (n) => times(n, "crash", "crashes")],
  ["On the ground", "downs", (n) => times(n, "time", "times")],
  ["Friend of the police", "arrests", (n) => times(n, "arrest", "arrests")],
];
const give = (prizes: readonly Prize[], rows: readonly Row[]): Award[] =>
  prizes.flatMap(([title, part, value]) => {
    const [top] = [...rows].sort((a, b) => b[part] - a[part]);
    // Nobody gets anything for nothing.
    if (!top || top[part] <= 0) return [];
    return [{ title, who: top.name, id: top.id, value: value(top[part]) }];
  });
export const best = (rows: readonly Row[]): Award[] => give(BEST, rows);
export const worst = (rows: readonly Row[]): Award[] => give(WORST, rows);
/** One thing for everybody, at the end of the run: what they did more of than the others, compared with all of them. */
export function highlights(rows: readonly Row[]): Award[] {
  const prizes = [...BEST, ...WORST];
  return rows.map((row) => {
    const parts = prizes.map((prize) => {
      const all = rows.reduce((sum, o) => sum + o[prize[1]], 0);
      return { prize, share: all > 0 ? row[prize[1]] / all : 0 };
    });
    const top = parts.reduce((a, b) => (b.share > a.share + 1e-9 ? b : a));
    const [title, part, value] = top.share > 0 ? top.prize : (BEST[1] as Prize);
    return { title, who: row.name, id: row.id, value: value(row[part]) };
  });
}
