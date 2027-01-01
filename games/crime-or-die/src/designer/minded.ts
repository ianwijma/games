/**
 * What the screen knows of somebody in a casino, and whether that says something: then the name of the shop makes room for it. In here,
 * because `signs.tsx` asks it too. How it looks: `features/casino/hud.tsx`.
 */
import type { Watched } from "../features/casino/types";

export interface CasinoSeen {
  watched: Watched | null;
  plays: boolean;
  evicted: boolean;
}

/** One line about who works there, or null when nobody minds them. */
export const eyesText = ({ nerves, blind }: Watched): string | null =>
  blind
    ? "Nobody looks at the tables now!"
    : nerves === 2
      ? "Everybody stares at you. Walk away"
      : nerves === 1
        ? "They are watching you"
        : null;

/** Whether there is something to say. Then the name of the shop does not stand there too. */
export const minded = ({ watched, plays, evicted }: CasinoSeen): boolean =>
  evicted ||
  (watched !== null && ((!plays && watched.card !== null) || eyesText(watched) !== null));
