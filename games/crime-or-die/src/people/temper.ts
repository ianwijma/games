/**
 * What somebody on the street does when you hurt them (rows 131, 132 and 284): run, stare at you, or fight back
 * with what they have on them. It follows from who they are, so every device knows the same without a word about
 * it. The police will be built on this. No screen.
 */
import { hash, unit } from "../map/index";
import type { Look } from "./folk";

export type Temper = "runs" | "stares" | "fights";
export type Tool =
  | ("fists" | "cane" | "bat" | "knife" | "pistol" | "shotgun")
  | ("rifle" | "sniper" | "rocket");

/** How somebody fights who does not play. The first guess of every number, to be tuned by playing. */
export interface Brawl {
  /** Metres they come close, and seconds from one blow to the next. */
  reach: number;
  every: number;
  /** Health it costs you, of 100, and metres per second that it pushes. */
  hurts: number;
  push: number;
  /** For a gun: how often it hits, from 0 to 1. */
  aims?: number;
}
export const BRAWLS: Record<Tool, Brawl> = {
  fists: { reach: 1.2, every: 0.9, hurts: 5, push: 2 },
  // Round and round, and mostly for the noise.
  cane: { reach: 1.7, every: 0.7, hurts: 3, push: 1.5 },
  bat: { reach: 1.7, every: 1.1, hurts: 13, push: 2.6 },
  knife: { reach: 1.2, every: 0.75, hurts: 9, push: 1 },
  pistol: { reach: 11, every: 1.1, hurts: 9, push: 1, aims: 0.55 },
  shotgun: { reach: 7, every: 1.7, hurts: 22, push: 2.5, aims: 0.6 },
  // Only the army has these: see `play/army.ts`.
  rifle: { reach: 14, every: 0.45, hurts: 4, push: 1, aims: 0.5 },
  sniper: { reach: 42, every: 4.4, hurts: 34, push: 5, aims: 0.8 },
  // Only their squad says when to fire that. Until then they shoot as an officer does.
  rocket: { reach: 11, every: 1.4, hurts: 9, push: 1, aims: 0.5 },
};
/** How likely each of them is, compared with the others, for who fights back. */
const CARRY: readonly (readonly [Tool, number])[] = [
  ["fists", 78],
  ["bat", 11],
  ["knife", 8],
  ["pistol", 2],
  ["shotgun", 1],
];
/** Parts of all people who fight, and who stare. The rest runs. */
const [FIGHTS, STARES] = [0.27, 0.2];
/** Somebody blind does not see where to run to. */
const BLIND_FIGHTS = 0.85;
/** Those with their hands full, or who cannot stand up, never fight. */
const PEACEFUL = new Set(["wheelchair", "pram", "statue", "guide", "conga"]);

/** Their own throw, always the same for the same person. */
const roll = ({ dice }: Pick<Look, "dice">, k: number) =>
  // One byte of it goes over the wire, so no more than that counts.
  unit(hash(Math.round(dice * 255), k, 17, 131));

export function temperOf(look: Pick<Look, "dice" | "kind">): Temper {
  const { name } = look.kind;
  if (PEACEFUL.has(name)) return "runs";
  const r = roll(look, 1);
  if (name === "cane") return r < BLIND_FIGHTS ? "fights" : "stares";
  return r < FIGHTS ? "fights" : r < FIGHTS + STARES ? "stares" : "runs";
}
/** How much each of them is worth in a fight, as `Foe.threat` counts what you have in your hands. */
const WORTH: Record<Tool, number> = {
  ...{ fists: 0, cane: 0, knife: 1, bat: 1 },
  ...{ pistol: 2, shotgun: 2, rifle: 2, sniper: 2, rocket: 2 },
};
/** How many of those who would fight still do when you have something better, by how much better it is. */
const NERVE = [1, 0.3, 0.06];
/**
 * Whether they dare to go after somebody with that in their hands: 0 fists, 1 something to hit with, 2 a gun or worse
 * (row 285). Somebody blind does not see what it is.
 */
export function dares(look: Pick<Look, "dice" | "kind">, threat: number): boolean {
  const tool = toolOf(look);
  if (tool === "cane") return true;
  const less = Math.max(0, Math.min(NERVE.length - 1, threat - WORTH[tool]));
  return roll(look, 3) < (NERVE[less] as number);
}
/**
 * What happens near somebody that is not done to them.
 * - blow: somebody is hit or falls down, or something breaks. gun: somebody holds one before the nose of somebody else.
 * - shot: it bangs. kill: somebody goes down for good. blast: something explodes.
 */
export type Trouble = "blow" | "gun" | "shot" | "kill" | "blast";
/** - looks: they stop and look at it, and go on with their day. freezes: they do not dare to move. */
export type Reaction = "runs" | "freezes" | "looks" | "fights";
/** Which part of those who would run keeps still instead, right beside it and further away. */
const STILL = [0.3, 0.6] as const;
/**
 * What they do then (decisions 560 and 561): not everybody runs, and the same person always does the same. `near`: it happens
 * right beside them. `threat`: what whoever did it has in their hands. Null: nobody can tell who that was.
 */
export function reactionTo(
  look: Pick<Look, "dice" | "kind">,
  what: Trouble,
  near: boolean,
  threat: number | null,
): Reaction {
  if (what === "blast") return "runs";
  const temper = temperOf(look);
  const still = what === "blow" || !near ? "looks" : "freezes";
  if (temper === "stares") return still;
  if (temper === "fights") {
    // Nobody gets into the fight of somebody else. But who hears shots, and has something good enough, does.
    if (what === "blow") return "looks";
    if (near && threat !== null && toolOf(look) !== "cane" && dares(look, threat)) return "fights";
  }
  return roll(look, 4) < STILL[near ? 0 : 1] ? still : "runs";
}
/** What somebody has because of their work. */
const ISSUED: Readonly<Record<string, Tool>> = {
  ...({ officer: "pistol", agent: "pistol", courier: "pistol", warmedic: "pistol" } as const),
  ...({ soldier: "rifle", sharpshooter: "sniper", rocketeer: "rocket" } as const),
  ...({ deckguard: "pistol", sailor: "fists" } as const),
};
/** What they fight with. */
export function toolOf(look: Pick<Look, "dice" | "kind">): Tool {
  if (look.kind.name === "cane") return "cane";
  const own = ISSUED[look.kind.name];
  if (own) return own;
  let left = roll(look, 2) * CARRY.reduce((sum, [, n]) => sum + n, 0);
  const [tool] = CARRY.find(([, n]) => {
    left -= n;
    return left < 0;
  }) ?? ["fists" as const];
  return tool;
}
