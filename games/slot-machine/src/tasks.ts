/**
 * What is on the drums, and the tasks that can be on a card. Every place of a drum comes up as often as any
 * other, so what you see on a drum is what the chances are.
 */
export const [CHERRY, LEMON, PLUM, BELL, STAR, JOKER] = [0, 1, 2, 3, 4, 5] as const;
export type Sign = 0 | 1 | 2 | 3 | 4 | 5;
export const SIGNS = 6;
export const NAMES = ["cherry", "lemon", "plum", "bell", "star", "joker"] as const;

const [C, L, P, B, S, J] = [CHERRY, LEMON, PLUM, BELL, STAR, JOKER];
const REAL = [C, L, P, B, S] as const;
export const DRUMS = 5;
export const PLACES = 16;
/** The same signs on every drum, in another order: 5 cherries, 4 lemons, 3 plums, 2 bells, a star, a joker. */
export const STRIPS: readonly (readonly Sign[])[] = [
  [C, L, P, C, B, L, C, P, S, C, L, J, P, C, B, L],
  [L, C, B, P, C, L, S, C, P, L, C, B, C, J, L, P],
  [C, P, L, C, J, B, C, L, P, C, S, L, C, B, P, L],
  [P, C, L, B, C, S, L, C, P, J, C, L, B, C, P, L],
  [B, C, P, L, C, L, J, C, P, L, C, S, P, C, B, L],
];

/** The five signs on the line. */
export type Line = readonly Sign[];
export type Level = "easy" | "middle" | "hard" | "gold";
/** What a task pays. */
export const PAYS: Readonly<Record<Level, number>> = { easy: 5, middle: 10, hard: 20, gold: 50 };
/** The chance that a task of a level has at least, for a good player in one turn. */
export const LEVELS: Readonly<Record<Level, number>> = {
  ...{ easy: 0.7, middle: 0.45 },
  ...{ hard: 0.23, gold: 0 },
};

export interface Task {
  /** Never change it: it is how a task is known in the book that somebody saved. */
  id: string;
  says: string;
  /** Pictures for the card. Null: anything. */
  shows: readonly (Sign | null)[];
  level: Level;
  /** A joker on the line is whatever you need. */
  done(line: Line): boolean;
}

const count = (line: Line, sign: Sign) => line.filter((s) => s === sign).length;
const some = (sign: Sign, n: number) => (line: Line) => count(line, sign) + count(line, J) >= n;
/** How many there are of the one that is there most, and of the next one. */
const two = (line: Line) => {
  const [most = 0, next = 0] = REAL.map((s) => count(line, s)).sort((a, b) => b - a);
  return [most, next] as const;
};
/** Three of one and two of another, or two and two. */
const both = (n: number, m: number) => (line: Line) => {
  const [most, next] = two(line);
  return Math.max(0, n - most) + Math.max(0, m - next) <= count(line, J);
};
const same = (n: number) => (line: Line) => two(line)[0] + count(line, J) >= n;
const is = (a: Sign | undefined, b: Sign | undefined) => a === b || a === J || b === J;

const task = (
  level: Level,
  id: string,
  says: string,
  shows: Task["shows"],
  done: Task["done"],
): Task => ({ id, says, shows, level, done });

/**
 * How often somebody gets a task in one turn who goes for it and holds the right drums decides its level: see
 * `LEVELS`. A test keeps them to it, with `chanceOf` in advice.ts.
 */
export const TASKS: readonly Task[] = [
  task("easy", "pairs", "Two pairs", [C, C, L, L], both(2, 2)),
  task("easy", "star1", "A star", [S], some(S, 1)),
  task("easy", "lemon3", "3 lemons", [L, L, L], some(L, 3)),
  task("easy", "bell2", "2 bells", [B, B], some(B, 2)),
  task("easy", "full", "Three and two", [L, L, L, P, P], both(3, 2)),
  // Signs that have no task of their own with so many of them, or two tasks would look the same.
  task("easy", "four", "4 the same", [S, S, S, S], same(4)),
  task("middle", "cherry4", "4 cherries", [C, C, C, C], some(C, 4)),
  task("middle", "plum3", "3 plums", [P, P, P], some(P, 3)),
  task("middle", "middle", "Plum in the middle", [null, null, P, null, null], (line) =>
    is(line[2], P),
  ),
  task("middle", "mirror", "Mirror", [L, C, B, C, L], (line) => {
    return is(line[0], line[4]) && is(line[1], line[3]);
  }),
  task("middle", "star2", "2 stars", [S, S], some(S, 2)),
  task("middle", "lemon4", "4 lemons", [L, L, L, L], some(L, 4)),
  task("hard", "bell3", "3 bells", [B, B, B], some(B, 3)),
  task("hard", "each", "One of each", [C, L, P, B, S], (line) => {
    return REAL.filter((s) => line.includes(s)).length + count(line, J) >= 5;
  }),
  task("hard", "rare", "No cherry, no lemon", [P, B, P, S, B], (line) => {
    return !line.includes(C) && !line.includes(L);
  }),
  task("hard", "plum4", "4 plums", [P, P, P, P], some(P, 4)),
  task("hard", "five", "5 the same", [B, B, B, B, B], same(5)),
  task("hard", "cherry5", "5 cherries", [C, C, C, C, C], some(C, 5)),
  task("gold", "ends", "Bells at both ends", [B, null, null, null, B], (line) => {
    return is(line[0], B) && is(line[4], B);
  }),
  task("gold", "joker2", "2 jokers", [J, J], (line) => count(line, J) >= 2),
  task("gold", "star3", "3 stars", [S, S, S], some(S, 3)),
  task("gold", "turns", "Zigzag", [C, L, C, L, C], (line) => {
    return line.every((s, i) => is(s, i % 2 === 0 ? C : L));
  }),
  task("gold", "bell4", "4 bells", [B, B, B, B], some(B, 4)),
  task("gold", "plum5", "5 plums", [P, P, P, P, P], some(P, 5)),
];
