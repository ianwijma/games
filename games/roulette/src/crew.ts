/** The computer players: who they are, and what they always bet on. Pure. */
import type { Random } from "@games/game";
import { BLACK, COLUMNS, DOZENS, EVEN, HIGH, LOW, ODD, RED } from "@games/wheels";

/** So many dollars on a field. */
export type Stake = [field: number, much: number];

export interface Guest {
  name: string;
  /** What you can read about them, and what is true. */
  habit: string;
  likes: readonly number[];
  /** On so many places they put their chips. */
  places: readonly [least: number, most: number];
}
const row = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k);

export const CREW: readonly Guest[] = [
  { name: "Odette", habit: "Red. Always red", likes: [RED], places: [1, 1] },
  { name: "Bram", habit: "17, and a bit of black", likes: [17, 17, BLACK], places: [2, 2] },
  { name: "Yuna", habit: "The birthdays of her cats", likes: [4, 9, 12, 22, 31], places: [3, 5] },
  { name: "Cas", habit: "Never the same place twice", likes: row(1, 48), places: [2, 4] },
  {
    name: "Tilde",
    habit: "The middle of everything",
    likes: [DOZENS[1], COLUMNS[1]],
    places: [1, 2],
  },
  {
    name: "Ravi",
    habit: "Only high numbers",
    likes: [HIGH, DOZENS[2], 36, 35, 34],
    places: [2, 3],
  },
  { name: "Noor", habit: "Odd, because it is odd", likes: [ODD, 3, 7, 21], places: [1, 2] },
  { name: "Gus", habit: "All on one number", likes: row(1, 36), places: [1, 1] },
  { name: "Lotte", habit: "Careful, on both sides", likes: [RED, EVEN, LOW, HIGH], places: [2, 3] },
  { name: "Pim", habit: "The zero, one day", likes: [0, 0, BLACK], places: [2, 2] },
  { name: "Ines", habit: "The first twelve", likes: [DOZENS[0], 1, 2, 3], places: [1, 3] },
  { name: "Otis", habit: "Two columns at a time", likes: [...COLUMNS], places: [2, 2] },
  { name: "Mies", habit: "Whatever ends in a 5", likes: [5, 15, 25, 35], places: [2, 4] },
  { name: "Karim", habit: "Black and even", likes: [BLACK, EVEN], places: [2, 2] },
  { name: "Suze", habit: "Ten numbers, a little on each", likes: row(1, 36), places: [10, 10] },
  { name: "Dirk", habit: "The last dozen", likes: [DOZENS[2], 29, 33], places: [1, 2] },
  { name: "Alba", habit: "Small ones", likes: [LOW, 1, 2, 3, 4, 5, 6], places: [2, 4] },
  { name: "Teun", habit: "20 and what is beside it", likes: [20, 19, 21, 17, 23], places: [3, 5] },
  { name: "Wilma", habit: "Red until it loses, then red", likes: [RED, RED, 1], places: [1, 2] },
];

/** Into so many parts they split what they bet, or one for each place when that is more. */
const PARTS = 10;

/** Puts this much on what they like, in chips of `least` and more. */
export function guestBets(
  { likes, places }: Guest,
  much: number,
  least: number,
  random: Random,
): Stake[] {
  const units = Math.floor(much / least);
  if (units < 1) return [];
  const [few, most] = places;
  const many = Math.min(new Set(likes).size, few + random.int(most - few + 1), units);
  const chosen = new Set<number>();
  while (chosen.size < many) chosen.add(likes[random.int(likes.length)] as number);
  const parts = Math.min(units, PARTS);
  const each = Math.floor(units / parts);
  const stakes = [...chosen].map((field): Stake => [field, each * least]);
  const more = (units: number) => {
    const stake = stakes[random.int(stakes.length)] as Stake;
    stake[1] += units * least;
  };
  for (let left = parts - many; left > 0; left--) more(each);
  if (units > parts * each) more(units - parts * each);
  return stakes;
}

/** What part of their own money they dare to put down. In the last spin there is nothing to save it for. */
export const dares = (last: boolean, random: Random): number =>
  last ? 0.5 + random.next() * 0.5 : 0.08 + random.next() * 0.27;
