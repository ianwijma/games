/** What burns, and what you see happen for a moment. */
import type { Blaze } from "../traffic/brigade";
import type { Loose } from "./loose";
import type { Kerb } from "./nearby";

/** Something that burns: a tree, or what is left of a car. */
export interface Fire extends Blaze {
  tree: Kerb | null;
  car: Loose | null;
}

export interface Effect {
  kind: "blast" | "smoke" | "money" | "glass" | "shout" | "party" | "plunge";
  x: number;
  y: number;
  /** When it began, in seconds. */
  since: number;
  size: number;
  /** How high the ground is there. */
  h?: number;
  /** In which station of the metro it is, or 0: see `Mess.place`. */
  place?: number;
}
/** Seconds that something of it can be seen. */
export const lastsFor = ({ kind, size }: Effect): number => {
  if (kind === "plunge") return size >= SWIMS ? SWIMS_FOR : 1.6;
  return kind === "blast" ? 11 : kind === "party" ? 2.6 : 1.6;
};
/** Something you see happen, and nothing else: it changes nobody. `h` is how high the ground is there. */
export type Sight =
  | { kind: "blast"; x: number; y: number; h: number; size: number }
  /** `plunge`: somebody jumps in the water. */
  | {
      kind: "money" | "glass" | "shout" | "party" | "plunge";
      x: number;
      y: number;
      h: number;
      size: number;
    }
  /** `nick`: a few drops, and whoever stands there flinches. */
  | { kind: "splash" | "nick" | "topple"; x: number; y: number; h: number; vx: number; vy: number }
  /** Somebody lets go of so many dogs. `dice` says which ones. */
  | {
      kind: "dogs";
      x: number;
      y: number;
      h: number;
      vx: number;
      vy: number;
      many: number;
      dice: number;
    }
  | {
      kind: "shatter";
      x: number;
      y: number;
      h: number;
      vx: number;
      vy: number;
      /** What it was made of. */
      made: string;
    };
/** The size of a splash from which on somebody comes up again and swims off. What is over it says who that is. */
export const SWIMS = 2;
/** Seconds after which they are gone. */
export const SWIMS_FOR = 15;
