/** Where people sit in every boat: whoever draws them there, and whoever shoots from there, asks here. No screen. */
import type { Vehicle } from "./vehicles";

/** How high the seats are, and where: metres along the boat, and to the side. The first place has the wheel. */
type Seats = Record<string, { high: number; at: readonly (readonly [number, number])[] }>;
const SEATS: Seats = {
  bobber: {
    high: 0.72,
    at: [
      [-1.35, 0],
      [0.35, -0.42],
      [0.35, 0.42],
    ],
  },
  splashback: {
    high: 1.08,
    at: [
      [-0.45, -0.5],
      [-0.45, 0.5],
      [-1.9, -0.5],
      [-1.9, 0.5],
    ],
  },
  aquaholic: {
    high: 1.28,
    at: [
      [-1.35, 0],
      [-2.5, -0.75],
      [-2.5, 0.75],
      [-3.5, -0.75],
      [-3.5, 0.75],
      [-3.5, 0],
    ],
  },
  "patrol-boat": {
    high: 1.2,
    at: [
      [-0.5, -0.45],
      [-0.5, 0.45],
      [-3, -0.6],
      [-3, 0.6],
    ],
  },
  // On those that sailed a round: on top of the cabin or behind it, where you see them.
  "knot-guilty": {
    high: 1.34,
    at: [
      [-3, 0],
      [-1.9, -0.7],
      [-1.9, 0.7],
      [2.8, 0],
    ],
  },
  pushover: {
    high: 4.9,
    at: [
      [1.4, 0],
      [0, -0.7],
      [0, 0.7],
      [2.2, 0],
    ],
  },
  "reel-deal": {
    high: 4.7,
    at: [
      [3.2, 0],
      [2.2, -0.7],
      [2.2, 0.7],
      [-1.5, 0],
    ],
  },
  ferrywell: {
    high: 7.6,
    at: [
      [11.2, 0],
      [10.2, -1.6],
      [10.2, 1.6],
      [10.2, 0],
      [11.2, -2.2],
      [11.2, 2.2],
    ],
  },
  "dead-weight": {
    high: 4.7,
    at: [
      [-14.4, 0],
      [-15.6, -1],
      [-15.6, 1],
      [-16.4, 0],
    ],
  },
  // The yachts: up in the open air, before the bridge.
  "liquid-asset": {
    high: 3.6,
    at: [
      [0.5, 0],
      [-1.6, -0.9],
      [-1.6, 0.9],
      [-2.8, 0],
      [-7, -0.8],
      [-7, 0.8],
    ],
  },
  "tax-haven": {
    high: 9.8,
    at: [
      [4.6, 0],
      [3.4, -1.4],
      [3.4, 1.4],
      [-6.6, 0],
      [-8, -1.6],
      [-8, 1.6],
    ],
  },
  // At the door of the wheelhouse, where you see them: `helm` in `play/decks.ts`.
  godmother: { high: 1.2, at: [[0, 6]] },
  // Those that race.
  "tunnel-vision": { high: 0.66, at: [[-0.15, 0]] },
  "sea-ya": {
    high: 1.22,
    at: [
      [-1, -0.48],
      [-1, 0.48],
      [-2.4, -0.48],
      [-2.4, 0.48],
    ],
  },
  "shallow-grave": {
    high: 0.72,
    at: [
      [0.05, -0.36],
      [0.05, 0.36],
    ],
  },
  "jet-lag": {
    high: 0.86,
    at: [
      [-0.35, 0],
      [-1.05, 0],
    ],
  },
};
/** Somebody on deck: metres along the boat and to the side, how high that is, and what they do there. */
export interface OnDeck {
  a: number;
  b: number;
  z: number;
  does: "sun" | "sit" | "stand";
}
const on = (does: OnDeck["does"], z: number, ...at: (readonly [number, number])[]): OnDeck[] =>
  at.map(([a, b]) => ({ a, b, z, does }));
/** Where people are who came along: not at the wheel and not in a cabin, so they fall overboard first (feedback 302). */
const DECKS: Record<string, readonly OnDeck[]> = {
  bobber: on("sit", 0.72, [0.35, 0]),
  splashback: on("sit", 1.08, [-1.9, -0.5], [-1.9, 0.5], [-0.45, 0.5]),
  aquaholic: on("sun", 1.3, [-3.1, -0.75], [-3.1, 0.75]),
  "knot-guilty": [...on("sun", 0.95, [3, 0]), ...on("sit", 1.34, [-1.9, -0.7], [-1.9, 0.7])],
  pushover: on("stand", 1.8, [-4.2, -0.8], [-3.6, 1]),
  "reel-deal": on("stand", 1.74, [-4.6, 0.9], [-1.4, -1.6], [0.2, 1.4]),
  ferrywell: on("stand", 2.65, [-16.2, -2.6], [-16, 1.4], [14.4, -1.2], [14.2, 1.6], [-16.3, 3.4]),
  "dead-weight": on("stand", 1.6, [-18.2, 1.8]),
  "sea-ya": on("sit", 1.22, [-2.4, -0.48], [-2.4, 0.48]),
  "liquid-asset": [
    ...on("sun", 2, [5.2, -0.45], [5.2, 0.45]),
    ...on("sit", 1.92, [-7, -0.9], [-7, 0.7]),
  ],
  "tax-haven": [
    ...on("sun", 3.96, [-27.9, -2.7], [-27.9, 0.9], [-25, 3.6], [-22.4, -3.6]),
    ...on("stand", 3.7, [-19.8, 1.4], [-19.6, 2.4], [-12, -4.6]),
    ...on("stand", 6.62, [-14.6, 3.3], [-17.6, -1]),
    ...on("sun", 9.6, [-8.2, 0.7]),
  ],
};
type Boat = Pick<Vehicle, "name">;
export const deckOf = ({ name }: Boat): readonly OnDeck[] => DECKS[name] ?? [];
export const seatsOf = ({ name }: Boat): Seats[string] =>
  SEATS[name] ?? (SEATS.splashback as Seats[string]);
/** The seat with this number, and how high it is. Too many for it: the last one. */
export function seatOf(v: Boat, n: number): { a: number; b: number; high: number } {
  const { high, at } = seatsOf(v);
  const [a, b] = at[Math.min(n, at.length - 1)] as readonly [number, number];
  return { a, b, high };
}
