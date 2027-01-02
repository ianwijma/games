/**
 * What a town needs before anybody is in it, a bit at a time: all that stands in the city, with the ways into the chop shops free. That
 * takes most of a second at once. As `traffic/ready.ts`, which comes first: every town has its own, and it waits here for the next one
 * with this traffic.
 */
import { finish } from "../map/bites";
import type { Flow } from "../traffic/flow";
import { chopsInBites } from "./chops";
import type { ParkedLook } from "./kerb";
import { Stands } from "./nearby";

type DiceOf = (spot: number) => number;
const waiting = new WeakMap<
  Flow,
  { stands: Stands; look: ParkedLook; diceOf: DiceOf | undefined }
>();

function* makes(flow: Flow, look: ParkedLook, diceOf?: DiceOf): Generator<void, Stands> {
  const chops = yield* chopsInBites(flow.city, flow.works);
  const stands = yield* Stands.inBites(flow, look, diceOf);
  // Nothing stands on the way into a chop shop.
  for (const c of chops) {
    yield;
    stands.clearWay(c, c.back + 1, c.wall);
  }
  return stands;
}

/** Works it out for the next town with this traffic, a bit at a time. Who stops halfway leaves nothing behind. */
export function* readiesTown(flow: Flow, look: ParkedLook, diceOf?: DiceOf): Generator<void> {
  waiting.set(flow, { stands: yield* makes(flow, look, diceOf), look, diceOf });
}

/** For one town: what was worked out before, or all of it now. */
export function standsFor(flow: Flow, look: ParkedLook, diceOf?: DiceOf): Stands {
  const own = waiting.get(flow);
  waiting.delete(flow);
  return own?.look === look && own.diceOf === diceOf
    ? own.stands
    : finish(makes(flow, look, diceOf));
}
