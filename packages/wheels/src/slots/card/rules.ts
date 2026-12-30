/**
 * The rules of a card, on any machine. A card has nine tasks, and you have nine turns. In a turn you pull, hold
 * what you like and pull the other drums again, twice. Then you tick off one task that is on the line. Three times
 * in a card you may nudge a drum one place. The jackpot is on top of that: it pays by itself. Pure, and the state
 * is plain JSON.
 */
import {
  countsAs,
  isDone,
  type Level,
  lineAt,
  type Machine,
  type Sign,
  type Task,
} from "./machine";

export const PULLS = 3;
/** As many as there are squares: for a full card every turn has to be a good one. */
export const TURNS = 9;
export const SQUARES = 9;
/** On a whole card. With one in every turn a perfect player filled 85 of 100 cards. */
export const NUDGES = 3;
/** One card in so many has a gold task. */
const GOLD = 3;

/** From 0 up to and not 1. */
export type Dice = () => number;

export interface Game {
  /** Places in `Machine.tasks`, three rows of three. */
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
  /** What the squares brought. */
  coins: number;
  /** What the jackpot brought on this card, and in which turn it last did. 0: not yet. */
  jackpot: number;
  hit: number;
}
/** What stays when a card is over. */
export interface Records {
  /** How often you did every task, in the order of `Machine.tasks`. */
  book: number[];
  cards: number;
  full: number;
  /** The best card, without a jackpot: that one is luck, and it would be the best forever. */
  best: number;
  /** What is in the jackpot now, how often you had it, and the biggest one. */
  pot: number;
  jackpots: number;
  biggest: number;
}
export const newRecords = (m: Machine): Records => ({
  ...{ book: m.tasks.map(() => 0), cards: 0, full: 0, best: 0 },
  ...{ pot: m.jackpot?.starts ?? 0, jackpots: 0, biggest: 0 },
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
export function newCard({ tasks }: Machine, book: readonly number[], dice: Dice): number[] {
  const missing = (t: number) => book[t] === 0;
  const of = (level: Level, n: number, first: boolean) => {
    const all = mixed(
      tasks.flatMap((task, i) => (task.level === level ? [i] : [])),
      dice,
    );
    // One that you miss goes to the front.
    if (first) all.sort((a, b) => Number(missing(b)) - Number(missing(a)));
    return all.slice(0, n);
  };
  const levels: Level[] = ["easy", "middle", "hard"];
  const open = levels.filter((l) => tasks.some((task, i) => task.level === l && missing(i)));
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

const nobody = (m: Machine) => m.strips.map(() => false);
/** How many places a drum has. All of them have as many. */
export const placesOf = (m: Machine) => (m.strips[0] as readonly number[]).length;
/** `at`: where the drums stand. The next card goes on from there. */
export const newGame = (
  m: Machine,
  book: readonly number[],
  dice: Dice,
  at?: readonly number[],
): Game => ({
  ...{ card: newCard(m, book, dice), ticked: Array<boolean>(SQUARES).fill(false) },
  ...{ at: at ? [...at] : m.strips.map(() => any(dice, placesOf(m))), held: nobody(m) },
  ...{ turn: 1, pulls: PULLS, nudges: NUDGES, coins: 0, jackpot: 0, hit: 0 },
});

export const isOver = (g: Game) => g.turn > TURNS || g.ticked.every(Boolean);
export const taskOn = (m: Machine, g: Pick<Game, "card">, square: number) =>
  m.tasks[g.card[square] as number] as Task;

/** Between the first and the last pull of a turn. */
export const canHold = (g: Game) => !isOver(g) && g.pulls > 0 && g.pulls < PULLS;
/** With all drums held there is nothing left to turn. */
export const canPull = (g: Game) =>
  !isOver(g) && g.pulls > 0 && !(g.pulls < PULLS && g.held.every(Boolean));
export const canNudge = (g: Game) => !isOver(g) && g.nudges > 0 && g.pulls < PULLS;

export const hold = (g: Game, drum: number): Game =>
  canHold(g) ? { ...g, held: g.held.map((h, i) => (i === drum ? !h : h)) } : g;

/** All drums that are not held turn to a new place, each as likely as the next. */
export function pull(m: Machine, g: Game, dice: Dice): Game {
  if (!canPull(g)) return g;
  const held = g.pulls === PULLS ? nobody(m) : g.held;
  const at = g.at.map((place, i) => (held[i] ? place : any(dice, placesOf(m))));
  return { ...g, at, held, pulls: g.pulls - 1 };
}

/** One place on (1: the sign above the line comes down) or back (-1). */
export function nudge(m: Machine, g: Game, drum: number, way: 1 | -1): Game {
  if (!canNudge(g)) return g;
  const size = placesOf(m);
  const at = g.at.map((place, i) => (i === drum ? (place + way + size) % size : place));
  return { ...g, at, nudges: g.nudges - 1 };
}

/** The squares that you may tick now. */
export function ready(m: Machine, g: Game): number[] {
  if (g.pulls === PULLS || isOver(g)) return [];
  const line = lineAt(m, g.at);
  return g.card.flatMap((_, i) =>
    !g.ticked[i] && isDone(m, taskOn(m, g, i).need, line) ? [i] : [],
  );
}

/** Drum by drum what makes this square ready: the sign that lies there counts as this one. Null: it plays no part. */
export const madeOf = (m: Machine, g: Game, square: number) =>
  countsAs(m, taskOn(m, g, square).need, lineAt(m, g.at));

/** A joker on the line that is another sign now, for a square that is ready with it. */
export interface Helps {
  drum: number;
  as: Sign;
  square: number;
}
/** The first one, for who does not know what a joker is. */
export function jokerHelps(m: Machine, g: Game): Helps | null {
  const line = lineAt(m, g.at);
  for (const square of ready(m, g)) {
    for (const [drum, as] of madeOf(m, g, square).entries()) {
      if (line[drum] === m.joker && as !== null && as !== m.joker) return { drum, as, square };
    }
  }
  return null;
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
export function worth(m: Machine, g: Pick<Game, "card" | "ticked">, square: number): Worth {
  const after = g.ticked.map((t, i) => t || i === square);
  const lines = LINES.filter(
    (l) => (l as readonly number[]).includes(square) && l.every((i) => after[i]),
  );
  const full = after.every(Boolean);
  const coins = m.pays[taskOn(m, g, square).level] + lines.length * m.line + (full ? m.full : 0);
  return { coins, lines, full };
}

/** The next turn, without ticking anything. */
export const skip = (g: Game): Game =>
  isOver(g) || g.pulls === PULLS
    ? g
    : { ...g, turn: g.turn + 1, pulls: PULLS, held: g.held.map(() => false) };

/** Ticks a square that is on the line. Then the next turn begins. */
export function tick(m: Machine, g: Game, square: number): Game {
  if (!ready(m, g).includes(square)) return g;
  const ticked = g.ticked.map((t, i) => t || i === square);
  return { ...skip(g), ticked, coins: g.coins + worth(m, g, square).coins };
}

/** The jackpot lies on the line. Once in a turn: holding it and pulling again brings no second one. */
export const hasJackpot = (m: Machine, g: Game): boolean =>
  m.jackpot !== null &&
  !isOver(g) &&
  g.pulls < PULLS &&
  g.hit !== g.turn &&
  isDone(m, m.jackpot.need, lineAt(m, g.at));

/** Pays all that is in the pot, and a new one begins. The turn goes on: you may still tick a square. */
export function takeJackpot(
  m: Machine,
  g: Game,
  records: Records,
): { game: Game; records: Records } {
  if (!hasJackpot(m, g)) return { game: g, records };
  const { pot, jackpots, biggest } = records;
  return {
    game: { ...g, jackpot: g.jackpot + pot, hit: g.turn },
    records: {
      ...records,
      ...{ pot: m.jackpot?.starts ?? 0, jackpots: jackpots + 1, biggest: Math.max(biggest, pot) },
    },
  };
}
/** What one pull puts in the pot. */
export const grown = (m: Machine, records: Records): Records => ({
  ...records,
  pot: records.pot + (m.jackpot?.grows ?? 0),
});

/** What is in the book after a square was ticked. */
export const inBook = (records: Records, task: number): Records => ({
  ...records,
  book: records.book.map((n, i) => (i === task ? n + 1 : n)),
});
/** When a card is over. */
export const finished = (records: Records, g: Game): Records => ({
  ...records,
  cards: records.cards + 1,
  full: records.full + (g.ticked.every(Boolean) ? 1 : 0),
  best: Math.max(records.best, g.coins),
});
