/** What somebody who is new at a dice table is told, one thing at a time and only when it is there to do. Pure. */
import { boxField, FIRST, ONCE, SEVEN, waysOf } from "@games/tumble/craps";
import type { Way } from "../../casino/dice";

/**
 * - throw: how to throw. first, seven, box: what a chip there does.
 * - bet: where your one bet goes, at jump off. take: that they can stop now.
 */
const ALL = ["throw", "first", "seven", "box", "bet", "take"] as const;
export type News = (typeof ALL)[number];

export function newsFrom(text: string | null): News[] {
  try {
    const kept: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(kept) ? ALL.filter((one) => kept.includes(one)) : [];
  } catch {
    // Somebody else wrote there.
    return [];
  }
}

/** What they can do at this moment. */
export interface Now {
  way: Way;
  /** The dice are theirs, their chips can go down, or they can take their money. */
  yours: boolean;
  bets: boolean;
  takes: boolean;
  /** Dollars that they have on the table. */
  sum: number;
}
/** The one thing to say now, or null: they know it all, or there is nothing to do. */
export function newsNow(knows: readonly News[], { way, yours, bets, takes, sum }: Now) {
  const fresh = (one: News) => (knows.includes(one) ? null : one);
  if (takes) return fresh("take");
  if (yours) return fresh("throw");
  if (!bets) return null;
  if (way === "jump") return sum === 0 ? fresh("bet") : null;
  // The other fields only after their first chip: one thing at a time.
  return fresh("first") ?? (sum > 0 ? (fresh("seven") ?? fresh("box")) : null);
}
/** The field that it is about. A box beside the one of the number, close to the middle. */
export function fieldOf(news: News, point: number): number | null {
  if (news === "first" || news === "bet") return FIRST;
  if (news === "seven") return SEVEN;
  return news === "box" ? boxField(point === 8 ? 6 : 8) : null;
}

/** What nobody has to tell them any more once they put a chip there. */
export function putTells(way: Way, field: number): News[] {
  if (way === "jump") return ["bet"];
  if (field === SEVEN) return ["first", "seven"];
  return field > ONCE ? ["first", "box"] : ["first"];
}

/** How often this number comes before a 7, of a hundred times. */
export const chanceOf = (point: number): number =>
  Math.round((waysOf(point) / (waysOf(point) + 6)) * 100);
const aOf = (n: number): string => `${n === 8 ? "an" : "a"} ${n}`;
/** First what it is about, and then the rest. */
export function newsText(news: News, point: number): [string, string] {
  switch (news) {
    case "throw":
      return ["Hold the dice,", "shake them, and swipe up."];
    case "first":
      return [
        `Tap here if you think ${aOf(point)} comes before a 7.`,
        `It does ${chanceOf(point)} times in 100.`,
      ];
    case "seven":
      return ["Or here, for the 7.", `${100 - chanceOf(point)} times in 100, so it pays less.`];
    case "box":
      return ["A box pays every time", "that its number comes, until it is over."];
    case "bet":
      return ["Tap here to bet.", "Every throw makes it more, and a 7 takes it all."];
    case "take":
      return ["Enough? Take it.", "Or go on: 5 times in 6 it is no 7."];
  }
}
