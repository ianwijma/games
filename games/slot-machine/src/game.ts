/**
 * The rules, and nothing else. A card has nine tasks, and you have nine turns. In a turn you pull, hold what you
 * like and pull the other drums again, twice. Then you tick off one task that is on the line. Three times in a
 * card you may nudge a drum one place. Coins are only the score: you never need any
 * (docs/slot-machine/decisions.md).
 */
import {
  DRUMS,
  type Level,
  type Line,
  PAYS,
  PLACES,
  type Sign,
  STRIPS,
  TASKS,
  type Task,
} from "./tasks";

export const id = "slot-machine";

export const PULLS = 3;
/** As many as there are squares: for a full card every turn has to be a good one. */
export const TURNS = 9;
/** On a whole card. With one in every turn a perfect player filled 85 of 100 cards. */
export const NUDGES = 3;
/** For every line of three squares, and for all nine. */
export const LINE_PAYS = 25;
export const FULL_PAYS = 100;
/** One card in so many has a gold task. */
const GOLD = 3;

/** From 0 up to and not 1. */
export type Dice = () => number;

export interface Game {
  /** Places in `TASKS`, three rows of three. */
  card: number[];
  ticked: boolean[];
  /** The place of every drum that is on the line. */
  at: number[];
  held: boolean[];
  /** Counts from 1. */
  turn: number;
  /** Pulls left in this turn, and nudges left on this card. */
  pulls: number;
  nudges: number;
  coins: number;
}
/** What stays when a card is over. */
export interface Records {
  /** How often you did every task, in the order of `TASKS`. */
  book: number[];
  cards: number;
  full: number;
  best: number;
}
export const newRecords = (): Records => ({
  ...{ book: TASKS.map(() => 0), cards: 0 },
  ...{ full: 0, best: 0 },
});
/** How many different tasks you ever did. */
export const found = (records: Records) => records.book.filter((n) => n > 0).length;

const any = (dice: Dice, n: number) => Math.min(n - 1, Math.floor(dice() * n));
function mixed<T>(list: readonly T[], dice: Dice): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = any(dice, i + 1);
    [out[i], out[k]] = [out[k] as T, out[i] as T];
  }
  return out;
}

/**
 * Three easy tasks, three in between and three hard ones, anywhere on the card. Sometimes one of the hard ones is
 * gold. As long as you miss a task that is not gold, one of those is on the card.
 */
export function newCard(book: readonly number[], dice: Dice): number[] {
  const missing = (t: number) => book[t] === 0;
  const of = (level: Level, n: number, first: boolean) => {
    const all = mixed(
      TASKS.flatMap((task, i) => (task.level === level ? [i] : [])),
      dice,
    );
    // One that you miss goes to the front.
    if (first) all.sort((a, b) => Number(missing(b)) - Number(missing(a)));
    return all.slice(0, n);
  };
  const levels: Level[] = ["easy", "middle", "hard"];
  const open = levels.filter((l) => TASKS.some((task, i) => task.level === l && missing(i)));
  const pick = open.length > 0 ? open[any(dice, open.length)] : null;
  const gold = any(dice, GOLD) === 0 ? 1 : 0;
  return mixed(
    [
      ...of("easy", 3, pick === "easy"),
      ...of("middle", 3, pick === "middle"),
      ...of("hard", 3 - gold, pick === "hard"),
      ...of("gold", gold, false),
    ],
    dice,
  );
}

const nobody = () => Array<boolean>(DRUMS).fill(false);
/** `at`: where the drums stand. The next card goes on from there. */
export const newGame = (book: readonly number[], dice: Dice, at?: readonly number[]): Game => ({
  ...{ card: newCard(book, dice), ticked: Array<boolean>(9).fill(false) },
  ...{ at: at ? [...at] : STRIPS.map(() => any(dice, PLACES)), held: nobody() },
  ...{ turn: 1, pulls: PULLS, nudges: NUDGES, coins: 0 },
});

export const isOver = (g: Game) => g.turn > TURNS || g.ticked.every(Boolean);
export const taskOn = (g: Game, square: number) => TASKS[g.card[square] as number] as Task;
export const lineAt = (at: readonly number[]): Line =>
  at.map((place, i) => (STRIPS[i] as readonly Sign[])[place] as Sign);

/** Between the first and the last pull of a turn. */
export const canHold = (g: Game) => !isOver(g) && g.pulls > 0 && g.pulls < PULLS;
/** With all drums held there is nothing left to turn. */
export const canPull = (g: Game) =>
  !isOver(g) && g.pulls > 0 && !(g.pulls < PULLS && g.held.every(Boolean));
export const canNudge = (g: Game) => !isOver(g) && g.nudges > 0 && g.pulls < PULLS;

export const hold = (g: Game, drum: number): Game =>
  canHold(g) ? { ...g, held: g.held.map((h, i) => (i === drum ? !h : h)) } : g;

/** All drums that are not held turn to a new place, each as likely as the next. */
export function pull(g: Game, dice: Dice): Game {
  if (!canPull(g)) return g;
  const held = g.pulls === PULLS ? nobody() : g.held;
  const at = g.at.map((place, i) => (held[i] ? place : any(dice, PLACES)));
  return { ...g, at, held, pulls: g.pulls - 1 };
}

/** One place on (1: the sign above the line comes down) or back (-1). */
export function nudge(g: Game, drum: number, way: 1 | -1): Game {
  if (!canNudge(g)) return g;
  const at = g.at.map((place, i) => (i === drum ? (place + way + PLACES) % PLACES : place));
  return { ...g, at, nudges: g.nudges - 1 };
}

/** The squares that you may tick now. */
export function ready(g: Game): number[] {
  if (g.pulls === PULLS || isOver(g)) return [];
  const line = lineAt(g.at);
  return g.card.flatMap((_, i) => (!g.ticked[i] && taskOn(g, i).done(line) ? [i] : []));
}

export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const satisfies readonly (readonly number[])[];

export interface Worth {
  coins: number;
  /** Lines that become full with it, and whether the card does. */
  lines: (readonly number[])[];
  full: boolean;
}
/** What a square pays now. */
export function worth(g: Pick<Game, "card" | "ticked">, square: number): Worth {
  const after = g.ticked.map((t, i) => t || i === square);
  const lines = LINES.filter(
    (l) => (l as readonly number[]).includes(square) && l.every((i) => after[i]),
  );
  const full = after.every(Boolean);
  const task = TASKS[g.card[square] as number] as Task;
  const coins = PAYS[task.level] + lines.length * LINE_PAYS + (full ? FULL_PAYS : 0);
  return { coins, lines, full };
}

/** The next turn, without ticking anything. */
export const skip = (g: Game): Game =>
  isOver(g) || g.pulls === PULLS ? g : { ...g, turn: g.turn + 1, pulls: PULLS, held: nobody() };

/** Ticks a square that is on the line. Then the next turn begins. */
export function tick(g: Game, square: number): Game {
  if (!ready(g).includes(square)) return g;
  const ticked = g.ticked.map((t, i) => t || i === square);
  return { ...skip(g), ticked, coins: g.coins + worth(g, square).coins };
}

/** What is in the book after a square was ticked. */
export const inBook = (records: Records, task: number): Records => ({
  ...records,
  book: records.book.map((n, i) => (i === task ? n + 1 : n)),
});
/** When a card is over. */
export const finished = (records: Records, g: Game): Records => ({
  ...{ book: records.book, cards: records.cards + 1 },
  full: records.full + (g.ticked.every(Boolean) ? 1 : 0),
  best: Math.max(records.best, g.coins),
});
