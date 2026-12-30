/**
 * "Uncanny" on the light gun and in the black booth of an arcade. It is the game on the site (`games/uncanny`), with the same shelves,
 * balls and guns, out of `@games/tumble/cans`. There somebody plays a shelf for stars. Here they go from one to the next, for points,
 * until they have nothing left to throw. What it costs, and who has the record, is in `score.ts`. Pure.
 */
import { type FullShelf, SHELVES, type Tool, type Turns } from "@games/tumble/cans";
import { Rng } from "../map/index";
import type { BagName } from "./prizes";
import { ScoreGame, type ScoreView } from "./score";
import type { Own, View } from "./table";

export { DONE, endsWith, PLAY, PRICE, RECORD } from "./score";

interface Machine {
  tools: readonly [Tool, ...Tool[]];
  /**
   * How many turns every shelf brings above what somebody needs who does it well, and what they begin with on top. The further they
   * are, the fewer, or somebody good would never be done. With a gun a turn does less than a ball, so it brings more of them.
   */
  more: readonly number[];
  first: number;
}
/** The light gun shoots, and in the booth they throw. */
export const MACHINES = {
  lightgun: { tools: ["cork", "shot"], first: 1, more: [2, 2, 2, 1, 1, 1, 0, 0, 0, -1] },
  gunbooth: { tools: ["leather", "golf", "iron"], first: 1, more: [1, 1, 0, 0, 0, -1, -1, -2] },
} as const satisfies Record<string, Machine>;
export type CansName = keyof typeof MACHINES;
/** The light gun is everywhere. The booth is a rare find, and only in some of the arcades with this name: the light gun says so. */
export const BOOTH_AT = "Ticket to Lie";

/** Points for a can that is down, and for a shelf that is empty. */
export const [CAN, SHELF] = [10, 100] as const;
/** So many turns the shelf after `done` others brings. */
function brings(machine: CansName, done: number, { best }: FullShelf): number {
  const { more }: Machine = MACHINES[machine];
  return Math.max(1, best + (more[Math.min(done, more.length - 1)] ?? 0));
}

/**
 * Which shelves can come, one after the other: three on the table, three on the fence, and the rest at the fair. In every place the easy
 * ones first, as measured with a computer that throws at a can by chance: see `docs/uncanny/shelves.md`.
 */
export const LADDER: readonly (readonly string[])[] = [
  ["Small table", "Six", "Floors"],
  ["Two towers", "Wall of tin", "The scale"],
  ["Big stack", "Bridge", "The stall", "A full one"],
  ["Lighthouse", "Two tables", "The gate", "Far apart"],
  ["Tiny scales", "Two scales"],
  ["On a crate", "Steps", "Two full", "Fence full"],
  ["Odd scale", "Table stack"],
  ["Upstairs", "Hiding", "Corners", "With a loft"],
  ["High house", "Two floors", "Half full", "The last"],
];
const named = new Map(SHELVES.map((shelf) => [shelf.name, shelf]));

/** One play: what they have to throw with, how far they are, and what that is worth. */
export interface Run extends Turns {
  readonly machine: CansName;
  points: number;
  /** So many shelves are empty. */
  done: number;
  shelf: FullShelf;
  /** What comes after this one. */
  readonly rng: Rng;
}
/** The one that comes after so many. Behind the last step it is one of the fair again, but never the same twice in a row. */
function shelfAfter(done: number, rng: Rng, was?: FullShelf): FullShelf {
  const names = LADDER[done] ?? LADDER.slice(-3).flat();
  const free = names.filter((name) => name !== was?.name);
  return named.get(free[rng.int(free.length)] as string) as FullShelf;
}
export function newRun(machine: CansName, seed: number): Run {
  const rng = new Rng(seed, 19);
  const shelf = shelfAfter(0, rng);
  const turns = MACHINES[machine].first + brings(machine, 0, shelf);
  return { machine, turns, used: 0, shots: 0, points: 0, done: 0, shelf, rng };
}
/** So many cans went down. */
export const fell = (run: Run, cans: number) => {
  run.points += cans * CAN;
};
/** The shelf is empty: the next one, with new turns. What they had left goes along, also the rest of a turn. */
export function goesOn(run: Run) {
  run.points += SHELF;
  run.done++;
  run.shelf = shelfAfter(run.done, run.rng, run.shelf);
  run.turns += brings(run.machine, run.done, run.shelf);
}

/**
 * More than anybody can have after so many seconds. The biggest shelf has 42 cans, and a ball that flies, cans that fall and the next
 * shelf take longer than this together.
 */
const [BIGGEST, TAKES] = [42 * CAN + SHELF, 1.3] as const;
export const mostPoints = (seconds: number) => BIGGEST * (1 + Math.max(0, seconds) / TAKES);

/**
 * The record that stands there in the morning, how much more it can be, and the points for which something falls out. Half of the plays
 * of somebody new end above 900 to 1,060 points. Who knows it has that in nearly every play in the booth, and 2,000 in one of ten.
 */
const RECORDS = [1800, 900] as const;
export const GOAL = 1000;
/** Seconds after which nobody comes back any more. There is no clock on this one, so somebody may think for a long while. */
const LASTS = 1200;

export interface CansView extends View, ScoreView {
  game: "cans";
  machine: CansName;
  /** What fell out, by its place in `PRIZES`, or null. */
  got: number | null;
}
export class Cans extends ScoreGame {
  constructor(
    private readonly machine: CansName,
    bag: BagName,
    rng: Rng,
  ) {
    super(rng, { record: RECORDS, most: mostPoints, lasts: LASTS, prize: { goal: GOAL, bag } });
  }
  view(seat: number): Own<CansView> {
    return { game: "cans", machine: this.machine, got: this.fell(seat), ...this.stands(seat) };
  }
}
