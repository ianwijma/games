/**
 * The rules, and nothing else. Every toy that falls in the hole goes on your shelf, however you play. The claw
 * never cheats: whether it holds is up to the physics (docs/claw-machine/decisions.md).
 */
import { OFTEN, TOYS } from "./toys";

export const id = "claw-machine";

/** So many of the same toy may lie in the box. */
const SAME = 3;

/** Endless: as long as you like. Plays: a fixed number of them, and how many toys is that? */
export const WAYS = ["endless", "plays"] as const;
export type Way = (typeof WAYS)[number];
/** So many plays the second way has. */
export const PLAYS = 20;

/** One game with a fixed number of plays. */
export interface Run {
  /** Plays that you still have. */
  left: number;
  /** Toys that you won in it. */
  won: number;
  /** The most you ever won on this level before it. Null when this is the first time. */
  best: number | null;
}
export const newRun = (best: number | null): Run => ({ left: PLAYS, won: 0, best });
/** More than ever before. The first time is not a record: there was nothing to beat. */
export const isRecord = ({ won, best }: Run): boolean => best !== null && won > best;

/** What you keep, whatever you play. */
export interface Shelf {
  /** How many you have of every toy, in the order of `TOYS`. */
  shelf: number[];
  /** All plays you ever had. */
  plays: number;
}
export interface Game extends Shelf {
  run: Run | null;
}

/** A whole number from 0 up to and not `n`. */
export type Dice = (n: number) => number;

export const newShelf = (): Shelf => ({ shelf: TOYS.map(() => 0), plays: 0 });

/** How many different ones you have. */
export const found = ({ shelf }: Pick<Shelf, "shelf">): number => shelf.filter((n) => n > 0).length;

/**
 * What goes in the box next, as places in `TOYS`. `inBox`: what lies there now. As long as you do not have
 * all other toys, there is always one in it that you miss, so there is something to go for. Gold is luck.
 */
export function fill(
  { shelf }: Pick<Shelf, "shelf">,
  inBox: readonly number[],
  count: number,
  dice: Dice,
): number[] {
  const all = [...inBox];
  const missing = (kind: number) => shelf[kind] === 0 && TOYS[kind]?.rarity !== "gold";
  const often = (kind: number) =>
    all.filter((k) => k === kind).length >= SAME ? 0 : OFTEN[TOYS[kind]?.rarity ?? "common"];
  const kinds = TOYS.map((_, i) => i);
  for (let n = 0; n < count; n++) {
    // The last one is one that you do not have, when there is none yet.
    const last = n === count - 1 && !all.some(missing);
    const some = last && kinds.some(missing) ? kinds.filter(missing) : kinds;
    const total = some.reduce((sum, kind) => sum + often(kind), 0);
    let left = dice(Math.max(1, total));
    const pick = some.find((kind) => {
      left -= often(kind);
      return left < 0;
    });
    all.push(pick ?? 0);
  }
  return all.slice(inBox.length);
}

/** The claw goes down. */
export function played(game: Game) {
  game.plays++;
  if (game.run) game.run.left--;
}

/** What fell in the hole. `fresh`: you did not have it yet. */
export interface Win {
  kind: number;
  fresh: boolean;
  /** How many of it you have now. */
  count: number;
}

export function win(game: Game, kind: number): Win {
  const count = (game.shelf[kind] ?? 0) + 1;
  game.shelf[kind] = count;
  if (game.run) game.run.won++;
  return { kind, fresh: count === 1, count };
}

/** Why a game is over, once the claw is back. `toys`: how many are in the box, or on their way. */
export type Over = "plays" | "empty";
export function overBy(run: Run | null, toys: number, refill: boolean): Over | null {
  if (toys === 0 && !refill) return "empty";
  return run?.left === 0 ? "plays" : null;
}
