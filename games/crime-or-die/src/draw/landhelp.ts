/**
 * The slow half of a land, for a worker: its plan, how it looks from far away, and its pieces, each as lists for the graphics card. The page asks
 * one thing at a time and puts it on the card: `viewlands.ts`. Who carries the questions over is `room/cityworker.ts`.
 *
 * A land follows from its name, its seed and its place alone. So that is all a worker is told, and what it makes is what the page would make.
 */
import type { Land, LandPlan, Square } from "../map/land";
import { KnownLand, makerOf } from "../map/lands";
import { listsOfPart, type PartLists } from "./landlists";

/** What of it. A number: all of it from far away, with so many metres in a pixel. */
export type LandWish = "plan" | number | Square;
export interface LandJob {
  land: Land;
  of: LandWish;
  /** The page had to make this already, for who walks there. Then the worker does not make it once more. */
  plan?: LandPlan;
}
export type LandMade = { plan: LandPlan } | { lists: PartLists };

/** Who makes those for a page. Not given: the page makes them itself. */
export interface LandHelp {
  /** Gives back what drops the question. */
  ask(job: LandJob, hears: (made: LandMade) => void, fails: (why: string) => void): () => void;
  /** Nobody is close to any land now. */
  rests(): void;
}

/** The lists of a part, on the page or in a worker. */
export const listsFor = (known: KnownLand, of: number | Square): PartLists => {
  const isAll = typeof of === "number";
  const part = isAll ? known.far(of) : known.piece(of);
  return listsOfPart(part, (x, y) => known.high(x, y), isAll ? Infinity : of.level);
};

/** The land of the last question. Its plan stays with it, so only the first question about a land has to make that. */
let last: KnownLand | null = null;
export function landMade({ land, of, plan }: LandJob): LandMade {
  const { key, seed, middle } = land;
  const old = last?.land;
  const isOld = old?.key === key && old.seed === seed;
  if (!last || !isOld || old.middle.x !== middle.x || old.middle.y !== middle.y) {
    const maker = makerOf(key);
    if (!maker) throw new Error(`No worker knows ${key}`);
    last = new KnownLand(land, maker);
  }
  if (plan) last.takes(plan);
  return of === "plan" ? { plan: last.plan } : { lists: listsFor(last, of) };
}

/** The memory of those, to hand over without a copy. Not that of a plan: the worker needs it for the next question. */
export const memoryOfLand = (made: LandMade): ArrayBuffer[] => {
  if ("plan" in made) return [];
  const { ground, solids, leaves, shades } = made.lists;
  return [ground, solids, leaves, shades].map((list) => list.buffer);
};
