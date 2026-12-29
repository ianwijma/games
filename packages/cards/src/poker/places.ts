/**
 * Where everything lies on a poker table that you look at on a phone that stands up: the others at the
 * far side, the five cards of all in the middle, and your own two close by, the biggest. Up to five
 * others sit in one row. More of them sit in two, and then your cup stands beside your cards and not in
 * front of them, so there is room for that. Centimetres, with 0 in the middle of the table. Pure.
 */
import { CARD } from "../motion/card";
import { CHIP } from "../motion/chip";
import type { Spot } from "../motion/move";
import { CUP } from "./cup";

export interface PokerPlaces {
  /** What was not dealt yet, face down, and where cards go that are out. */
  deck: Spot;
  muck: Spot;
  /** Card `k` of the five that are for everybody. */
  board(k: number): Spot;
  /** One of the two cards of somebody. */
  card(seat: number, k: number): Spot;
  /** Where somebody is called by their name, and how much room there is for one. */
  name(seat: number): Spot;
  chair: number;
  /** Where their cup goes over their chips, and where it stands when nobody asks them. */
  bet(seat: number): Spot;
  cup(seat: number): Spot;
  /** The lowest chip of a stack under the cup. One is to stay, and two are to double or to follow. */
  stack(seat: number, k: number): Spot;
  /** Where the chips of somebody come from and go to. */
  purse(seat: number): Spot;
  /** Pile `k` of the pot, from the middle to both sides. */
  pot(k: number): Spot;
  /** Where a game can say what the pot is worth, and who won it. */
  worth: Spot;
  told: Spot;
}

interface Place {
  x: number;
  z: number;
}
interface Thing extends Place {
  size: number;
}
/** Everything of somebody at the other side of the table. */
interface Chair {
  /** The middle of their two cards, and how big those are. */
  cards: Thing;
  name: Place;
  bet: Thing;
  cup: Thing;
}

const row = (gap: number, k: number, n: number) => (k - (n - 1) / 2) * gap;
/** From one of the others to the next, with so many of them. */
const apartOf = (n: number): number => [20, 20, 15, 11, 8.4, 6.8][n] ?? 8.4;

/** One row: the cup stands below the cards, so everybody has them as big as they can be. */
function oneRow(k: number, n: number): Chair {
  const apart = apartOf(n);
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
  const z = near ? -7.2 : -19.5;
  const [size, cup, side] = [0.54, 0.42, middle + 2.85];
  return {
    cards: { x: middle - 1.4, z, size },
    name: { x: middle, z: z - 5.3 },
    bet: { x: side, z: z + 1.2, size: cup },
    cup: { x: side, z: z - 1.2, size: cup },
  };
}

/**
 * For a picture that is wider than it is high: all others in one row, each with the cup beside their cards,
 * and yours beside your own. So the table is a third less deep, and nearly half as wide again.
 */
const LOW = {
  apart: [18, 18, 18, 15.4, 11.9, 9.7, 8.1, 6.9, 6],
  cards: [1, 1, 1, 1, 0.77, 0.62, 0.52, 0.44, 0.38],
  cups: [1, 1, 1, 0.95, 0.74, 0.6, 0.5, 0.42, 0.37],
  ...{ row: -16.5, line: -9.5, board: { z: -2.9, size: 1.04 }, mine: { x: 0, z: 11, size: 1.3 } },
  yours: {
    ...{ bet: { x: 13.4, z: 14, size: 1 }, cup: { x: 13.4, z: 8.2, size: 1 } },
    name: { x: -12.4, z: 8.4 },
  },
} as const;
function lowRow(k: number, n: number): Chair {
  const [apart, size, cup] = [LOW.apart[n] ?? 6.9, LOW.cards[n] ?? 0.44, LOW.cups[n] ?? 0.42];
  const x = row(apart, k, n);
  // The two cards lie half over each other, and then comes the cup.
  const [cards, round] = [CARD.width * size * 1.52, 2 * CUP.radius * cup];
  const wide = cards + 0.3 + round;
  const side = x + (wide - round) / 2;
  const deep = Math.max((CARD.long * size) / 2, round * 0.97);
  return {
    cards: { x: x - (wide - cards) / 2, z: LOW.row, size },
    name: { x, z: LOW.row - deep - 2.4 },
    bet: { x: side, z: LOW.row + round * 0.48, size: cup },
    cup: { x: side, z: LOW.row - round * 0.48, size: cup },
  };
}

/**
 * `own`: your seat, or null when you only look. `seats`: everybody at the table, you too. `low`: the picture is
 * wider than it is high.
 */
export function pokerPlaces(
  own: number | null,
  seats: readonly number[],
  low = false,
): PokerPlaces {
  // From your left hand on round the table, as they really sit.
  const at = own === null ? 0 : Math.max(0, seats.indexOf(own));
  const others = [...seats.slice(at), ...seats.slice(0, at)].filter((s) => s !== own);
  const n = others.length;
  if (low) {
    return placesOf(own, (seat) => lowRow(Math.max(0, others.indexOf(seat)), n), {
      ...{ mine: LOW.mine, middle: LOW.board, yours: LOW.yours, line: LOW.line },
      ...{ aside: { x: 20.6, z: LOW.board.z }, told: { x: 0, z: 3.4 }, edge: 21 },
      apart: LOW.apart[n] ?? 6.9,
    });
  }
  const crowded = n > 5;
  const chair = (seat: number) => {
    const k = Math.max(0, others.indexOf(seat));
    return crowded ? twoRows(k, n) : oneRow(k, n);
  };
  const mine = { x: 0, z: 20.4, size: 1.34 };
  const middle = { z: crowded ? 7.6 : 1.7, size: 0.95 };
  /** The chips in the middle, the deck, and the cards that are out. */
  const line = crowded ? 0.6 : -5.2;
  const yours = crowded
    ? {
        ...{ bet: { x: 13.2, z: 22.6, size: 1.02 }, cup: { x: 13.2, z: 16.6, size: 1.02 } },
        name: { x: -12.4, z: 17.4 },
      }
    : {
        ...{ bet: { x: 0, z: 10.6, size: 1.06 }, cup: { x: 8.8, z: 10.6, size: 1.06 } },
        // Beside where your cards come when you lift them, or it lies over what they are.
        name: { x: -12.4, z: 10.6 },
      };
  return placesOf(own, chair, {
    ...{ mine, middle, yours, line, apart: apartOf(n), aside: { x: 14.6, z: line }, edge: 31 },
    // Where the chips were, or your cup: by then that is empty.
    told: { x: 0, z: crowded ? line - 1.6 : yours.bet.z },
  });
}

/** What is different between a high table and a low one. */
interface Plan {
  mine: Thing;
  middle: { z: number; size: number };
  yours: { bet: Thing; cup: Thing; name: Place };
  /** The chips in the middle, and the deck: the cards that are out go to the other side. */
  line: number;
  aside: Place;
  told: Place;
  apart: number;
  /** Where the table ends on your side. */
  edge: number;
}
function placesOf(
  own: number | null,
  chair: (seat: number) => Chair,
  { mine, middle, yours, line, aside: side, told, apart, edge }: Plan,
): PokerPlaces {
  const bet = (seat: number) => (seat === own ? yours.bet : chair(seat).bet);
  return {
    deck: { ...side, turn: 0.1, size: 0.52, faceDown: true },
    muck: { x: -side.x, z: side.z, turn: -0.2, size: 0.52, faceDown: true },
    board: (k) => ({ x: row(CARD.width * middle.size * 1.07, k, 5), ...middle }),
    card(seat, k) {
      if (seat === own) return { ...mine, x: row(CARD.width * mine.size * 1.05, k, 2), y: 0 };
      const { x, z, size } = chair(seat).cards;
      const aside = row(CARD.width * size * 0.52, k, 2);
      return { x: x + aside, z, y: k * CARD.thick * size, size, turn: (0.5 - k) * 0.12 };
    },
    // Yours is for how often you win. It stands beside your cup, or beside your cards when the cup is there.
    name: (seat) => (seat === own ? yours.name : chair(seat).name),
    chair: apart,
    bet,
    cup: (seat) => (seat === own ? yours.cup : chair(seat).cup),
    stack(seat, k) {
      const { x, z, size: big } = bet(seat);
      const chip = big * 0.63;
      return { x: x + (k - 0.5) * 2.08 * CHIP.radius * chip, z, size: chip };
    },
    purse(seat) {
      if (seat === own) return { x: 0, z: edge, size: 1 };
      const { x, z } = chair(seat).name;
      return { x, z: z - 1.5, size: 0.5 };
    },
    // A bit to the right: on the left there is room for a number.
    pot: (k) => ({ x: 1.4 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.9, z: line, size: 0.66 }),
    worth: { x: -12, z: line },
    told,
  };
}
