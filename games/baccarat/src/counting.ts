/**
 * How you count in baccarat, for who has never heard of it: three little questions before the first lesson. Every answer
 * says why it is right or not. The tests work them out again. Pure.
 */
import type { Words } from "./school";

export interface Question {
  /** Cards from 0 to 51. */
  cards: readonly number[];
  ask: Words;
  answers: readonly { total: number; says: Words }[];
}
/** The ace of a suit is its first card. */
const [SPADES, HEARTS, CLUBS, DIAMONDS] = [0, 13, 26, 39] as const;
const [ACE, FOUR, SEVEN, EIGHT, NINE, QUEEN, KING] = [0, 3, 6, 7, 8, 11, 12] as const;

export const BASICS: readonly Question[] = [
  {
    cards: [HEARTS + ACE, SPADES + FOUR, DIAMONDS + KING],
    ask: [
      "Add up your cards",
      "An ace is 1. A 10, J, Q and K are nothing. All the others are what they say. What is this?",
    ],
    answers: [
      { total: 5, says: ["Yes, 5", "1 and 4, and the king is nothing."] },
      { total: 15, says: ["Not 15", "A king is worth nothing here. So it is just 1 and 4."] },
      { total: 4, says: ["Nearly", "The ace counts too: it is 1. So 1 and 4."] },
    ],
  },
  {
    cards: [CLUBS + SEVEN, HEARTS + EIGHT],
    ask: [
      "Only the last digit counts",
      "9 is the most you can have. So 7 and 8 is 15, and that makes...",
    ],
    answers: [
      { total: 15, says: ["That is too much", "Take away the 1 in front. What is left?"] },
      { total: 5, says: ["Yes, 5", "15, without the 1 in front. You can never have too much."] },
      { total: 6, says: ["Not quite", "1 and 5 are not added. Only the last digit stays."] },
    ],
  },
  {
    cards: [SPADES + QUEEN, DIAMONDS + NINE],
    ask: ["Closest to 9 wins", "That is all there is to it. And how good is this hand?"],
    answers: [
      { total: 0, says: ["The queen, yes", "But the 9 counts. Nothing and 9."] },
      { total: 19, says: ["The queen is nothing", "And only the last digit would count anyway."] },
      { total: 9, says: ["9: the best there is!", "Nobody can beat that. Now the real table."] },
    ],
  },
];
