/**
 * Where everything lies on the official table: half a circle, with the dealer at the straight side and a place
 * for everybody on the round one. What lies in front of a player is turned to them, as at a real table: your bet
 * is closest to you, and your cards lie behind it. Centimetres. Pure.
 *
 * It is smaller than a real one, which is two metres wide, or you could not read a card.
 */
import { CARD } from "../motion/card";
import type { Spot } from "../motion/move";
import type { Layout } from "./places";

const { asin, cos, max, min, PI, sin } = Math;

/** The cloth: half as wide, where the straight side is, and the middle of the circle. */
export const ROUND = { half: 51, back: -31, middle: -23 } as const;
/** How far from that middle the bets and the cards of everybody lie. */
export const FAR = { bet: 44, card: 33.5, name: 48.6 } as const;
/** From one place to the next, in radians: there are five. */
export const APART = (37 * PI) / 180;

/** So far from the middle, and in this direction: 0 is straight in front of you, and to the right is more. */
export const onRound = (far: number, way: number): { x: number; z: number } => ({
  x: far * sin(way),
  z: ROUND.middle + far * cos(way),
});

/** On a phone that stands up there is only room for the middle of the table. So friends lie closer together. */
const CLOSE = { middle: -48, bet: 48.4, card: 43.2 } as const;
const GAPS = [0, 0, 15, 11, 8.3, 6.8, 5.6] as const;

/**
 * Who sits where: 0 is in the middle, -1 the first one to your left. The dealer goes round from the right to the
 * left, so who comes after you sits at your left hand.
 */
export function chairOf(own: number | null, seats: readonly number[], seat: number): number {
  if (own === null) return Math.floor((seats.length - 1) / 2) - seats.indexOf(seat);
  if (seat === own) return 0;
  const at = seats.indexOf(own);
  const others = [...seats.slice(at + 1), ...seats.slice(0, max(0, at))];
  const k = others.indexOf(seat);
  return k < Math.ceil(others.length / 2) ? -(k + 1) : others.length - k;
}

/** `tall`: the screen stands up, as a phone. Then you see the middle of the table from close by. */
export const roundPlaces =
  (tall: boolean): Layout =>
  (own, seats) => {
    const others = seats.filter((s) => s !== own);
    const alone = others.length === 0;
    const many = others.length;
    const chair = (seat: number) => chairOf(own, seats, seat);
    /** From the left to the right. */
    const row = [...others].sort((a, b) => chair(a) - chair(b));
    const gap = GAPS[many] ?? 5;

    /** The place of somebody else: where, how far it is turned, and how big things are there. */
    const place = (seat: number, what: "bet" | "card") => {
      if (tall) {
        const way = asin(((row.indexOf(seat) - (many - 1) / 2) * gap) / CLOSE.card);
        const far = CLOSE[what];
        return { x: far * sin(way), z: CLOSE.middle + far * cos(way), way };
      }
      const far = max(1, ...others.map((s) => Math.abs(chair(s))));
      const way = chair(seat) * min(APART, (APART * 2) / far);
      return { ...onRound(FAR[what], way), way };
    };
    const small = tall ? (many > 4 ? 0.5 : many > 3 ? 0.6 : 0.72) : 0.95;
    const mine = tall
      ? { z: alone ? 12.6 : 14.7, size: alone ? 1.52 : 1.2 }
      : { z: 11, size: 1.36 };
    /** How far apart your two hands are after a split. */
    const two = tall ? 16 : 12;
    const theirs = tall
      ? { z: alone ? -15 : -15.6, size: alone ? 1.25 : 1.05 }
      : { z: -15.6, size: 1.14 };

    /**
     * Cards beside each other, on a line that is turned with them: as far apart as they like, and closer when there
     * are many. `aside`: how far the middle of them is from the middle of the place.
     */
    const lay = (
      at: { x: number; z: number; size: number; way?: number; aside?: number },
      room: number,
      likes: number,
    ) => {
      const { x, z, size, way = 0, aside = 0 } = at;
      const wide = CARD.width * size;
      return (k: number, n: number): Spot => {
        const gap = n < 2 ? 0 : min(likes * wide, (room - wide) / (n - 1));
        const off = aside + (k - (n - 1) / 2) * gap;
        return {
          ...{ x: x + off * cos(way), z: z - off * sin(way), y: k * CARD.thick * size, size },
          ...(way !== 0 && { turn: way }),
        };
      };
    };
    const shoe = tall ? { x: 12.5, z: -23 } : { x: 22.5, z: -21.6 };
    /** Card `k` of `n` of somebody else. */
    const theirCard = (seat: number, hand: number, hands: number, k: number, n: number): Spot => {
      const [split, room] = [hands > 1, tall ? gap : 15.4];
      const size = split ? small * 0.8 : small;
      const aside = split ? (hand - 0.5) * room * 0.47 : 0;
      return lay({ ...place(seat, "card"), size, aside }, room * (split ? 0.45 : 0.94), 0.46)(k, n);
    };
    return {
      shoe: { ...shoe, y: 1.2, turn: 0.5, size: 1, faceDown: true },
      tray: { x: -shoe.x, z: shoe.z, y: 0.6, turn: 0.25, size: 0.9, faceDown: true },
      bank: { x: 0, z: -24, size: 0.9 },
      dealer: lay({ x: 0, ...theirs }, 27, 1.08),
      card(seat, hand, hands, k, n) {
        if (seat !== own) return theirCard(seat, hand, hands, k, n);
        if (hands < 2) return lay({ x: 0, ...mine }, tall ? 31 : 23, 0.56)(k, n);
        const size = tall ? 1.12 : 0.95;
        return lay({ x: (hand - 0.5) * two, z: mine.z, size }, two - 0.4, 0.42)(k, n);
      },
      bet(seat, hand, hands) {
        const aside = hands > 1 ? hand - 0.5 : 0;
        if (seat === own) return { x: aside * two, z: tall ? 23.4 : 21, size: tall ? 1 : 1.1 };
        const { x, z, way } = place(seat, "bet");
        const off = aside * (tall ? 3.4 : 5.2);
        return { x: x + off * cos(way), z: z - off * sin(way), size: tall ? 0.6 : 0.95 };
      },
      purse(seat) {
        if (seat === own) return { x: 0, z: 31, size: 1.2 };
        const { x, z, way } = place(seat, "bet");
        const off = tall ? 8 : 12;
        return { x: x + off * sin(way), z: z + off * cos(way), size: tall ? 0.4 : 0.8 };
      },
      name(seat) {
        if (tall || seat === own) return null;
        const { way } = place(seat, "bet");
        return onRound(FAR.name, way);
      },
      sum(seat, hand, hands) {
        // Close together there are words above the cards. At the bottom of them is nothing to read.
        if (!tall || seat === own) return null;
        const { x, z, size = 1 } = theirCard(seat, hand, hands, 0, 1);
        return { x, z: z + CARD.long * 0.42 * size };
      },
    };
  };
