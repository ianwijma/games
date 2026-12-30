/**
 * Where everything lies on a table that you look at on a phone that stands up: the dealer at the far
 * side, your friends in a row in the middle, and you close by, with the biggest cards. Centimetres,
 * with 0 in the middle of the table. Pure.
 */
import { CARD } from "../motion/card";
import type { Spot } from "../motion/move";

/** How wide the table is where you sit. Everything stays inside. */
export const TABLE = { width: 34, back: -27, front: 27 } as const;

export interface Places {
  /** The mouth of the shoe: what comes out of it is face down. */
  shoe: Spot;
  /** Where played cards go. */
  tray: Spot;
  /** The chips of the dealer. */
  bank: Spot;
  /** Card `k` of `n` that the dealer has. */
  dealer(k: number, n: number): Spot;
  /** Card `k` of `n` in a hand, and the hand is one of `hands` that somebody has. */
  card(seat: number, hand: number, hands: number, k: number, n: number): Spot;
  /** The lowest chip of a bet. */
  bet(seat: number, hand: number, hands: number): Spot;
  /** Where the chips of somebody come from and go to. */
  purse(seat: number): Spot;
  /** Where the name of somebody stands. Null, or without this: right under their bet. */
  name?(seat: number): { x: number; z: number } | null;
  /** Where it says what the cards of somebody else count. Null, or without this: at the top of them. */
  sum?(seat: number, hand: number, hands: number): { x: number; z: number } | null;
}
/**
 * Which table it is: where everything lies for these seats. `own`: your seat, or null when you only look. `seats`:
 * everybody at the table, you too.
 */
export type Layout = (own: number | null, seats: readonly number[]) => Places;

const row = (middle: number, gap: number, k: number, n: number) => middle + (k - (n - 1) / 2) * gap;

/** The narrow table: everything is as big as it can be on a small screen. A `Layout`. */
export function placesFor(own: number | null, seats: readonly number[]): Places {
  const others = seats.filter((s) => s !== own);
  const alone = others.length === 0;
  /** Between four friends there is less room than between two. */
  const apart = [0, 0, 15, 11, 8.3, 6.8, 5.6][others.length] ?? 5;
  const small = others.length > 4 ? 0.5 : others.length > 3 ? 0.6 : 0.72;
  const across = (seat: number) => row(0, apart, others.indexOf(seat), others.length);
  const mine = { z: alone ? 15.5 : 18, size: alone ? 1.6 : 1.4 };
  const theirs = { z: alone ? -11.5 : -15.6, size: alone ? 1.25 : 1.05 };

  /** Cards beside each other: as far apart as they like, and closer when there are many. */
  const lay = (at: { x: number; z: number; size: number }, room: number, likes: number) => {
    const wide = CARD.width * at.size;
    return (k: number, n: number): Spot => {
      const gap = n < 2 ? 0 : Math.min(likes * wide, (room - wide) / (n - 1));
      return { x: row(at.x, gap, k, n), z: at.z, y: k * CARD.thick * at.size, size: at.size };
    };
  };
  return {
    shoe: { x: 12.5, z: -23, y: 1.2, turn: 0.5, size: 1, faceDown: true },
    tray: { x: -13, z: -23, y: 0.6, turn: 0.25, size: 0.9, faceDown: true },
    bank: { x: 0, z: -24, size: 0.9 },
    dealer: lay({ x: 0, ...theirs }, 27, 1.08),
    card(seat, hand, hands, k, n) {
      if (seat !== own) {
        const size = hands > 1 ? small * 0.8 : small;
        const x = across(seat) + (hands > 1 ? (hand - 0.5) * apart * 0.48 : 0);
        return lay({ x, z: -4.4, size }, hands > 1 ? apart * 0.5 : apart * 0.94, 0.46)(k, n);
      }
      const split = hands > 1;
      const size = split ? 1.15 : mine.size;
      const x = split ? (hand - 0.5) * 16 : 0;
      return lay({ x, z: mine.z, size }, split ? 15.6 : 31, split ? 0.42 : 0.56)(k, n);
    },
    bet(seat, hand, hands) {
      const aside = hands > 1 ? hand - 0.5 : 0;
      if (seat !== own) return { x: across(seat) + aside * 3.4, z: 0.7, size: 0.6 };
      return { x: aside * 16, z: alone ? 3 : 9.1, size: alone ? 1.1 : 0.92 };
    },
    purse: (seat) =>
      seat === own ? { x: 0, z: 31, size: 1.2 } : { x: across(seat), z: 9, size: 0.4 },
  };
}
