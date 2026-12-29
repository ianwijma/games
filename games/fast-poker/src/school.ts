/**
 * Three hands that explain poker while you play them. In the first two all cards lie open, with how often
 * everybody wins, so you see why something is a good idea. In the third one they are closed, and you lie.
 * After "Teaching Poker to the Complete Newbie" (first the betting, then the hands) and how Chris Moneymaker
 * does it (first open, then face down). Every number in the words is true: the tests count it. Pure.
 */
import {
  dealPoker,
  handWorth,
  openPoker,
  type PokerChoice,
  type PokerTable,
  pick,
  pokerSeat,
  RANKS,
  SUITS,
  showCards,
  sitDown,
} from "@games/cards/poker";

export const TEACHERS = ["You", "Mo", "Sam", "Jo"] as const;

/** What somebody has to do to go on. `lift`: look at their own cards. */
export type Goes = "next" | "lift" | PokerChoice;
export interface Step {
  /**
   * What the words are about, with a space between them: cards, wherever they lie, `mine` (your own two,
   * also face down), `pot`, `chances` (how often everybody wins) or `you` (how often you do, without an
   * arrow). Nothing: no place at all.
   */
  at: string;
  /** What there is to see, and why that matters. */
  says: string;
  why: string;
  goes: Goes;
  /** Why the other choices are worth less here. */
  not?: Partial<Record<PokerChoice, string>>;
  /** They find out by themselves: the right button only lights up after a wrong one. */
  ask?: boolean;
  /** A list under the words: what beats what, or all that they learned. */
  list?: "ranks" | "rules";
}
export interface Lesson {
  title: string;
  /** All cards lie open. */
  open: boolean;
  /** Yours first. */
  hands: readonly [string, string, string, string];
  board: string;
  /** How often each of them wins before there is anything on the table, in hundreds. */
  begins?: readonly [number, number, number, number];
  /** Who shows their cards when it is over. */
  shows?: number;
  steps: readonly Step[];
  /** What the others choose, one question after the other: only of those who are asked, in their order. */
  others: readonly (readonly PokerChoice[])[];
}

export const LESSONS: readonly Lesson[] = [
  {
    title: "Hand 1 of 3: who wins?",
    open: true,
    hands: ["Ks Qs", "9h 9c", "Ac 4d", "7h 2c"],
    board: "Kh Qd 5c 2s Jd",
    begins: [36, 32, 23, 9],
    steps: [
      {
        ...{ at: "Ks Qs", goes: "next" },
        says: "These two are yours",
        why: "In this hand you see all cards. The others only see their own.",
      },
      {
        ...{ at: "pot", goes: "next" },
        says: "Everybody put in 5",
        why: "The best hand wins all of it.",
      },
      {
        ...{ at: "chances", goes: "stay" },
        says: "How often each of you wins",
        why: "You are ahead, but not by much. So stay: three more cards for only 5.",
        not: {
          out: "You have the best chance of all four. Don't throw that away for 5 chips.",
          double: "Too early: you still lose 2 of 3 times. First look, for little.",
        },
      },
      {
        ...{ at: "Kh Qd Ks Qs you", goes: "double" },
        says: "Two kings and two queens!",
        why: "Now you win 85 of 100 times. Far ahead? Then make it expensive: double.",
        not: {
          out: "Now? You nearly always win from here.",
          stay: "Then Mo pays only half, and can still find a third nine.",
        },
      },
      {
        ...{ at: "9h 9c you", goes: "double", ask: true },
        says: "Mo still has only one pair",
        why: "All five cards lie there, and nobody can beat you. What brings in the most?",
        not: {
          out: "Then Mo gets the pot, with worse cards than yours.",
          stay: "You win, but Mo pays only 20. Double, and it is 40.",
        },
      },
      {
        ...{ at: "Kh Qd Jd Ks Qs", goes: "next" },
        says: "Your best five count",
        why: "Out of your own two and the five on the table. Two pair beats Mo's one pair.",
      },
      {
        ...{ at: "", goes: "next", list: "ranks" },
        says: "What beats what",
        why: "The harder it is to get, the more it is worth.",
      },
    ],
    others: [["stay", "stay", "out"], ["stay", "out"], ["stay"], ["stay"], ["stay"]],
  },
  {
    title: "Hand 2 of 3: when to go",
    open: true,
    hands: ["Ac Jc", "Ks Kh", "8d 7h", "10d 4s"],
    board: "Kd 8s 3h 2c 9d",
    begins: [29, 45, 15, 11],
    steps: [
      {
        ...{ at: "Ks Kh you", goes: "stay" },
        says: "Mo has two kings, and is ahead",
        why: "But you win 3 of 10 times, and a look costs only 5. So stay.",
        not: {
          out: "Not yet. With an ace and a jack, 5 is a good price for three more cards.",
          double: "Only make it expensive when you are ahead. Here that is Mo.",
        },
      },
      {
        ...{ at: "Kd Ks Kh you", goes: "out", ask: true },
        says: "Three kings for Mo, nothing for you",
        why: "Staying costs 10 now, and you win only 1 of 100 times. What do you do?",
        not: {
          stay: "The 10 you put in is gone, whatever you do. Don't send more after it.",
          double: "A lie? Nobody runs away with three kings.",
        },
      },
      {
        ...{ at: "8s 8d", goes: "next" },
        says: "Sam had two eights, and kept paying",
        why: "That cost Sam 50, and you only 10. Going in time is half of poker.",
      },
    ],
    others: [["stay", "stay", "out"], ["double", "stay"], ["stay"], ["stay", "stay"]],
  },
  {
    title: "Hand 3 of 3: the lie",
    open: false,
    hands: ["8c 7c", "10s 9h", "9s 9d", "6h 3s"],
    board: "Ad Kh Qs 2s 4d",
    shows: 2,
    steps: [
      {
        ...{ at: "mine", goes: "lift" },
        says: "Now as in a real game: closed",
        why: "Hold your finger on the table to look at yours.",
      },
      {
        ...{ at: "mine", goes: "stay" },
        says: "An eight and a seven",
        why: "Low, but they can still become five in a row. For 5 you may look: stay.",
        not: {
          out: "Often a good choice! But then you miss the best part of this hand.",
          double: "Too early to lie: there is nothing on the table yet to be afraid of.",
        },
      },
      {
        ...{ at: "Ad Kh Qs", goes: "double" },
        says: "High cards, and none of them helps you",
        why: "But only you know that! The others are afraid that you have an ace. So double.",
        not: {
          out: "The safe choice, and mostly the best one. But try it once: only two are left.",
          stay: "Then you get to the end, and there the best cards win. Not yours.",
        },
      },
      {
        ...{ at: "9s 9d", goes: "next" },
        says: "Sam went, with two nines!",
        why: "A lie works when the table looks dangerous, and only a few are left to believe it.",
      },
      {
        ...{ at: "", goes: "next", list: "rules" },
        says: "That is all of it",
        why: "",
      },
    ],
    others: [
      ["stay", "stay", "out"],
      ["stay", "stay"],
      ["out", "out"],
    ],
  },
];

/** All that they learned, to take along. */
export const RULES: readonly (readonly [when: string, what: string, why: string])[] = [
  ["Far ahead", "Double", "make it expensive"],
  ["It is close", "Stay", "more cards for little"],
  ["Far behind", "Out", "what you put in is gone"],
  ["Now and then", "Lie", "but not too often"],
];

/** "Ah Kd 10s", as people write them. */
export const cardsOf = (text: string): number[] =>
  text
    .split(" ")
    .filter((w) => w !== "")
    .map((w) => {
      const suit = SUITS.findIndex((s) => s[0] === w.at(-1));
      return suit * 13 + RANKS.indexOf(w.slice(0, -1) as (typeof RANKS)[number]);
    });

const PLACES = ["mine", "pot", "chances", "you"] as const;
/** What the words are about, taken apart. */
export function aboutOf(at: string): { cards: number[]; places: Set<(typeof PLACES)[number]> } {
  const words = at.split(" ");
  const places = PLACES.filter((p) => words.includes(p));
  const cards = words.filter((w) => !places.some((p) => p === w));
  return { cards: cardsOf(cards.join(" ")), places: new Set(places) };
}

/** Everybody sits, and nothing was dealt yet. */
export function emptyTable(): PokerTable {
  const table = openPoker();
  for (const seat of TEACHERS.keys()) sitDown(table, seat);
  return table;
}

/** The table of a lesson, with its cards dealt. `hand`: which one it is, from 0. */
export function lessonTable(hand: number): PokerTable {
  const lesson = LESSONS[hand] as Lesson;
  const table = emptyTable();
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

/** It is over, and somebody still has to show what they had. */
export const showsLater = (table: PokerTable, hand: number): boolean => {
  const who = LESSONS[hand]?.shows;
  return table.phase === "show" && who !== undefined && !pokerSeat(table, who)?.open;
};
export function lessonShows(table: PokerTable, hand: number): PokerTable {
  const next = structuredClone(table);
  showCards(next, LESSONS[hand]?.shows ?? -1);
  return next;
}

/**
 * How often each of them wins, in hundreds, with these cards on the table: at least three. It counts every
 * way in which it can go on, without the cards that everybody can see. `out`: who does not play any more.
 */
export function chances(
  hands: readonly (readonly number[])[],
  board: readonly number[],
  out: readonly boolean[],
): number[] {
  const known = new Set([...hands.flat(), ...board]);
  const left = Array.from({ length: 52 }, (_, c) => c).filter((c) => !known.has(c));
  const won = hands.map(() => 0);
  let all = 0;
  const count = (cards: readonly number[]) => {
    const scores = hands.map((own, k) => (out[k] ? -1 : handWorth([...own, ...cards]).score));
    const best = Math.max(...scores);
    const many = scores.filter((s) => s === best).length;
    for (const [k, s] of scores.entries()) if (s === best) won[k] = (won[k] ?? 0) + 1 / many;
    all++;
  };
  const goOn = (cards: readonly number[], from: number) => {
    if (cards.length >= 5) return count(cards);
    for (let k = from; k < left.length; k++) goOn([...cards, left[k] as number], k + 1);
  };
  goOn(board, 0);
  return won.map((w) => (100 * w) / all);
}
