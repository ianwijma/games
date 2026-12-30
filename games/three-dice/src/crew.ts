/**
 * Who the computer plays. Each of them has a habit, so after a while you know what to expect: always Small, a lot of
 * courage, or a bad liar. They only know what a friend in their chair would know. Pure.
 */
import type { Random } from "@games/game";
import {
  AWAY,
  atLeast,
  BIG,
  chanceOn,
  dieField,
  guessPart,
  SMALL,
  sumOf,
  TOP,
  totalField,
} from "./odds";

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

/** liar: what it costs to take the dome with this to beat, with the best play: how often you lose the heart then. */
const COSTS: Readonly<Record<number, number>> = {
  ...{ 10: 0.42, 11: 0.62, 12: 0.74, 13: 0.84, 14: 0.91, 15: 0.95, 16: 0.98 },
};
/** liar: they looked, and have to say more than `bar`. */
export function guestSays(
  { brave }: Guest,
  { dice, bar }: { dice: readonly number[]; bar: number },
  random: Random,
): { many: number; shows: number } {
  const total = sumOf(dice);
  const shows = dice.indexOf(Math.max(...dice));
  const luck = part(random);
  const say = (many: number) => ({ many: Math.min(TOP, many), shows });
  if (total <= bar) return say(bar + (luck < 0.3 * (1 + brave) ? 2 : 1));
  if (luck < 0.14 * (1 + brave)) return say(total + 1 + random.int(2));
  if (luck < 0.34 && total - bar > 1) return say(bar + 1 + random.int(total - bar));
  return say(total);
}
/** liar: somebody says at least so many, and one die lies open. Do they believe it? They have not seen the others. */
export function guestBelieves(
  { brave }: Guest,
  { many, bar, open }: { many: number; bar: number; open: number },
  random: Random,
): boolean {
  if (many >= TOP) return false;
  const luck = atLeast(many, [open]);
  // Just above what was said before is what somebody says who has nothing.
  const lies = many - bar === 1 ? 0.55 : many - bar === 2 ? 0.35 : 0.15;
  const honest = luck / (luck + (1 - luck) * lies || 1);
  const doubts = (COSTS[many] ?? 0) - 0.1 + (part(random) - 0.5) * 0.24 + (brave - 0.5) * 0.16;
  return honest >= doubts;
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
