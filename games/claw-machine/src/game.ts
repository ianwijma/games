/**
 * The rules, and nothing else. You play as often as you like, and every toy that falls in the hole goes on
 * your shelf. The claw never cheats: whether it holds is up to the physics (docs/claw-machine/decisions.md).
 */
import { OFTEN, TOYS } from "./toys";

export const id = "claw-machine";

/** Toys in a full box, and how few there may be before more come in. */
export const FULL = 30;
export const LOW = 22;
/** So many of the same toy may lie in the box. */
const SAME = 3;

export interface Game {
  /** How many you have of every toy, in the order of `TOYS`. */
  shelf: number[];
  plays: number;
}

/** A whole number from 0 up to and not `n`. */
export type Dice = (n: number) => number;

export const newGame = (): Game => ({ shelf: TOYS.map(() => 0), plays: 0 });

/** How many different ones you have. */
export const found = (game: Game): number => game.shelf.filter((n) => n > 0).length;

/**
 * What goes in the box next, as places in `TOYS`. `inBox`: what lies there now. As long as you do not have
 * all other toys, there is always one in it that you miss, so there is something to go for. Gold is luck.
 */
export function fill(game: Game, inBox: readonly number[], count: number, dice: Dice): number[] {
  const all = [...inBox];
  const missing = (kind: number) => game.shelf[kind] === 0 && TOYS[kind]?.rarity !== "gold";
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
  return { kind, fresh: count === 1, count };
}
