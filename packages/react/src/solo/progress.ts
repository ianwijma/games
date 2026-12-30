/**
 * What brings somebody back to a game of short rounds that they play alone: a round of today, three goals at a time, and a shelf
 * with things that they do not have yet. Pure. It came out of No Brakes; a game brings its own lists.
 */

/** The date as the clock of the device has it: 2026-12-30. */
export function dayOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
/** The number of a day: the same for everybody. Another `name` or another way to count is another round for everybody. */
export function seedOf(name: string, day: string): number {
  let seed = 2166136261;
  for (const c of `${name} ${day}`) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  return seed;
}

/**
 * Something to go for in one round. `gives`: what it adds to what you have in all. What somebody did is kept as places in the list,
 * so a list may only grow at its end.
 */
export interface Goal<Kind extends string = string> {
  kind: Kind;
  n: number;
  gives: number;
}
/** The three that are open now, as places in the list. `done`: the places of those that you did. */
export function openGoals(list: readonly Goal[], done: readonly number[]): number[] {
  const all = new Set(done);
  return list
    .map((_, i) => i)
    .filter((i) => !all.has(i))
    .slice(0, 3);
}
/** Which of the open ones this round did. One that only opens because of another does not count before the next round. */
export const doneGoals = <Kind extends string>(
  list: readonly Goal<Kind>[],
  tally: Readonly<Record<Kind, number>>,
  done: readonly number[],
): number[] =>
  openGoals(list, done).filter((i) => {
    const goal = list[i];
    return goal !== undefined && tally[goal.kind] >= goal.n;
  });

/**
 * Something on the shelf. It is yours from `at` on, counted over everything that you ever played. What somebody has follows from
 * that number, so an `at` may only go down: then nobody loses anything.
 */
export interface Prize {
  id: string;
  name: string;
  at: number;
}
/** What became yours when you went from so much to so much, the nearest first. */
export const wonBetween = <P extends Prize>(list: readonly P[], from: number, to: number): P[] =>
  list.filter(({ at }) => at > from && at <= to).sort((a, b) => a.at - b.at);
/** The next one, or null when you have everything. */
export const nextAfter = <P extends Prize>(list: readonly P[], much: number): P | null =>
  list.filter(({ at }) => at > much).sort((a, b) => a.at - b.at)[0] ?? null;

/** Numbers as somebody says them. */
export const big = (n: number): string => n.toLocaleString("en");
