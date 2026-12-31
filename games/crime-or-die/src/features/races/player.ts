/**
 * What somebody who plays does with a boat race. The race itself is in `rules.ts`. They keep nothing of it themselves, so these are
 * functions and no part: see `play/part.ts`. No screen.
 */
import type { World } from "../../play/world";
import type { Mark } from "./types";

/** Whether they lie in the ring where one begins, with a boat that may take part. */
export const canRace = (me: World): boolean => me.town.systems.races.inRing(me) !== null;

/** What the key for it does: begin or join one, or not wait for the rest. False: there is none here. */
export function enters(me: World): boolean {
  const { race } = me;
  if (race?.mine) return race.phase === "asks" && me.asksRace("go");
  return me.canRace && me.asksRace("race");
}

/** What they have to pass next, while they race. */
export function nextMark(me: World): Mark | null {
  const { race } = me;
  if (!race?.mine || race.end || race.phase === "over") return null;
  return me.town.systems.races.course?.marks[race.next] ?? null;
}

/** Nobody is off before the others: until the start their engine only holds them where they are. */
export function waitsForStart({ race }: World): boolean {
  return race?.mine === true && race.phase === "counts" && race.time > 0;
}
