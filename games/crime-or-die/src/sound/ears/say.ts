/** What the parts of `EARS` share: how something that happens somewhere is played, and from how far away it can be heard. */
import type { World } from "../../play/world";
import { hearFrom } from "../around";
import type { SoundName } from "../bank";
import type { Ear, Hearing, Listening } from "../parts";

/** Metres from where they can be heard. */
export const REACH = {
  ...{ shot: 150, blast: 210, rumble: 520, crash: 75, breaks: 48, voice: 42, body: 28, money: 22 },
} as const;
/** Seconds after which something is no news any more: they looked at another tab. */
export const LATE = 0.5;

/** From a few half notes lower to a few higher, or everything would sound like a machine. */
export function off({ dice }: Listening, much = 0.05): number {
  return 1 + (dice() * 2 - 1) * much;
}
export function one({ dice }: Listening, list: readonly SoundName[]): SoundName {
  return list[Math.floor(dice() * list.length)] ?? (list[0] as SoundName);
}
export function from(
  at: Listening,
  name: SoundName,
  spot: { x: number; y: number },
  reach: number,
  loud = 1,
  inside = false,
) {
  const how = hearFrom(at.here, spot, reach, loud, inside);
  if (how) at.out.play(name, { ...how, rate: off(at) });
}

/**
 * For what can only be heard when it changes: it looks at one thing of the world, and tells what that is now and what it was in the
 * last picture. What is so when they begin to listen is no news.
 */
export const changes =
  <T>(look: (world: World) => T, tell: (at: Hearing, now: T, was: T) => void) =>
  (): Ear => {
    let was: T;
    return {
      listen(at) {
        const now = look(at.world);
        if (!at.first) tell(at, now, was);
        was = now;
      },
    };
  };
export const isUp = ({ vitals }: World): boolean => vitals.condition === "up";
