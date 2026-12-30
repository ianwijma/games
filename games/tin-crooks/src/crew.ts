/** The computer players: who they are, who they back, and what they do while the crooks run. Pure. */
import type { Random } from "@games/game";
import { everybody } from "@games/race";

/** A crook, by its lane. `best`: who has the best chance. `outsider`: somebody with a small one. */
type Backs = number | "best" | "outsider" | "any";
/**
 * - never: stays with who they chose.
 * - careful: takes the money when it is worth twice what they put in.
 * - chases: jumps over to the best one when theirs has hardly a chance.
 * - dreams: jumps to somebody with a small chance when theirs is nearly there.
 */
type Jumps = "never" | "careful" | "chases" | "dreams";

export interface Guest {
  name: string;
  /** What you can read about them, and what is true. */
  habit: string;
  backs: Backs;
  jumps: Jumps;
}
const [LEFTY, AUNTIE, TWIN, CARL, GRANDPA, SOCKS] = [0, 1, 2, 3, 4, 5] as const;

export const CREW: readonly Guest[] = [
  { name: "Bettina", habit: "Auntie, whatever it brings", backs: AUNTIE, jumps: "never" },
  { name: "Joost", habit: "Always the favourite", backs: "best", jumps: "chases" },
  { name: "Amir", habit: "The smallest chance there is", backs: "outsider", jumps: "never" },
  { name: "Fenna", habit: "Takes her money early", backs: "any", jumps: "careful" },
  { name: "Oskar", habit: "Grandpa has it in him", backs: GRANDPA, jumps: "never" },
  { name: "Lin", habit: "Jumps like a flea", backs: "any", jumps: "chases" },
  { name: "Wout", habit: "Never happy with enough", backs: "best", jumps: "dreams" },
  { name: "Marta", habit: "Two heads are better", backs: TWIN, jumps: "careful" },
  { name: "Senna", habit: "Quiet Carl, and quiet herself", backs: CARL, jumps: "never" },
  { name: "Kees", habit: "Lefty was his first", backs: LEFTY, jumps: "chases" },
  { name: "Yara", habit: "Whoever has the nicest hat", backs: SOCKS, jumps: "dreams" },
  { name: "Boris", habit: "Closes his eyes and points", backs: "any", jumps: "never" },
  { name: "Nell", habit: "Wins small, and often", backs: "best", jumps: "careful" },
  { name: "Tijn", habit: "Has a feeling about this one", backs: "outsider", jumps: "careful" },
  { name: "Olga", habit: "Counts everything", backs: "best", jumps: "never" },
  { name: "Dex", habit: "Follows the crowd", backs: "any", jumps: "chases" },
  { name: "Hanne", habit: "Loves who falls the most", backs: TWIN, jumps: "never" },
  { name: "Pavel", habit: "Big or nothing", backs: "outsider", jumps: "dreams" },
  { name: "Roos", habit: "Socks matter", backs: SOCKS, jumps: "careful" },
];

/** One of them by chance: who has twice the chance is chosen twice as often. */
export function byChance(chances: readonly number[], random: Random): number {
  let left = random.next() * chances.reduce((a, b) => a + b, 0);
  return (
    everybody.find((who) => {
      left -= chances[who] ?? 0;
      return left < 0;
    }) ?? 0
  );
}
const best = (chances: readonly number[]) => chances.indexOf(Math.max(...chances));

/** Who this one puts their money on. */
export function guestBacks({ backs }: Guest, chances: readonly number[], random: Random): number {
  if (typeof backs === "number") return backs;
  if (backs === "best") return best(chances);
  if (backs === "any") return byChance(chances, random);
  const low = everybody.slice().sort((a, b) => (chances[a] ?? 0) - (chances[b] ?? 0));
  return low[random.int(2)] ?? 0;
}

/**
 * What this one does with their bet now. `worth`: how many times what they put in. A lane, null for the money in their
 * pocket, or nothing at all.
 */
export function guestJumps(
  { jumps }: Guest,
  { who, worth }: { who: number; worth: number },
  chances: readonly number[],
  random: Random,
): number | null | undefined {
  const own = chances[who] ?? 0;
  if (jumps === "careful" && worth >= 2) return null;
  if (jumps === "chases" && own < 0.09) {
    const to = best(chances);
    return to === who ? undefined : to;
  }
  if (jumps === "dreams" && own > 0.55) {
    const small = everybody.filter((k) => k !== who && (chances[k] ?? 0) > 0.04);
    return small.length > 0 ? random.pick(small) : undefined;
  }
  return undefined;
}
