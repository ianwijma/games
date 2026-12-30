/**
 * Small things to go for, three at a time. They are always in the same order, from one that shows you something to one that takes
 * weeks, so luck gives nobody a goal that is too hard. What you did is kept as places in this list: only add at its end.
 */
import type { Round, Told } from "@games/bonk";
import { big, type Goal as GoalOf } from "@games/react/solo";

/** What a round did so far, as far as goals look at it. */
export interface Tally {
  points: number;
  bonks: number;
  /** Whole seconds, and those before the first one got out. */
  seconds: number;
  clean: number;
  /** Hit at the last moment, and how often in a row without one that was worth less. */
  lasts: number;
  streak: number;
  helmets: number;
  chiefs: number;
  /** Nurses who got out. */
  cured: number;
  /** Big ones, and the most people under one. */
  slams: number;
  under: number;
  /** Points in the round of today. */
  today: number;
}
export type Kind = keyof Tally;
export type Goal = GoalOf<Kind>;
export const newTally = (): Tally => ({
  ...{ points: 0, bonks: 0, seconds: 0, clean: 0, lasts: 0, streak: 0 },
  ...{ helmets: 0, chiefs: 0, cured: 0, slams: 0, under: 0, today: 0 },
});

/** After every step. `row`: how many in a row were at the last moment, which this gives back. */
export function count(
  tally: Tally,
  round: Round,
  told: readonly Told[],
  today: boolean,
  row: number,
): number {
  let last = row;
  for (const t of told) {
    if (t.what === "bonk") {
      if (t.who === "chief") tally.chiefs++;
      last = t.grade === 3 ? last + 1 : 0;
      if (t.grade === 3) tally.lasts++;
      tally.streak = Math.max(tally.streak, last);
    } else if (t.what === "helmet") tally.helmets++;
    else if (t.what === "cured") tally.cured++;
    else if (t.what === "slam") {
      tally.slams++;
      tally.under = Math.max(tally.under, t.hits.length);
      tally.chiefs += t.hits.filter((h) => h.who === "chief").length;
    } else if (t.what === "ouch") last = 0;
  }
  tally.points = round.points;
  tally.bonks = round.bonks;
  tally.seconds = Math.floor(round.time - round.begins);
  if (round.out === 0) tally.clean = tally.seconds;
  if (today) tally.today = round.points;
  return last;
}

const some = (gives: number, list: readonly (readonly [Kind, number])[]): Goal[] =>
  list.map(([kind, n]) => ({ kind, n, gives }));
export const GOALS: readonly Goal[] = [
  ...some(10, [
    ["lasts", 1],
    ["bonks", 25],
    ["slams", 1],
    ["cured", 1],
    ["points", 1_000],
    ["helmets", 3],
    ["today", 1_000],
    ["seconds", 45],
    ["under", 3],
  ]),
  ...some(25, [
    ["lasts", 4],
    ["chiefs", 1],
    ["points", 2_500],
    ["clean", 40],
    ["bonks", 75],
    ["slams", 2],
    ["streak", 2],
    ["today", 2_500],
    ["seconds", 75],
    ["under", 5],
  ]),
  ...some(50, [
    ["points", 5_000],
    ["lasts", 8],
    ["cured", 4],
    ["clean", 60],
    ["chiefs", 3],
    ["streak", 3],
    ["slams", 4],
    ["bonks", 150],
    ["today", 6_000],
    ["seconds", 105],
  ]),
  ...some(100, [
    ["points", 9_000],
    ["under", 7],
    ["lasts", 15],
    ["clean", 90],
    ["streak", 5],
    ["slams", 7],
    ["chiefs", 6],
    ["points", 14_000],
    ["seconds", 140],
    ["today", 12_000],
    ["points", 20_000],
  ]),
];

export function textOf({ kind, n }: Goal): string {
  switch (kind) {
    case "points":
      return `Get ${big(n)} points`;
    case "today":
      return `Get ${big(n)} points in the round of today`;
    case "bonks":
      return `Bonk ${n} heads in one round`;
    case "seconds":
      return `Keep going for ${n} seconds`;
    case "clean":
      return `Let nobody out for ${n} seconds`;
    case "lasts":
      return n === 1 ? "Hit somebody for 100" : `Hit ${n} for 100 in one round`;
    case "streak":
      return `Hit ${n} for 100 in a row`;
    case "helmets":
      return `Hit ${n} helmets off`;
    case "chiefs":
      return n === 1 ? "Bonk a chief" : `Bonk ${n} chiefs in one round`;
    case "cured":
      return n === 1 ? "Let a nurse out" : `Let ${n} nurses out in one round`;
    case "slams":
      return n === 1 ? "Push the big button" : `Push the big button ${n} times in one round`;
    case "under":
      return `Hit ${n} at once with the big one`;
  }
}
