/** Everything that somebody can throw or shoot with, and what a turn is. Pure. */
import type { Tool } from "./run";

export interface Kind {
  id: Tool;
  kind: "ball" | "gun";
  name: string;
  /** What it is good at. */
  says: string;
  /** So many shots are one turn. */
  shots: number;
}
/** What each of them does was measured: `docs/uncanny/tools.md`. */
export const KINDS: Readonly<Record<Tool, Kind>> = {
  leather: {
    ...{ id: "leather", kind: "ball", name: "Leather ball", shots: 1 },
    says: "Good at everything",
  },
  cork: {
    ...{ id: "cork", kind: "gun", name: "Cork gun", shots: 4 },
    says: "One can, exactly. Four shots a turn",
  },
  golf: {
    ...{ id: "golf", kind: "ball", name: "Golf ball", shots: 1 },
    says: "Small and fast, for light cans",
  },
  beach: {
    ...{ id: "beach", kind: "ball", name: "Beach ball", shots: 1 },
    says: "Takes a whole wall of light cans",
  },
  shot: {
    ...{ id: "shot", kind: "gun", name: "Shotgun", shots: 2 },
    says: "Many cans at once. Two shots a turn",
  },
  iron: {
    ...{ id: "iron", kind: "ball", name: "Iron ball", shots: 1 },
    says: "The one that moves a full can",
  },
};

/** What somebody has to throw with. */
export interface Turns {
  /** Turns that are left, without the one that is going on. */
  turns: number;
  used: number;
  /** Shots that are left of this turn. */
  shots: number;
}
/** Can you throw or shoot now? */
export const canFire = ({ turns, shots }: Turns) => turns > 0 || shots > 0;
/** With half a turn you cannot take something else. */
export const canSwitch = ({ shots }: Turns) => shots === 0;
/** Throws or shoots, once. False when there is nothing left. */
export function fire(own: Turns, { shots }: Pick<Kind, "shots">): boolean {
  if (!canFire(own)) return false;
  if (own.shots === 0) {
    own.turns--;
    own.used++;
    own.shots = shots;
  }
  own.shots--;
  return true;
}
