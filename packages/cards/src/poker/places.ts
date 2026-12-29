/**
 * Where everything lies on a poker table that you look at on a phone that stands up: the others in a
 * row at the far side, the five cards of all in the middle, and your own two close by, the biggest.
 * Centimetres, with 0 in the middle of the table. Pure.
 */
import { CARD } from "../motion/card";
import type { Spot } from "../motion/move";

export interface PokerPlaces {
  /** What was not dealt yet, face down, and where cards go that are out. */
  deck: Spot;
  muck: Spot;
  /** Card `k` of the five that are for everybody. */
  board(k: number): Spot;
  /** One of the two cards of somebody. */
  card(seat: number, k: number): Spot;
  /** Where their chips lie and their cup goes, and where that cup stands when nobody asks them. */
  bet(seat: number): Spot;
  cup(seat: number): Spot;
  /** Where the chips of somebody come from and go to. */
  purse(seat: number): Spot;
  /** Pile `k` of the pot, from the middle to both sides. */
  pot(k: number): Spot;
}

const row = (gap: number, k: number, n: number) => (k - (n - 1) / 2) * gap;

/** `own`: your seat, or null when you only look. `seats`: everybody at the table, you too. */
export function pokerPlaces(own: number | null, seats: readonly number[]): PokerPlaces {
  // From your left hand on round the table, as they really sit.
  const at = own === null ? 0 : Math.max(0, seats.indexOf(own));
  const others = [...seats.slice(at), ...seats.slice(0, at)].filter((s) => s !== own);
  const n = others.length;
  const apart = [0, 0, 15, 11, 8.4, 6.8, 5.7][n] ?? 5.7;
  const size = [0.9, 0.9, 0.9, 0.82, 0.68, 0.6, 0.5][n] ?? 0.5;
  const across = (seat: number) => row(apart, others.indexOf(seat), n);
  const mine = { x: 0, z: 19.8, size: 1.34 };
  const middle = { z: 1.4, size: 0.95 };
  const far = { cards: -20.6, bet: -12.4 };

  return {
    deck: { x: 14.6, z: -5.9, turn: 0.12, size: 0.6, faceDown: true },
    muck: { x: -14.6, z: -5.9, turn: -0.2, size: 0.6, faceDown: true },
    board: (k) => ({ x: row(CARD.width * middle.size * 1.07, k, 5), ...middle }),
    card(seat, k) {
      if (seat === own) return { ...mine, x: row(CARD.width * mine.size * 1.05, k, 2), y: 0 };
      const x = across(seat) + row(CARD.width * size * 0.52, k, 2);
      return { x, z: far.cards, y: k * CARD.thick * size, size, turn: (0.5 - k) * 0.12 };
    },
    bet: (seat) =>
      seat === own
        ? { x: 0, z: 10.3, size: 0.94 }
        : { x: across(seat) - 2.55 * size, z: far.bet, size: size * 0.92 },
    cup: (seat) =>
      seat === own
        ? { x: 8.2, z: 10.3, size: 0.94 }
        : { x: across(seat) + 2.55 * size, z: far.bet, size: size * 0.92 },
    purse: (seat) =>
      seat === own ? { x: 0, z: 31, size: 1.1 } : { x: across(seat), z: -28.5, size: 0.5 },
    pot: (k) => ({ x: (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.9, z: -6.2, size: 0.66 }),
  };
}
