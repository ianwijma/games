/**
 * Where everything lies on a poker table that you look at on a phone that stands up: the others at the
 * far side, the five cards of all in the middle, and your own two close by, the biggest. Up to five
 * others sit in one row, and more of them in two. Centimetres, with 0 in the middle of the table. Pure.
 */
import { CARD } from "../motion/card";
import { CHIP } from "../motion/chip";
import type { Spot } from "../motion/move";

export interface PokerPlaces {
  /** What was not dealt yet, face down, and where cards go that are out. */
  deck: Spot;
  muck: Spot;
  /** Card `k` of the five that are for everybody. */
  board(k: number): Spot;
  /** One of the two cards of somebody. */
  card(seat: number, k: number): Spot;
  /** Where somebody is called by their name. */
  name(seat: number): Spot;
  /** Where their cup goes over their chips, and where it stands when nobody asks them. */
  bet(seat: number): Spot;
  cup(seat: number): Spot;
  /** The lowest chip of a stack under the cup. One is to stay, and two are to double or to follow. */
  stack(seat: number, k: number): Spot;
  /** Where the chips of somebody come from and go to. */
  purse(seat: number): Spot;
  /** Pile `k` of the pot, from the middle to both sides. */
  pot(k: number): Spot;
}

/** Everything of somebody at the other side of the table. */
interface Chair {
  /** The middle of their two cards, and how big those are. */
  cards: { x: number; z: number; size: number };
  name: { x: number; z: number };
  bet: { x: number; z: number; size: number };
  cup: { x: number; z: number; size: number };
}

const row = (gap: number, k: number, n: number) => (k - (n - 1) / 2) * gap;

/** One row: the cup stands below the cards, so everybody has them as big as they can be. */
function oneRow(k: number, n: number): Chair {
  const apart = [0, 0, 15, 11, 8.4, 6.8][n] ?? 6.8;
  const size = [0.9, 0.9, 0.9, 0.82, 0.7, 0.6][n] ?? 0.6;
  const x = row(apart, k, n);
  const cup = { z: -11.1, size: size * 1.02 };
  return {
    cards: { x, z: -18.7, size },
    name: { x, z: -26.6 },
    bet: { x: x - 2.8 * size, ...cup },
    cup: { x: x + 2.8 * size, ...cup },
  };
}
/** Two rows: the cup stands beside the cards. Whoever sits next to you is in the row close by. */
function twoRows(k: number, n: number): Chair {
  const close = n > 6 ? [0, 1, n - 2, n - 1] : [0, n - 1];
  const at = close.indexOf(k);
  const near = at >= 0;
  const many = near ? close.length : n - close.length;
  const place = near ? at : k - close.length / 2;
  // With two of them close by, those sit at both ends.
  const middle = near && many === 2 ? (at - 0.5) * 25.2 : row(8.4, place, many);
  const z = near ? -13.6 : -22.4;
  const [size, cup, side] = [0.5, 0.41, middle + 2.65];
  return {
    cards: { x: middle - 1.45, z, size },
    name: { x: middle, z: z - 4.3 },
    bet: { x: side, z: z + 1.15, size: cup },
    cup: { x: side, z: z - 1.2, size: cup },
  };
}

/** `own`: your seat, or null when you only look. `seats`: everybody at the table, you too. */
export function pokerPlaces(own: number | null, seats: readonly number[]): PokerPlaces {
  // From your left hand on round the table, as they really sit.
  const at = own === null ? 0 : Math.max(0, seats.indexOf(own));
  const others = [...seats.slice(at), ...seats.slice(0, at)].filter((s) => s !== own);
  const n = others.length;
  const chair = (seat: number) => {
    const k = Math.max(0, others.indexOf(seat));
    return n > 5 ? twoRows(k, n) : oneRow(k, n);
  };
  const mine = { x: 0, z: 20.4, size: 1.34 };
  const middle = { z: 1.7, size: 0.95 };
  const yours = { x: 0, z: 10.6, size: 1.06 };
  const bet = (seat: number) => (seat === own ? yours : chair(seat).bet);

  return {
    deck: { x: 14.6, z: -5.4, turn: 0.12, size: 0.6, faceDown: true },
    muck: { x: -14.6, z: -5.4, turn: -0.2, size: 0.6, faceDown: true },
    board: (k) => ({ x: row(CARD.width * middle.size * 1.07, k, 5), ...middle }),
    card(seat, k) {
      if (seat === own) return { ...mine, x: row(CARD.width * mine.size * 1.05, k, 2), y: 0 };
      const { x, z, size } = chair(seat).cards;
      const aside = row(CARD.width * size * 0.52, k, 2);
      return { x: x + aside, z, y: k * CARD.thick * size, size, turn: (0.5 - k) * 0.12 };
    },
    name: (seat) => (seat === own ? { x: -9.4, z: 10.6 } : chair(seat).name),
    bet,
    cup: (seat) => (seat === own ? { ...yours, x: 8.8 } : chair(seat).cup),
    stack(seat, k) {
      const { x, z, size: big } = bet(seat);
      const chip = big * 0.63;
      return { x: x + (k - 0.5) * 2.08 * CHIP.radius * chip, z, size: chip };
    },
    purse(seat) {
      if (seat === own) return { x: 0, z: 31, size: 1 };
      const { x, z } = chair(seat).name;
      return { x, z: z - 1.5, size: 0.5 };
    },
    // A bit to the right: on the left there is room for a number.
    pot: (k) => ({ x: 1.4 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.9, z: -5.4, size: 0.66 }),
  };
}
