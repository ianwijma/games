/**
 * What somebody on their feet in a casino has to know: the hidden card when they stand behind the dealer, that they are being
 * looked at, that nobody looks, and that they were thrown out. See `casino/eyes.ts`.
 */
import { nameOf } from "../casino/cards";
import type { Watched } from "../casino/eyes";
import { Card } from "./casinoparts";

export interface CasinoSeen {
  watched: Watched | null;
  plays: boolean;
  evicted: boolean;
}

/** One line about who works there, or null when nobody minds them. */
const eyesText = ({ nerves, blind }: Watched): string | null =>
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

export function CasinoEyes({ watched, plays, evicted }: CasinoSeen) {
  if (evicted) {
    return (
      <p className="cod-watched" data-kind="out" role="alert">
        <strong>Thrown out for cheating</strong>
        <span>Come back in other clothes, or later</span>
      </p>
    );
  }
  if (!watched) return null;
  // Whoever sits at a table sees no card of the dealer.
  const card = plays ? null : watched.card;
  const says = eyesText(watched);
  if (card === null && !says) return null;
  return (
    <div className="cod-watched" data-kind={watched.blind ? "blind" : says ? "seen" : undefined}>
      {card !== null && card >= 0 && (
        <div>
          <Card card={card} />
          <strong role="status">Hidden: {nameOf(card)}</strong>
        </div>
      )}
      {card === -1 && !says && <span>Here you see the dealer's hidden card</span>}
      {says && <span role="status">{says}</span>}
    </div>
  );
}
