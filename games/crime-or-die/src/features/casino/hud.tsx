/**
 * What somebody on their feet in a casino has to know: the hidden card when they stand behind the dealer, that they are being
 * looked at, that nobody looks, and that they were thrown out. See `rules-eyes.ts`.
 */
import { nameOf } from "../../casino/cards";
import { Card } from "../../designer/casinoparts";
import { speaks } from "../../designer/law";
import { type CasinoSeen, eyesText } from "../../designer/minded";
import type { HudNow, HudPart } from "../../designer/part";
import "./hud.css";

function CasinoEyes({ watched, plays, evicted }: CasinoSeen) {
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

const WhoStares = ({ seen }: HudNow) =>
  !seen.unwanted && !speaks(seen.law) && <CasinoEyes {...seen.casino} />;

export const CASINO: HudPart = { id: "who stares", Show: WhoStares };
