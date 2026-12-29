/**
 * Three hands that explain poker while you play them. In the first two all cards lie open: what wins, and
 * when to go. In the third one they are closed, and you lie. After "Teaching Poker to the Complete Newbie"
 * (first the betting, then the hands) and how Chris Moneymaker does it (first open, then face down). Pure.
 */
import {
  dealPoker,
  openPoker,
  type PokerChoice,
  type PokerTable,
  pick,
  pokerSeat,
  RANKS,
  SUITS,
  sitDown,
} from "@games/cards/poker";

export const TEACHERS = ["You", "Mo", "Sam", "Jo"] as const;

/** What somebody has to do to go on. `lift`: look at their own cards. */
export type Goes = "next" | "lift" | PokerChoice;
export interface Step {
  says: string;
  goes: Goes;
  /** Show the list of what beats what. */
  ranks?: boolean;
}
export interface Lesson {
  title: string;
  /** All cards lie open. */
  open: boolean;
  /** Yours first. */
  hands: readonly [string, string, string, string];
  board: string;
  steps: readonly Step[];
  /** What the others choose, one question after the other: only of those who are asked, in their order. */
  others: readonly (readonly PokerChoice[])[];
}

export const LESSONS: readonly Lesson[] = [
  {
    title: "Hand 1 of 3: who wins?",
    open: true,
    hands: ["Ks Kd", "9h 9c", "Ac 4d", "7h 2c"],
    board: "Kh 9d 3c 5s Jd",
    steps: [
      {
        says: "Everybody gets two cards. In this hand they all lie open, so you can see how it goes.",
        goes: "next",
      },
      {
        says: "Everybody put in some chips already. That is the pot, and the best hand gets all of it.",
        goes: "next",
      },
      { says: "You have two kings: the best pair at the table. Stay in.", goes: "stay" },
      {
        says: "Three cards for everybody! Your best five count, out of these and your own two.",
        goes: "next",
      },
      {
        says: "That gives you three kings. Stay again. It costs a bit more every time.",
        goes: "stay",
      },
      {
        says: "The last two cards. Nobody here can beat you. So double: then Mo has to pay as much, or go.",
        goes: "double",
      },
      {
        says: "Three kings beat three nines: the pot is yours! What beats what:",
        goes: "next",
        ranks: true,
      },
    ],
    others: [["stay", "stay", "out"], ["stay", "out"], ["stay"], ["stay"]],
  },
  {
    title: "Hand 2 of 3: when to go",
    open: true,
    hands: ["7c 2d", "As Ah", "Qd Jd", "8c 8s"],
    board: "Qs 5h 9c 3d Kh",
    steps: [
      {
        says: "Still open. Look around first: Mo has two aces. You have a seven and a two, so nothing.",
        goes: "next",
      },
      {
        says: "So go. That costs nothing more: you only lose what you put in before the cards.",
        goes: "out",
      },
      {
        says: "Mo wins, and Sam paid a lot. You lost almost nothing. Going in time is half of poker.",
        goes: "next",
      },
    ],
    others: [
      ["double", "stay", "stay"],
      ["stay", "out"],
      ["double", "stay"],
      ["stay"],
      ["double", "stay"],
      ["stay"],
    ],
  },
  {
    title: "Hand 3 of 3: the lie",
    open: false,
    hands: ["8c 5d", "10s 9h", "9s 9d", "6h 3s"],
    board: "Ad Kc Qh 2s 7d",
    steps: [
      {
        says: "Now the cards are closed, as in a real game. Hold your finger on the table to look at yours.",
        goes: "lift",
      },
      {
        says: "An eight and a five. That is not much. But nobody else knows that! Stay, and see three cards.",
        goes: "stay",
      },
      {
        says: "Ace, king, queen. You have nothing. But act as if one of those is yours: double!",
        goes: "double",
      },
      {
        says: "They believed you! That is a bluff. Do it too often, and they stop believing you.",
        goes: "next",
      },
      {
        says: "That is all of it. Stay, double or out, three times. The best cards win, or the best liar.",
        goes: "next",
      },
    ],
    others: [
      ["stay", "stay", "out"],
      ["stay", "stay"],
      ["out", "out"],
    ],
  },
];

/** "Ah Kd 10s", as people write them. */
export const cardsOf = (text: string): number[] =>
  text.split(" ").map((w) => {
    const suit = SUITS.findIndex((s) => s[0] === w.at(-1));
    return suit * 13 + RANKS.indexOf(w.slice(0, -1) as (typeof RANKS)[number]);
  });

/** The table of a lesson, with its cards dealt. `hand`: which one it is, from 0. */
export function lessonTable(hand: number): PokerTable {
  const lesson = LESSONS[hand] as Lesson;
  const table = openPoker();
  for (const seat of TEACHERS.keys()) sitDown(table, seat);
  table.hand = hand;
  dealPoker(table, [...TEACHERS.keys()], 5, { int: () => 0 });
  for (const s of table.seats) {
    s.cards = cardsOf(lesson.hands[s.seat] as string);
    s.open = lesson.open;
  }
  table.deck = cardsOf(lesson.board).reverse();
  return table;
}

/** You choose, and then the others do what is written down for them. `asked`: which question it is. */
export function lessonPicks(
  table: PokerTable,
  hand: number,
  asked: number,
  choice: PokerChoice | null,
): PokerTable {
  const next = structuredClone(table);
  const theirs = LESSONS[hand]?.others[asked] ?? [];
  const who = next.seats.filter((s) => s.asked && s.seat !== 0).map((s) => s.seat);
  if (choice !== null) pick(next, 0, choice);
  for (const [k, seat] of who.entries()) pick(next, seat, theirs[k] ?? "out");
  return next;
}

/** You are not asked any more, and the others still are. */
export const goesByItself = (table: PokerTable): boolean =>
  (table.phase === "choose" || table.phase === "follow") && !pokerSeat(table, 0)?.asked;
