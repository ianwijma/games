/** The computer players: who they are, what they bet on, and how long they dare to stay. Pure. */
import type { Random } from "@games/game";
import { BOXES, boxField, FIRST, isOpen, ONCE, SEVEN, type Stake, unitOf } from "./odds";

export interface Guest {
  name: string;
  /** What you can read about them, and what is true. */
  habit: string;
  /** Fields that they like, the best first. They split their money over them. */
  likes: readonly number[];
  /** They jump off when they have so many times what they began with, and they stop when it is this exciting. */
  dares: number;
}
const box = boxField;

export const CREW: readonly Guest[] = [
  { name: "Odette", habit: "Always with the thrower", likes: [FIRST], dares: 1.5 },
  { name: "Gus", habit: "Always the 7, and smiles", likes: [SEVEN], dares: 1.2 },
  { name: "Cas", habit: "A bit of everything", likes: [FIRST, ONCE, box(8)], dares: 1.8 },
  { name: "Yuna", habit: "6 and 8, they come the most", likes: [box(6), box(8)], dares: 1.4 },
  { name: "Bram", habit: "Stays until it hurts", likes: [FIRST, box(9)], dares: 4 },
  { name: "Tilde", habit: "This throw. Only this one", likes: [ONCE], dares: 1.1 },
  { name: "Ravi", habit: "The rare ones: 4 and 10", likes: [box(4), box(10)], dares: 2.6 },
  { name: "Noor", habit: "Odd: 5 and 9", likes: [box(5), box(9)], dares: 1.7 },
  { name: "Lotte", habit: "Careful, on both sides", likes: [FIRST, SEVEN], dares: 1.05 },
  { name: "Pim", habit: "All six boxes", likes: BOXES.map(boxField), dares: 2 },
  { name: "Ines", habit: "With the thrower, and the 8", likes: [FIRST, box(8)], dares: 1.6 },
  { name: "Otis", habit: "Waits for a 12", likes: [ONCE, FIRST], dares: 3.2 },
  { name: "Mies", habit: "Believes in the 7", likes: [SEVEN], dares: 1.3 },
  { name: "Karim", habit: "Whatever is high", likes: [box(8), box(9), box(10)], dares: 2.2 },
  { name: "Suze", habit: "Shouts the loudest", likes: [FIRST], dares: 2.4 },
  { name: "Dirk", habit: "Whatever is low", likes: [box(4), box(5), box(6)], dares: 1.9 },
  { name: "Alba", habit: "Leaves while it is nice", likes: [FIRST, ONCE], dares: 1.15 },
  { name: "Teun", habit: "One box, all of it", likes: [box(9)], dares: 5 },
  { name: "Wilma", habit: "Trusts nobody but the 7", likes: [SEVEN, ONCE], dares: 1.25 },
];

/** Puts most of this money on what they like, in chips of `chip`. */
export function guestBets(
  { likes }: Guest,
  { point, much, chip }: { point: number; much: number; chip: number },
  random: Random,
): Stake[] {
  // Their box is the number now: then they are with the thrower.
  const wanted = new Set(likes.map((field) => (isOpen(field, point) ? field : FIRST)));
  const bets = new Map<number, number>();
  let left = much;
  // Round after round a chip on each, so they are about as high.
  for (let more = true; more; ) {
    more = false;
    for (const field of wanted) {
      const unit = unitOf(field, point, chip);
      if (unit > left) continue;
      bets.set(field, (bets.get(field) ?? 0) + unit);
      left -= unit;
      more = true;
    }
    // Not everybody puts down everything.
    if (left < much * 0.4 && random.next() < 0.12) break;
  }
  return [...bets];
}

/** Do they jump off now? `has`: so many times what they began with. */
export const guestJumps = ({ dares }: Guest, has: number, random: Random): boolean =>
  has >= dares * (0.9 + random.next() * 0.3) || random.next() < 0.05;

/**
 * Do they throw once more, or lock what is lit? `fresh`: boxes that are lit and not locked, `open`: those that are dark,
 * and how many turns there are after this one.
 */
export function guestGoesOn({ dares }: Guest, fresh: number, open: number, turns: number): boolean {
  // Nothing to lose any more.
  if (turns === 0) return true;
  const enough = turns >= open ? 2 : 3;
  return fresh < (dares > 3 ? enough + 1 : enough);
}
