/**
 * Who the computer plays. Each of them has a habit, so after a while you know what to expect: always Small, a lot of
 * courage, or a bad liar. They only know what a friend in their chair would know. Pure.
 */
import type { Random } from "@games/game";
import { AWAY, BIG, chanceOn, dieField, guessPart, SMALL, sumOf, totalField } from "./odds";

export interface Guest {
  name: string;
  /** open: where their money goes at first. */
  likes: "small" | "big" | "total" | "die" | "any";
  /** open: they put it away when they have so many times what they began with. */
  enough: number;
  /** liar: how easily they lie and doubt. streak: how soon they dare. From 0 to 1. */
  brave: number;
}
export const CREW: readonly Guest[] = [
  { name: "Ada", likes: "small", enough: 3, brave: 0.2 },
  { name: "Boris", likes: "total", enough: 6, brave: 0.9 },
  { name: "Cas", likes: "die", enough: 1.6, brave: 0.4 },
  { name: "Dot", likes: "big", enough: 3, brave: 0.5 },
  { name: "Emil", likes: "any", enough: 2, brave: 0.7 },
  { name: "Fenna", likes: "total", enough: 4, brave: 0.3 },
  { name: "Gino", likes: "die", enough: 3, brave: 1 },
  { name: "Hild", likes: "small", enough: 1.5, brave: 0.1 },
  { name: "Igor", likes: "big", enough: 4, brave: 0.8 },
  { name: "Juno", likes: "any", enough: 3, brave: 0.5 },
  { name: "Kees", likes: "total", enough: 12, brave: 0.6 },
  { name: "Lola", likes: "die", enough: 2.2, brave: 0.9 },
  { name: "Milo", likes: "small", enough: 2, brave: 0.4 },
  { name: "Nora", likes: "big", enough: 1.6, brave: 0.2 },
  { name: "Otis", likes: "any", enough: 5, brave: 0.7 },
  { name: "Pia", likes: "total", enough: 3, brave: 0.5 },
  { name: "Quin", likes: "die", enough: 4, brave: 0.3 },
  { name: "Rosa", likes: "small", enough: 3, brave: 0.8 },
  { name: "Sven", likes: "big", enough: 2, brave: 0.6 },
];
/** From 0 to 1. */
const part = (random: Random): number => random.int(1000) / 1000;

/** open: where the money goes before the first die. */
export function guestPicks({ likes }: Guest, random: Random): number {
  if (likes === "small") return SMALL;
  if (likes === "big") return BIG;
  if (likes === "die") return dieField(1 + random.int(6));
  if (likes === "total" || random.int(3) === 0) return totalField(6 + random.int(10));
  return random.int(2) === 0 ? SMALL : BIG;
}
/** open: and after a die, with so many times what they began with. */
export function guestMoves(
  { enough, likes }: Guest,
  { on, times, open }: { on: number; times: number; open: readonly number[] },
  random: Random,
): number {
  if (times >= enough) return AWAY;
  // Who hopes for one total goes for a new one when only one die is left.
  if (likes === "total" && open.length === 2 && random.int(2) === 0) {
    return totalField(sumOf(open) + 1 + random.int(6));
  }
  // Something that hardly comes any more: most of them stay, and hope.
  if (chanceOn(on, open).part < 0.15 && random.int(3) === 0) {
    return sumOf(open) * (open.length === 1 ? 3 : 1.5) > 10.5 ? BIG : SMALL;
  }
  return on;
}

/** streak: higher (true), lower (false), or first another die (null). */
export function guestCalls(
  { brave }: Guest,
  { last, open }: { last: number; open: readonly number[] },
  random: Random,
): boolean | null {
  const [up, down] = [guessPart(true, last, open), guessPart(false, last, open)];
  const dares = 0.92 - brave * 0.32 + (part(random) - 0.5) * 0.12;
  if (open.length < 2 && Math.max(up, down) < dares) return null;
  return up === down ? random.int(2) === 0 : up > down;
}
