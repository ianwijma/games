/**
 * Small things to go for, three at a time. When you did one, the next of the list takes its place. They are
 * always in the same order, from one that shows you something to one that takes weeks, so luck gives nobody
 * a goal that is too hard.
 */
import type { Drive, Told } from "@games/road";

/** What a drive did so far, as far as goals look at it. */
export interface Tally {
  metres: number;
  /** Metres since the last scrape. */
  clean: number;
  points: number;
  /** The most km/h. */
  speed: number;
  misses: number;
  /** The longest row of near misses, and how many were by a hair. */
  chain: number;
  hairs: number;
  /** Times that the police gave up, and trucks that you passed. */
  shaken: number;
  trucks: number;
  /** Metres on the road of today. */
  today: number;
}
export type Kind = keyof Tally;
export const newTally = (): Tally => ({
  ...{ metres: 0, clean: 0, points: 0, speed: 0, misses: 0 },
  ...{ chain: 0, hairs: 0, shaken: 0, trucks: 0, today: 0 },
});

/** After every step. `from`: where the last scrape was, which this gives back. */
export function count(
  tally: Tally,
  drive: Drive,
  told: readonly Told[],
  today: boolean,
  from: number,
) {
  let last = from;
  for (const t of told) {
    if (t.what === "near") {
      tally.misses++;
      tally.chain = Math.max(tally.chain, t.chain);
      if (t.grade === 3) tally.hairs++;
    } else if (t.what === "pass" && t.kind === "truck") tally.trucks++;
    else if (t.what === "free") tally.shaken++;
    else if (t.what === "scrape") last = drive.far;
  }
  tally.metres = Math.floor(drive.far);
  tally.points = Math.floor(drive.points);
  tally.speed = Math.max(tally.speed, Math.round(drive.speed * 3.6));
  tally.clean = Math.max(tally.clean, Math.floor(drive.far - last));
  if (today) tally.today = tally.metres;
  return last;
}

export interface Goal {
  kind: Kind;
  /** So much of it, in one drive. */
  n: number;
  /** Metres that it adds to what you drove. */
  gives: number;
}
const some = (gives: number, list: readonly (readonly [Kind, number])[]): Goal[] =>
  list.map(([kind, n]) => ({ kind, n, gives }));
export const GOALS: readonly Goal[] = [
  ...some(500, [
    ["misses", 1],
    ["metres", 500],
    ["chain", 2],
    ["trucks", 2],
    ["today", 500],
    ["points", 1500],
    ["misses", 5],
    ["speed", 230],
  ]),
  ...some(1000, [
    ["shaken", 1],
    ["chain", 4],
    ["metres", 1500],
    ["hairs", 1],
    ["points", 5000],
    ["clean", 1200],
    ["trucks", 6],
    ["today", 1500],
    ["speed", 260],
    ["chain", 7],
  ]),
  ...some(2000, [
    ["misses", 15],
    ["metres", 2500],
    ["hairs", 3],
    ["points", 12000],
    ["clean", 2500],
    ["shaken", 2],
    ["today", 3000],
    ["chain", 12],
    ["speed", 290],
    ["trucks", 15],
  ]),
  ...some(4000, [
    ["points", 25000],
    ["metres", 4000],
    ["hairs", 6],
    ["misses", 40],
    ["chain", 20],
    ["clean", 4000],
    ["points", 50000],
    ["metres", 6000],
  ]),
];

const big = (n: number) => n.toLocaleString("en");
export function textOf({ kind, n }: Goal): string {
  switch (kind) {
    case "misses":
      return n === 1 ? "Just miss a car" : `Just miss ${n} cars in one drive`;
    case "chain":
      return `${n} near misses in a row`;
    case "hairs":
      return n === 1 ? "Miss a car by a hair" : `Miss ${n} cars by a hair in one drive`;
    case "metres":
      return `Drive ${big(n)} m`;
    case "clean":
      return `Drive ${big(n)} m without a scrape`;
    case "today":
      return `Drive ${big(n)} m on the road of today`;
    case "points":
      return `Get ${big(n)} points`;
    case "speed":
      return `Drive ${n} km/h`;
    case "shaken":
      return n === 1
        ? "Get away from the police"
        : `Get away from the police ${n} times in one drive`;
    case "trucks":
      return `Pass ${n} trucks in one drive`;
  }
}

/** The three that are open now, as places in the list. `done`: the places of those that you did. */
export function open(done: readonly number[]): number[] {
  const all = new Set(done);
  return GOALS.map((_, i) => i)
    .filter((i) => !all.has(i))
    .slice(0, 3);
}
/** Which of the open ones this drive did. The next ones only begin to count in the next drive. */
export const doneBy = (tally: Tally, done: readonly number[]): number[] =>
  open(done).filter((i) => {
    const goal = GOALS[i];
    return goal !== undefined && tally[goal.kind] >= goal.n;
  });
