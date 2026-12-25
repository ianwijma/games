/**
 * The tables where everybody bets on one result: roulette, the money wheel, three dice and baccarat. Which fields there are,
 * what each pays, and how the result is drawn. How a round goes is the same for all of them: see `board.ts`. Pure.
 */
import type { Rng } from "../map/index";

/** Something to bet on. */
export interface Field {
  label: string;
  /** Dollars for every dollar on it, besides that dollar itself. */
  pays: number;
  /** For somebody who cannot see the colours: what else tells it apart. */
  sign?: "red" | "black" | "green";
}
/** How big a bet can be: on something simple, on one number, or in between. Parts of the most on something simple. */
export interface Board {
  name: string;
  fields: readonly Field[];
  /** The most on this field, as a part of the most at the table. */
  part: (field: number) => number;
  /** Draws one result: a list of numbers, that says everything a page needs to show it. */
  draw: (rng: Rng) => number[];
  /**
   * What a dollar on this field is worth with that result, with the dollar itself: 0 when it is lost, and 1 when they get it
   * back.
   */
  worth: (field: number, result: readonly number[]) => number;
  /** Seconds from "no more bets" until everybody has seen it. */
  shows: number;
}

// --- Roulette ---

const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colourOf = (n: number): "red" | "black" | "green" =>
  n === 0 ? "green" : REDS.has(n) ? "red" : "black";
/** The order on the wheel, so the ball lies where it really would. */
export const WHEEL = [
  ...[0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10],
  ...[5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26],
] as const;
/** Behind the 37 numbers: what else there is, and which numbers win it. */
const GROUPS: readonly (Field & { has: (n: number) => boolean })[] = [
  { label: "Red", pays: 1, sign: "red", has: (n) => colourOf(n) === "red" },
  { label: "Black", pays: 1, sign: "black", has: (n) => colourOf(n) === "black" },
  { label: "Odd", pays: 1, has: (n) => n % 2 === 1 },
  { label: "Even", pays: 1, has: (n) => n > 0 && n % 2 === 0 },
  { label: "1 to 18", pays: 1, has: (n) => n >= 1 && n <= 18 },
  { label: "19 to 36", pays: 1, has: (n) => n >= 19 },
  { label: "1 to 12", pays: 2, has: (n) => n >= 1 && n <= 12 },
  { label: "13 to 24", pays: 2, has: (n) => n >= 13 && n <= 24 },
  { label: "25 to 36", pays: 2, has: (n) => n >= 25 },
];
export const NUMBERS = 37;
const ROULETTE: Board = {
  name: "Roulette",
  fields: [
    ...Array.from({ length: NUMBERS }, (_, n): Field => {
      return { label: `${n}`, pays: 35, sign: colourOf(n) };
    }),
    ...GROUPS.map(({ label, pays, sign }) => ({ label, pays, ...(sign && { sign }) })),
  ],
  // A number wins so much that only a small bet fits on it.
  part: (f) => (f < NUMBERS ? 0.1 : 1),
  draw: (rng) => [rng.int(NUMBERS)],
  worth: (f, [n = 0]) => {
    if (f < NUMBERS) return f === n ? 36 : 0;
    const group = GROUPS[f - NUMBERS];
    return group?.has(n) ? group.pays + 1 : 0;
  },
  shows: 6,
};

// --- The money wheel ---

/** Fifty stops in five colours: how many each has, and what it pays. The house keeps exactly 4% on all of them. */
const STOPS = [
  { label: "Coin", pays: 1, many: 24 },
  { label: "Clover", pays: 3, many: 12 },
  { label: "Bell", pays: 5, many: 8 },
  { label: "Star", pays: 11, many: 4 },
  { label: "Crown", pays: 23, many: 2 },
] as const;
/** Which field every stop has, spread round the wheel. */
export const RIM: readonly number[] = (() => {
  const rim: number[] = Array.from({ length: 50 }, () => -1);
  // The rare ones first, evenly, and each in the first place that is still free.
  for (let f = STOPS.length - 1; f >= 0; f--) {
    const { many } = STOPS[f] as (typeof STOPS)[number];
    for (let k = 0; k < many; k++) {
      let at = Math.round((k * 50) / many + f * 3) % 50;
      while (rim[at] !== -1) at = (at + 1) % 50;
      rim[at] = f;
    }
  }
  return rim;
})();
const MONEY: Board = {
  name: "Money wheel",
  fields: STOPS.map(({ label, pays }) => ({ label, pays })),
  part: (f) => 1 / (STOPS[f]?.pays ?? 1),
  draw: (rng) => [rng.int(RIM.length)],
  worth: (f, [stop = 0]) => (RIM[stop] === f ? (STOPS[f]?.pays ?? 0) + 1 : 0),
  shows: 6,
};

// --- Three dice ---

/** Small and big lose when all three are the same. */
const DICE: Board = {
  name: "Three dice",
  fields: [
    { label: "Small, 4 to 10", pays: 1 },
    { label: "Big, 11 to 17", pays: 1 },
    ...Array.from({ length: 6 }, (_, n) => ({ label: `${n + 1}`, pays: 1 })),
    { label: "Triple, all the same", pays: 30 },
  ],
  part: (f) => (f < 2 ? 1 : f < 8 ? 0.4 : 0.1),
  draw: (rng) => [rng.int(6) + 1, rng.int(6) + 1, rng.int(6) + 1],
  worth: (f, dice) => {
    const [a = 1, b = 1, c = 1] = dice;
    const same = a === b && b === c;
    const sum = a + b + c;
    if (f === 0) return !same && sum <= 10 ? 2 : 0;
    if (f === 1) return !same && sum >= 11 ? 2 : 0;
    if (f === 8) return same ? 31 : 0;
    // One, two or three dollars for every die that shows it.
    const many = dice.filter((d) => d === f - 1).length;
    return many > 0 ? many + 1 : 0;
  },
  shows: 4,
};

// --- Baccarat ---

/** Only the last digit counts, and pictures and tens are nothing. */
export const digit = (cards: readonly number[]): number =>
  cards.reduce((sum, c) => sum + (c % 13 >= 9 ? 0 : (c % 13) + 1), 0) % 10;
/** Three numbers for each side, below zero for a card that was not drawn: first Player, then Banker. */
function deal(rng: Rng): number[] {
  const card = () => rng.int(52);
  const [player, banker] = [
    [card(), card()],
    [card(), card()],
  ];
  if (digit(player) < 8 && digit(banker) < 8) {
    const third = digit(player) <= 5 ? card() : null;
    if (third !== null) player.push(third);
    const b = digit(banker);
    const t = third === null ? null : digit([third]);
    const draws =
      t === null
        ? b <= 5
        : b <= 2 ||
          (b === 3 && t !== 8) ||
          (b === 4 && t >= 2 && t <= 7) ||
          (b === 5 && t >= 4 && t <= 7) ||
          (b === 6 && (t === 6 || t === 7));
    if (draws) banker.push(card());
  }
  const three = (cards: number[]) => [...cards, -1].slice(0, 3);
  return [...three(player), ...three(banker)];
}
/** The cards of Player and of Banker. */
export const sides = (r: readonly number[]): number[][] =>
  [r.slice(0, 3), r.slice(3)].map((side) => side.filter((c) => c >= 0));
const BACCARAT: Board = {
  name: "Baccarat",
  fields: [
    { label: "Player", pays: 1 },
    { label: "Banker", pays: 0.95 },
    { label: "Tie", pays: 8 },
  ],
  part: (f) => (f < 2 ? 1 : 0.2),
  draw: deal,
  worth: (f, result) => {
    const [player = 0, banker = 0] = sides(result).map(digit);
    if (player === banker) return f === 2 ? 9 : 1;
    if (f === 2) return 0;
    return (f === 0) === player > banker ? (f === 0 ? 2 : 1.95) : 0;
  },
  shows: 6,
};

export const BOARDS = {
  roulette: ROULETTE,
  moneywheel: MONEY,
  dice: DICE,
  baccarat: BACCARAT,
} as const;
export type BoardName = keyof typeof BOARDS;
