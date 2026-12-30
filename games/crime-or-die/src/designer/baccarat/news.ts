/** What somebody who is new at a baccarat table is told, one thing at a time and only when it is there to do. Pure. */
import type { Side, Way } from "../../casino/baccarat";

/**
 * - side: closest to 9, and where a chip goes. bank: that they are the bank. bend: how a card opens. count: only the last digit.
 * - price: what they can do halfway. card: when to take a third one. on: double or nothing.
 */
const ALL = ["side", "bank", "bend", "count", "price", "card", "on"] as const;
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
  /** Their chips can go down, the card is in their hand, they choose, or they say whether they go on. */
  bets: boolean;
  bends: boolean;
  chooses: boolean;
  holds: boolean;
  /** They can take what their bet is worth. */
  prices: boolean;
  /** Dollars that they have on the table. */
  sum: number;
  /** A hand of two open cards that comes over 9 when you add it up, on this side. Null: there is none. */
  over: Side | null;
}
/** The one thing to say now, or null: they know it all, or there is nothing to do. */
export function newsNow(knows: readonly News[], now: Now): News | null {
  const fresh = (one: News) => (knows.includes(one) ? null : one);
  if (now.bets) return now.sum > 0 ? null : fresh(now.way === "bank" ? "bank" : "side");
  if (now.over !== null && fresh("count")) return "count";
  if (now.chooses) return fresh("card");
  if (now.holds) return fresh("on");
  // How a card opens comes first, and the price only with the card after it.
  if (now.bends) return fresh("bend") ?? (now.prices ? fresh("price") : null);
  return null;
}

/** First what it is about, and then the rest. `sum` and `left`: of the hand that comes over 9, in full and what counts of it. */
export function newsText(
  news: News,
  { sum, left }: { sum: number; left: number },
): [string, string] {
  switch (news) {
    case "side":
      return ["Closest to 9 wins.", "Tap who you think that is. Both win just as often."];
    case "bank":
      return [
        "You are the bank.",
        "Every time you win, what you put in doubles. Closest to 9 wins.",
      ];
    case "bend":
      return ["Pull an edge to the middle.", "Slowly: you see it pip by pip. Or tap it."];
    case "count":
      return [
        "Only the last digit counts.",
        `This is ${sum}, so ${left}. Pictures are 0, an ace is 1.`,
      ];
    case "price":
      return ["You can stop now.", "Take what your bet is worth, or put as much again on it."];
    case "card":
      return ["4 or less? One more card.", "6 or 7? Stay. The buttons say how often it wins."];
    case "on":
      return ["Go on: double or nothing.", "Or take it, and it is yours. How long do you dare?"];
  }
}
